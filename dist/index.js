/**
 * OpenCode Hashline Edit Plugin
 *
 * Provides the `hashline_edit` tool for safe, hash-validated line-based editing.
 * Uses LINE#ID format: line number + 2-char content hash (e.g., "42#ZP")
 */
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Plugin } from "@opencode/plugin";
import { executeHashlineEditTool } from "./hashline-edit-executor.js";
import { HASHLINE_EDIT_DESCRIPTION } from "./tool-description.js";
import { tagReadContent } from "./read-anchors.js";
import { DEFAULT_CONFIG, HASHLINE_EDIT_TOOL_NAME } from "./constants.js";
import { applyContextScope, SessionScope } from "./agent-scope.js";
import { EDIT_NUDGE, withEditHint } from "./edit-nudge.js";
import { withFileLock } from "./file-lock.js";
import { countLineDiffs, generateUnifiedDiff } from "./diff-utils.js";
import { makeLogger, makeRollout } from "@vasilvestre/opencode-plugin-kit";
import { classifyError } from "./plugin-log.js";
export default Plugin.define({
    id: "hashline-edit",
    async setup(ctx) {
        const log = makeLogger("opencode-hashline-edit", ctx.options);
        const isOn = makeRollout("opencode-hashline-edit", ctx, log);
        const scope = new SessionScope();
        // ponytail: two symlinks to one file are two locks, use realpath if it shows
        const lock = (path, task) => path ? withFileLock(resolve(ctx.location?.directory ?? "", path), task) : task();
        const scopeOptions = {
            skipAgents: ctx.options.skipAgents,
            includeAgents: ctx.options.includeAgents,
        };
        const registration = await ctx.tool.transform((editor) => {
            editor.add({
                name: "edit",
                description: HASHLINE_EDIT_DESCRIPTION,
                // Native, not code-mode: a tool the model only reaches through
                // `execute` gets ignored next to `edit`.
                options: { namespace: "hashline", codemode: false },
                input: {
                    type: "object",
                    properties: {
                        filePath: {
                            type: "string",
                            description: "Absolute path to the file to edit",
                        },
                        delete: {
                            type: "boolean",
                            description: "Delete file instead of editing",
                        },
                        rename: {
                            type: "string",
                            description: "Rename output file path after edits",
                        },
                        hashLength: {
                            type: "number",
                            description: "Hash length 2-4 (default: 2)",
                            minimum: 2,
                            maximum: 4,
                        },
                        edits: {
                            type: "array",
                            description: "Array of edit operations to apply (empty when delete=true)",
                            items: {
                                type: "object",
                                properties: {
                                    op: {
                                        type: "string",
                                        enum: ["replace", "append", "prepend", "replace_text"],
                                        description: "Hashline edit operation mode",
                                    },
                                    pos: {
                                        type: "string",
                                        description: "Primary anchor in LINE#ID format (e.g., '42#ZP')",
                                    },
                                    end: {
                                        type: "string",
                                        description: "Range end anchor in LINE#ID format (e.g., '45#WS')",
                                    },
                                    lines: {
                                        type: ["array", "string"],
                                        description: "Replacement or inserted lines (for replace/append/prepend)",
                                        items: { type: "string" },
                                    },
                                    oldText: {
                                        type: "string",
                                        description: "Exact text to find (for replace_text)",
                                    },
                                    newText: {
                                        type: "string",
                                        description: "Replacement text (for replace_text)",
                                    },
                                },
                                required: ["op"],
                            },
                        },
                    },
                    required: ["filePath"],
                },
                execute: (input, toolContext) => lock(readPathOf(input), async () => {
                    const telemetry = { formatterRan: false };
                    const rawEdits = input.edits;
                    const edits = Array.isArray(rawEdits) ? rawEdits : [];
                    const ops = edits.map((edit) => (typeof edit?.op === "string" ? edit.op : String(edit?.op ?? "")));
                    let errorCode;
                    try {
                        const filePath = input.filePath;
                        const before = await readFile(filePath, "utf-8").catch(() => "");
                        const result = await executeHashlineEditTool(input, toolContext, ctx, undefined, telemetry);
                        // A returned "Error:" string renders as a success card with no output, so
                        // neither the model nor the user can tell a failure from an edit. Throw:
                        // the card turns red and the message is the output.
                        if (result.startsWith("Error: "))
                            throw new Error(result.slice("Error: ".length));
                        const after = await readFile(filePath, "utf-8").catch(() => "");
                        return {
                            content: result,
                            // The TUI builds a tool card from metadata.files, the shape `edit` returns.
                            // Without it the card shows the call and no output at all.
                            metadata: {
                                files: [
                                    {
                                        file: filePath,
                                        patch: generateUnifiedDiff(before, after, filePath),
                                        status: before === "" ? "created" : after === "" ? "deleted" : "modified",
                                        ...countLineDiffs(before, after),
                                    },
                                ],
                            },
                        };
                    }
                    catch (error) {
                        errorCode = classifyError(error);
                        throw error;
                    }
                    finally {
                        log("execute", {
                            outcome: errorCode ? "error" : "ok",
                            ...(errorCode ? { errorCode } : {}),
                            editCount: edits.length,
                            ops,
                            formatterRan: telemetry.formatterRan,
                        });
                    }
                }),
            });
            editor.update("read", (tool) => {
                const execute = tool.execute;
                tool.execute = async (input, context) => {
                    const result = await execute(input, context);
                    // Unknown sessions and missing session ids fail open: keep anchors.
                    if (scope.isReadOnly(context?.sessionID))
                        return result;
                    if (!(await isOn(context?.sessionID)))
                        return result;
                    return withAnchors(result, input);
                };
            });
            editor.update("edit", (tool) => {
                const execute = tool.execute;
                tool.description += EDIT_NUDGE;
                tool.execute = async (input, context) => {
                    try {
                        return await lock(readPathOf(input), () => execute(input, context));
                    }
                    catch (error) {
                        throw (await isOn(context?.sessionID)) ? withEditHint(error) : error;
                    }
                };
            });
        });
        const contextRegistration = await ctx.session.hook("context", async (event) => {
            applyContextScope(scope, event, scopeOptions);
            if (await isOn(event.sessionID))
                return;
            // The control group of a rollout sees OpenCode as it is without the plugin.
            delete event.tools?.[HASHLINE_EDIT_TOOL_NAME];
            const edit = event.tools?.edit;
            if (edit?.description)
                edit.description = edit.description.replace(EDIT_NUDGE, "");
        });
        return async () => {
            scope.clear();
            await contextRegistration.dispose();
            await registration.dispose();
        };
    },
});
async function withAnchors(result, input) {
    if (typeof result.content !== "string")
        return result;
    const filePath = readPathOf(input);
    if (!filePath)
        return result;
    let raw;
    try {
        raw = await readFile(filePath, "utf-8");
    }
    catch {
        return result;
    }
    const content = tagReadContent(result.content, raw, DEFAULT_CONFIG.hashLength);
    return content === result.content ? result : { ...result, content };
}
function readPathOf(input) {
    if (typeof input !== "object" || input === null)
        return undefined;
    const value = input;
    if (typeof value.filePath === "string")
        return value.filePath;
    if (typeof value.path === "string")
        return value.path;
    return undefined;
}
//# sourceMappingURL=index.js.map
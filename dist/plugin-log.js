/**
 * Opt-in JSONL metrics for execute calls. Never throws: a log failure must not
 * break an edit.
 */
import { appendFileSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
const PLUGIN_NAME = "opencode-hashline-edit";
const preparedDirs = new Set();
export function resolveLogPath(option) {
    let raw = option;
    if (raw === undefined || raw === null || raw === "" || raw === false) {
        const env = process.env.OPENCODE_PLUGIN_LOG;
        raw = env === undefined || env === "" ? undefined : env;
    }
    if (raw === undefined || raw === null || raw === "" || raw === false)
        return null;
    if (raw === true || raw === "1") {
        return join(homedir(), ".local/share/opencode/plugin-metrics.jsonl");
    }
    return typeof raw === "string" ? raw : null;
}
export function classifyError(error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/hash mismatch/i.test(message))
        return "anchor_mismatch";
    if (/Invalid LINE#ID|Invalid pos ref|Invalid pos\/end ref/i.test(message))
        return "anchor_format";
    if (/\brequires\b|must be/i.test(message))
        return "missing_field";
    if (/Text not found|Text matches multiple/i.test(message))
        return "text_not_found";
    if (/Overlapping edits/i.test(message))
        return "overlap";
    if (/No changes made|consecutive no-op/i.test(message))
        return "noop";
    if (/File not found/i.test(message))
        return "file_not_found";
    return "other";
}
export function writePluginLog(path, fields) {
    if (!path)
        return;
    try {
        const dir = dirname(path);
        if (!preparedDirs.has(dir)) {
            mkdirSync(dir, { recursive: true });
            preparedDirs.add(dir);
        }
        const line = JSON.stringify({ ts: new Date().toISOString(), plugin: PLUGIN_NAME, ...fields });
        appendFileSync(path, `${line}\n`);
    }
    catch {
        // Logging is diagnostics only; drop failures silently.
    }
}
//# sourceMappingURL=plugin-log.js.map
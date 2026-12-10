/**
 * Normalize raw hashline edits to internal format
 */
import { getRefPattern } from "./validation.js";
import { NIBBLE_STR } from "./constants.js";
export function normalizeHashlineEdits(rawEdits, hashLength = 2) {
    const refPattern = getRefPattern(hashLength);
    return rawEdits.map((raw) => {
        if (raw.op === "replace") {
            const lines = normalizeLines(raw.lines);
            const edit = { op: "replace", lines, pos: raw.pos ?? "", end: raw.end };
            if (raw.pos)
                validateRef(raw.pos, refPattern);
            if (raw.end)
                validateRef(raw.end, refPattern);
            return edit;
        }
        if (raw.op === "append") {
            const lines = normalizeLines(raw.lines);
            const edit = { op: "append", lines, pos: raw.pos };
            if (raw.pos)
                validateRef(raw.pos, refPattern);
            return edit;
        }
        if (raw.op === "prepend") {
            const lines = normalizeLines(raw.lines);
            const edit = { op: "prepend", lines, pos: raw.pos };
            if (raw.pos)
                validateRef(raw.pos, refPattern);
            return edit;
        }
        if (raw.op === "replace_text") {
            if (!raw.oldText)
                throw new Error("replace_text requires oldText");
            if (!raw.newText)
                throw new Error("replace_text requires newText");
            return { op: "replace_text", oldText: raw.oldText, newText: raw.newText };
        }
        throw new Error(`Unknown op: ${raw.op}`);
    });
}
function normalizeLines(lines) {
    if (lines === null || lines === undefined)
        return [];
    if (typeof lines === "string")
        return lines;
    return lines;
}
function validateRef(ref, pattern) {
    if (!ref.match(pattern)) {
        // A hash with characters outside the alphabet is not a stale anchor, but the
        // old message called it a format error while the format looked fine, so the
        // model retried the same wrong string. Name the alphabet instead.
        throw new Error(`Invalid LINE#ID: "${ref}". An anchor is "LINE#ID" where ID uses only the letters ${NIBBLE_STR} (e.g. "42#ZP"). ` +
            `Copy the tag from the read output instead of guessing it.`);
    }
}
//# sourceMappingURL=normalize-edits.js.map
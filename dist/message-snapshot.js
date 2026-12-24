/**
 * Calls of one message share one view of the file.
 *
 * The model writes them all before it sees any result, so their line numbers
 * describe the file as it was before the first call. When that call adds or
 * removes a line, the next anchors point beside their target. The move is known
 * exactly: it is our own edit. So follow it, and separate calls end up like one
 * call with all the edits.
 *
 * This repairs no stale anchor. The ID must match the file the model read, and
 * the line must still be there, untouched. Any other change to the file, and the
 * anchors are checked as they are.
 */
import { computeContextHash, formatLineRef, parseLineRef } from "./validation.js";
// ponytail: the last message of each file, all dropped past 50 files
const snapshots = new Map();
const MAX_FILES = 50;
export function followMessageEdits(path, messageID, content, edits, hashLength) {
    const snapshot = snapshots.get(path);
    if (!snapshot || snapshot.messageID !== messageID || snapshot.content !== content)
        return edits;
    const current = content.split("\n");
    const follow = (ref) => {
        const parsed = parseLineRef(ref, hashLength);
        if (!parsed || parsed.line < 1 || parsed.line > snapshot.lines.length)
            return null;
        if (computeContextHash(snapshot.lines, parsed.line - 1, hashLength) !== parsed.hash)
            return null;
        const line = snapshot.now[parsed.line - 1];
        return line === null ? null : { line, ref: formatLineRef(line + 1, computeContextHash(current, line, hashLength)) };
    };
    return edits.map((edit) => {
        if (edit.op === "replace_text" || !edit.pos)
            return edit;
        const pos = follow(edit.pos);
        if (!pos)
            return edit;
        if (edit.op !== "replace" || !edit.end)
            return { ...edit, pos: pos.ref };
        const end = follow(edit.end);
        // A line added inside the range since then is not the model's to replace.
        const length = parseLineRef(edit.end, hashLength).line - parseLineRef(edit.pos, hashLength).line;
        return end && end.line - pos.line === length ? { ...edit, pos: pos.ref, end: end.ref } : edit;
    });
}
export function recordMessageEdit(path, messageID, before, after, origins) {
    if (!messageID)
        return;
    let snapshot = snapshots.get(path);
    if (!snapshot || snapshot.messageID !== messageID || snapshot.content !== before) {
        if (snapshots.size >= MAX_FILES)
            snapshots.clear();
        const lines = before.split("\n");
        snapshot = { messageID, lines, now: lines.map((_, i) => i), content: before };
        snapshots.set(path, snapshot);
    }
    // Exact positions, not a diff: between two equal lines, a diff can name the wrong one.
    const moved = new Map(origins.map((old, line) => [old, line]));
    snapshot.now = snapshot.now.map((line) => (line === null ? null : moved.get(line) ?? null));
    snapshot.content = after;
}
//# sourceMappingURL=message-snapshot.js.map
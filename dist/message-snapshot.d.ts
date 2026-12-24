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
import type { HashlineEdit } from "./types.js";
export declare function followMessageEdits(path: string, messageID: string | undefined, content: string, edits: HashlineEdit[], hashLength: number): HashlineEdit[];
export declare function recordMessageEdit(path: string, messageID: string | undefined, before: string, after: string, origins: Array<number | null>): void;
//# sourceMappingURL=message-snapshot.d.ts.map
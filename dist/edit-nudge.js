/**
 * Points a failed `edit` call at hashline_edit.
 *
 * The model reads files through the wrapped `read`, so it already holds
 * LINE#ID anchors. When text matching fails, the anchor path is the fix.
 */
export const EDIT_NUDGE = "\nWhen your read output shows LINE#ID anchors for the file, prefer hashline_edit: it rejects a stale anchor instead of failing to match text.";
const TEXT_MATCH_FAILURES = /Could not find oldString|Found \d+ matches for oldString|oldString and newString are identical/;
const TIP = "\nTip: your read output shows LINE#ID anchors for this file. Re-read it and call hashline_edit with those anchors; it rejects a stale hash instead of failing to match text.";
export function withEditHint(error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!TEXT_MATCH_FAILURES.test(message))
        return error;
    return new Error(message + TIP);
}
//# sourceMappingURL=edit-nudge.js.map
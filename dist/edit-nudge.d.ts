/**
 * Points a failed `edit` call at hashline_edit.
 *
 * The model reads files through the wrapped `read`, so it already holds
 * LINE#ID anchors. When text matching fails, the anchor path is the fix.
 */
export declare const EDIT_NUDGE = "\nWhen your read output shows LINE#ID anchors for the file, prefer hashline_edit: it rejects a stale anchor instead of failing to match text.";
export declare function withEditHint(error: unknown): unknown;
//# sourceMappingURL=edit-nudge.d.ts.map
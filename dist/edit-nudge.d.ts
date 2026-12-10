/**
 * Points a failed `edit` call at hashline_edit.
 *
 * The model reads files through the wrapped `read`, so it already holds
 * LINE#ID anchors. When text matching fails, the anchor path is the fix.
 */
export declare function withEditHint(error: unknown): unknown;
//# sourceMappingURL=edit-nudge.d.ts.map
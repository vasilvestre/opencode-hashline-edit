/**
 * Maps an edit failure to a stable code for the opt-in JSONL metrics.
 */
export type ExecuteErrorCode = "anchor_mismatch" | "anchor_format" | "missing_field" | "text_not_found" | "overlap" | "noop" | "file_not_found" | "other";
export declare function classifyError(error: unknown): ExecuteErrorCode;
//# sourceMappingURL=plugin-log.d.ts.map
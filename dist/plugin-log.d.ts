/**
 * Opt-in JSONL metrics for execute calls. Never throws: a log failure must not
 * break an edit.
 */
export type ExecuteErrorCode = "anchor_mismatch" | "anchor_format" | "missing_field" | "text_not_found" | "overlap" | "noop" | "file_not_found" | "other";
export interface ExecuteLogFields {
    event: "execute";
    outcome: "ok" | "error";
    errorCode?: ExecuteErrorCode;
    editCount: number;
    ops: string[];
    formatterRan: boolean;
}
export declare function resolveLogPath(option: unknown): string | null;
export declare function classifyError(error: unknown): ExecuteErrorCode;
export declare function writePluginLog(path: string | null, fields: ExecuteLogFields): void;
//# sourceMappingURL=plugin-log.d.ts.map
/**
 * Maps an edit failure to a stable code for the opt-in JSONL metrics.
 */

export type ExecuteErrorCode =
  | "anchor_mismatch"
  | "anchor_format"
  | "missing_field"
  | "text_not_found"
  | "overlap"
  | "noop"
  | "file_not_found"
  | "other"

export function classifyError(error: unknown): ExecuteErrorCode {
  const message = error instanceof Error ? error.message : String(error)
  if (/hash mismatch/i.test(message)) return "anchor_mismatch"
  if (/Invalid LINE#ID|Invalid pos ref|Invalid pos\/end ref/i.test(message)) return "anchor_format"
  if (/\brequires\b|must be/i.test(message)) return "missing_field"
  if (/Text not found|Text matches multiple/i.test(message)) return "text_not_found"
  if (/Overlapping edits/i.test(message)) return "overlap"
  if (/No changes made|consecutive no-op/i.test(message)) return "noop"
  if (/File not found/i.test(message)) return "file_not_found"
  return "other"
}

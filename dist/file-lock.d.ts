/**
 * One edit at a time per file.
 *
 * OpenCode runs the calls of one message together. Two edits of one file would
 * both read it, and the last to write would drop the change of the other, while
 * both report a success.
 */
export declare function withFileLock<T>(path: string, task: () => Promise<T>): Promise<T>;
//# sourceMappingURL=file-lock.d.ts.map
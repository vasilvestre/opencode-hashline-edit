/**
 * One edit at a time per file.
 *
 * OpenCode runs the calls of one message together. Two edits of one file would
 * both read it, and the last to write would drop the change of the other, while
 * both report a success.
 */
const tails = new Map();
export async function withFileLock(path, task) {
    const previous = tails.get(path) ?? Promise.resolve();
    // A failed edit must not stop the next one.
    const run = previous.then(task, task);
    tails.set(path, run);
    try {
        return await run;
    }
    finally {
        if (tails.get(path) === run)
            tails.delete(path);
    }
}
//# sourceMappingURL=file-lock.js.map
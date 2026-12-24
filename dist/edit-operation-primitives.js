import { isReplaceEdit, isAppendEdit, isPrependEdit, isReplaceTextEdit } from "./types.js";
import { parseLineRef, computeContextHash } from "./validation.js";
// One element per line, always: a line that hides a "\n" shifts every anchor
// after it. [] stays empty, which is how a replace deletes.
function toLines(newLines) {
    return (Array.isArray(newLines) ? newLines : [newLines]).flatMap((line) => line.split("\n"));
}
export function applySetLine(lines, posRef, newLines, _options = {}) {
    const { hashLength = 2 } = _options;
    const parsed = parseLineRef(posRef, hashLength);
    if (!parsed)
        throw new Error(`Invalid pos ref: ${posRef}`);
    const { line } = parsed;
    const linesArr = toLines(newLines);
    const result = [...lines];
    if (line >= 1 && line <= result.length) {
        result.splice(line - 1, 1, ...linesArr);
    }
    else if (line === result.length + 1) {
        result.push(...linesArr);
    }
    else {
        throw new Error(`Line ${line} out of range (1-${result.length + 1})`);
    }
    return result;
}
export function applyReplaceLines(lines, posRef, endRef, newLines, _options = {}) {
    const { hashLength = 2 } = _options;
    const parsedPos = parseLineRef(posRef, hashLength);
    const parsedEnd = parseLineRef(endRef, hashLength);
    if (!parsedPos || !parsedEnd)
        throw new Error(`Invalid pos/end ref`);
    const { line: startLine } = parsedPos;
    const { line: endLine } = parsedEnd;
    if (startLine < 1 || endLine > lines.length || startLine > endLine) {
        throw new Error(`Invalid range: ${startLine}-${endLine} (file has ${lines.length} lines)`);
    }
    const linesArr = toLines(newLines);
    const result = [...lines];
    result.splice(startLine - 1, endLine - startLine + 1, ...linesArr);
    return result;
}
export function applyInsertAfter(lines, posRef, newLines, _options = {}) {
    const { hashLength = 2 } = _options;
    const parsed = parseLineRef(posRef, hashLength);
    if (!parsed)
        throw new Error(`Invalid pos ref: ${posRef}`);
    const { line } = parsed;
    const linesArr = toLines(newLines);
    const result = [...lines];
    if (line >= 0 && line <= result.length) {
        result.splice(line, 0, ...linesArr);
    }
    else {
        throw new Error(`Line ${line} out of range for insert-after (0-${result.length})`);
    }
    return result;
}
export function applyInsertBefore(lines, posRef, newLines, _options = {}) {
    const { hashLength = 2 } = _options;
    const parsed = parseLineRef(posRef, hashLength);
    if (!parsed)
        throw new Error(`Invalid pos ref: ${posRef}`);
    const { line } = parsed;
    const linesArr = toLines(newLines);
    const result = [...lines];
    if (line >= 1 && line <= result.length + 1) {
        result.splice(line - 1, 0, ...linesArr);
    }
    else {
        throw new Error(`Line ${line} out of range for insert-before (1-${result.length + 1})`);
    }
    return result;
}
export function applyAppend(lines, newLines) {
    const linesArr = toLines(newLines);
    return [...lines, ...linesArr];
}
export function applyPrepend(lines, newLines) {
    const linesArr = toLines(newLines);
    return [...linesArr, ...lines];
}
export function applyReplaceText(lines, oldText, newText) {
    const content = lines.join("\n");
    const index = content.indexOf(oldText);
    if (index === -1) {
        throw new Error(`Text not found: "${oldText}"`);
    }
    // Check for uniqueness
    const secondIndex = content.indexOf(oldText, index + 1);
    if (secondIndex !== -1) {
        throw new Error(`Text matches multiple locations: "${oldText}"`);
    }
    const newContent = content.slice(0, index) + newText + content.slice(index + oldText.length);
    return newContent.split("\n");
}
//# sourceMappingURL=edit-operation-primitives.js.map
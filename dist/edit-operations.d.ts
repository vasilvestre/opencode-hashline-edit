import type { HashlineEdit, HashlineApplyReport } from "./types.js";
export declare function generateFreshAnchors(lines: string[], hashLength: number): Array<{
    line: number;
    hash: string;
    content: string;
}>;
export declare function applyHashlineEditsWithReport(content: string, edits: HashlineEdit[], hashLength?: number): HashlineApplyReport;
export declare function applyHashlineEdits(content: string, edits: HashlineEdit[], hashLength?: number): string;
//# sourceMappingURL=edit-operations.d.ts.map
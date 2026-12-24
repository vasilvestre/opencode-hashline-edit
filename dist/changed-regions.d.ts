/**
 * Which lines an edit call touched, and the anchors the model needs after it.
 *
 * Returning the whole file after each edit cost more than the edits saved: on a
 * 900-line file, twelve edits put twelve copies of it in the context.
 */
/** Lines [start, end) of the new file, 0-based. `delta` is how many lines the change added. */
export interface ChangedRegion {
    start: number;
    end: number;
    delta: number;
}
/** Adds the change between two versions, and moves the regions already known. */
export declare function trackChange(regions: ChangedRegion[], before: string[], after: string[]): ChangedRegion[];
/**
 * Fresh anchors around each change. Elsewhere an ID is still right, only its
 * line number may have moved: say by how much instead of repeating the lines.
 */
export declare function renderFreshAnchors(lines: string[], regions: ChangedRegion[], hashLength: number): string[];
//# sourceMappingURL=changed-regions.d.ts.map
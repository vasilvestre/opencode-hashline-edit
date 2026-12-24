/**
 * Which lines an edit call touched, and the anchors the model needs after it.
 *
 * Returning the whole file after each edit cost more than the edits saved: on a
 * 900-line file, twelve edits put twelve copies of it in the context.
 */

import { computeContextHash } from "./validation.js"

/** Lines [start, end) of the new file, 0-based. `delta` is how many lines the change added. */
export interface ChangedRegion {
  start: number
  end: number
  delta: number
}

/** Adds the change between two versions, and moves the regions already known. */
export function trackChange(regions: ChangedRegion[], before: string[], after: string[]): ChangedRegion[] {
  const shortest = Math.min(before.length, after.length)
  let prefix = 0
  while (prefix < shortest && before[prefix] === after[prefix]) prefix++
  let suffix = 0
  while (suffix < shortest - prefix && before[before.length - 1 - suffix] === after[after.length - 1 - suffix]) suffix++

  const oldEnd = before.length - suffix
  const delta = after.length - before.length
  const change: ChangedRegion = { start: prefix, end: after.length - suffix, delta }
  const others: ChangedRegion[] = []
  for (const region of regions) {
    if (region.end <= prefix) others.push(region)
    else if (region.start >= oldEnd) others.push({ ...region, start: region.start + delta, end: region.end + delta })
    else {
      change.start = Math.min(change.start, region.start)
      change.end = Math.max(change.end, region.end + delta)
      change.delta += region.delta
    }
  }
  return [...others, change].sort((a, b) => a.start - b.start)
}

// An ID covers a line and its two neighbours, so it changes one line past the
// edit. The second line is there to recognise the place.
const MARGIN = 2

/**
 * Fresh anchors around each change. Elsewhere an ID is still right, only its
 * line number may have moved: say by how much instead of repeating the lines.
 */
export function renderFreshAnchors(lines: string[], regions: ChangedRegion[], hashLength: number): string[] {
  const out: string[] = []
  let shown = 0
  let moved = 0
  regions.forEach((region, index) => {
    for (let i = Math.max(shown, region.start - MARGIN); i < Math.min(lines.length, region.end + MARGIN); i++) {
      out.push(`${i + 1}#${computeContextHash(lines, i, hashLength)}|${lines[i]}`)
      shown = i + 1
    }
    moved += region.delta
    const next = regions[index + 1]
    const last = next ? Math.max(shown, next.start - MARGIN) : lines.length
    if (last <= shown) return
    const range = next ? `lines ${shown + 1}-${last}` : `lines ${shown + 1} to the end`
    out.push(moved === 0 ? `... ${range}: anchors unchanged` : `... ${range}: same IDs, line numbers moved by ${moved > 0 ? "+" : ""}${moved}`)
  })
  return out
}

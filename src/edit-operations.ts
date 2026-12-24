import { dedupeEdits } from "./edit-deduplication.js"
import { collectLineRefs, detectOverlappingRanges, getEditLineNumber } from "./edit-ordering.js"
import { trackChange } from "./changed-regions.js"
import type { ChangedRegion } from "./changed-regions.js"
import type { HashlineEdit, HashlineApplyReport } from "./types.js"
import {
  applyAppend,
  applyInsertAfter,
  applyInsertBefore,
  applyPrepend,
  applyReplaceLines,
  applyReplaceText,
  applySetLine,
} from "./edit-operation-primitives.js"
import { validateLineRefs, parseLineRef } from "./validation.js"

function arraysEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false
  }
  return true
}

export function applyHashlineEditsWithReport(
  content: string,
  edits: HashlineEdit[],
  hashLength: number = 2,
): HashlineApplyReport {
  if (edits.length === 0) {
    return { content, noopEdits: 0, deduplicatedEdits: 0, regions: [], origins: content.split("\n").map((_, i) => i) }
  }

  const dedupeResult = dedupeEdits(edits)
  const EDIT_PRECEDENCE: Record<string, number> = { replace: 0, append: 1, prepend: 2, replace_text: 3 }

  const sortedEdits = [...dedupeResult.edits].sort((a, b) => {
    const lineA = getEditLineNumber(a)
    const lineB = getEditLineNumber(b)
    if (lineB !== lineA) return lineB - lineA
    return (EDIT_PRECEDENCE[a.op] ?? 3) - (EDIT_PRECEDENCE[b.op] ?? 3)
  })

  let noopEdits = 0
  let regions: ChangedRegion[] = []
  let lines = content.length === 0 ? [] : content.split("\n")

  const origins: Array<number | null> = lines.map((_, i) => i)

  // Collect all refs for validation (only for anchor-based ops)
  const refs = collectLineRefs(sortedEdits)
  if (refs.size > 0) {
    validateLineRefs(lines, refs, hashLength)
  }

  const overlapError = detectOverlappingRanges(sortedEdits)
  if (overlapError) throw new Error(overlapError)

  for (const edit of sortedEdits) {
    let next: string[]
    // Where the edit cuts, and how many lines it takes out.
    let at: number
    let removed = 0
    const line = edit.op !== "replace_text" && edit.pos ? parseLineRef(edit.pos, hashLength)!.line : null
    switch (edit.op) {
      case "replace": {
        next = edit.end
          ? applyReplaceLines(lines, edit.pos, edit.end, edit.lines, { skipValidation: true, hashLength })
          : applySetLine(lines, edit.pos, edit.lines, { skipValidation: true, hashLength })
        at = line! - 1
        removed = edit.end ? parseLineRef(edit.end, hashLength)!.line - at : 1
        break
      }
      case "append": {
        next = edit.pos
          ? applyInsertAfter(lines, edit.pos, edit.lines, { skipValidation: true, hashLength })
          : applyAppend(lines, edit.lines)
        at = line ?? lines.length
        break
      }
      case "prepend": {
        next = edit.pos
          ? applyInsertBefore(lines, edit.pos, edit.lines, { skipValidation: true, hashLength })
          : applyPrepend(lines, edit.lines)
        at = line === null ? 0 : line - 1
        break
      }
      case "replace_text": {
        next = applyReplaceText(lines, edit.oldText, edit.newText)
        const content = lines.join("\n")
        at = content.slice(0, content.indexOf(edit.oldText)).split("\n").length - 1
        removed = edit.oldText.split("\n").length
        break
      }
    }
    if (arraysEqual(next, lines)) {
      noopEdits++
      continue
    }
    origins.splice(at, removed, ...Array<null>(next.length - lines.length + removed).fill(null))
    regions = trackChange(regions, lines, next)
    lines = next
  }

  return {
    content: lines.join("\n"),
    noopEdits,
    deduplicatedEdits: dedupeResult.deduplicatedEdits,
    regions,
    origins,
  }
}

export function applyHashlineEdits(content: string, edits: HashlineEdit[], hashLength: number = 2): string {
  return applyHashlineEditsWithReport(content, edits, hashLength).content
}

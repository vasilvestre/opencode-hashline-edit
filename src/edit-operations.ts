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
import { validateLineRefs, computeContextHash } from "./validation.js"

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
    return { content, noopEdits: 0, deduplicatedEdits: 0, regions: [] }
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

  // Collect all refs for validation (only for anchor-based ops)
  const refs = collectLineRefs(sortedEdits)
  if (refs.size > 0) {
    validateLineRefs(lines, refs, hashLength)
  }

  const overlapError = detectOverlappingRanges(sortedEdits)
  if (overlapError) throw new Error(overlapError)

  for (const edit of sortedEdits) {
    switch (edit.op) {
      case "replace": {
        const next = edit.end
          ? applyReplaceLines(lines, edit.pos, edit.end, edit.lines, { skipValidation: true, hashLength })
          : applySetLine(lines, edit.pos, edit.lines, { skipValidation: true, hashLength })
        if (arraysEqual(next, lines)) {
          noopEdits++
          break
        }
        regions = trackChange(regions, lines, next)
        lines = next
        break
      }
      case "append": {
        const next = edit.pos
          ? applyInsertAfter(lines, edit.pos, edit.lines, { skipValidation: true, hashLength })
          : applyAppend(lines, edit.lines)
        if (arraysEqual(next, lines)) {
          noopEdits++
          break
        }
        regions = trackChange(regions, lines, next)
        lines = next
        break
      }
      case "prepend": {
        const next = edit.pos
          ? applyInsertBefore(lines, edit.pos, edit.lines, { skipValidation: true, hashLength })
          : applyPrepend(lines, edit.lines)
        if (arraysEqual(next, lines)) {
          noopEdits++
          break
        }
        regions = trackChange(regions, lines, next)
        lines = next
        break
      }
      case "replace_text": {
        const next = applyReplaceText(lines, edit.oldText, edit.newText)
        if (arraysEqual(next, lines)) {
          noopEdits++
          break
        }
        regions = trackChange(regions, lines, next)
        lines = next
        break
      }
    }
  }

  return {
    content: lines.join("\n"),
    noopEdits,
    deduplicatedEdits: dedupeResult.deduplicatedEdits,
    regions,
  }
}

export function applyHashlineEdits(content: string, edits: HashlineEdit[], hashLength: number = 2): string {
  return applyHashlineEditsWithReport(content, edits, hashLength).content
}

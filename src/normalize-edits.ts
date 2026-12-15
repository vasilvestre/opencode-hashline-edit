/**
 * Normalize raw hashline edits to internal format
 */

import type { RawHashlineEdit } from "./types.js"
import type { HashlineEdit } from "./types.js"
import { getRefPattern, normalizeAnchor } from "./validation.js"
import { NIBBLE_STR } from "./constants.js"

export function normalizeHashlineEdits(rawEdits: RawHashlineEdit[], hashLength: number = 2): HashlineEdit[] {
  if (!Array.isArray(rawEdits)) {
    throw new Error(`edits must be an array of edit objects (got ${typeof rawEdits})`)
  }
  const refPattern = getRefPattern(hashLength)

  return rawEdits.map((raw, index) => {
    const label = `edits[${index}]`
    if (raw === null || typeof raw !== "object") {
      throw new Error(`${label} must be an object with an "op" field`)
    }
    if (raw.op === "replace") {
      const lines = requireLines(raw.lines, label, "replace")
      const pos = requireRef(raw.pos, refPattern, label, "replace", "pos")
      const end = optionalRef(raw.end, refPattern, label, "end")
      return { op: "replace", lines, pos, end }
    }
    if (raw.op === "append") {
      const lines = requireLines(raw.lines, label, "append")
      const pos = optionalRef(raw.pos, refPattern, label, "pos")
      return { op: "append", lines, pos }
    }
    if (raw.op === "prepend") {
      const lines = requireLines(raw.lines, label, "prepend")
      const pos = optionalRef(raw.pos, refPattern, label, "pos")
      return { op: "prepend", lines, pos }
    }
    if (raw.op === "replace_text") {
      if (typeof raw.oldText !== "string" || raw.oldText.length === 0) {
        throw new Error(`${label} (replace_text) requires a non-empty "oldText" string`)
      }
      if (typeof raw.newText !== "string") {
        throw new Error(`${label} (replace_text) requires "newText" as a string (use "" to delete)`)
      }
      return { op: "replace_text", oldText: raw.oldText, newText: raw.newText }
    }
    throw new Error(
      `${label}: unknown op "${String((raw as { op?: unknown }).op)}"; expected replace, append, prepend or replace_text`,
    )
  })
}

function requireLines(lines: string | string[] | null | undefined, label: string, op: string): string | string[] {
  if (typeof lines === "string") return lines
  if (Array.isArray(lines)) {
    if (lines.every((line) => typeof line === "string")) return lines
    throw new Error(`${label} (${op}) "lines" array must contain only strings`)
  }
  throw new Error(`${label} (${op}) requires "lines" as a string or an array of strings`)
}

function requireRef(
  ref: string | undefined,
  pattern: RegExp,
  label: string,
  op: string,
  field: string,
): string {
  if (typeof ref !== "string" || normalizeAnchor(ref) === "") {
    throw new Error(`${label} (${op}) requires "${field}" as a LINE#ID anchor (e.g. "42#ZP")`)
  }
  return validateRef(ref, pattern, `${label}.${field}`)
}

function optionalRef(
  ref: string | undefined,
  pattern: RegExp,
  label: string,
  field: string,
): string | undefined {
  if (ref === undefined || ref === null) return undefined
  if (typeof ref !== "string") {
    throw new Error(`${label} "${field}" must be a LINE#ID anchor string (e.g. "42#ZP")`)
  }
  const normalized = normalizeAnchor(ref)
  if (normalized === "") return undefined
  return validateRef(ref, pattern, `${label}.${field}`)
}

function validateRef(ref: string, pattern: RegExp, label: string): string {
  const normalized = normalizeAnchor(ref)
  if (!normalized.match(pattern)) {
    // A hash with characters outside the alphabet is not a stale anchor, but the
    // old message called it a format error while the format looked fine, so the
    // model retried the same wrong string. Name the alphabet instead.
    throw new Error(
      `Invalid LINE#ID at ${label}: "${ref}". An anchor is "LINE#ID" where ID uses only the letters ${NIBBLE_STR} (e.g. "42#ZP"). ` +
        `Copy the tag from the read output instead of guessing it.`,
    )
  }
  return normalized
}

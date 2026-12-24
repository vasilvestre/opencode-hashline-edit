/**
 * Validation utilities for hashline edits
 */

import { HashlineMismatchError, NoopLoopError } from "./types.js"
export { HashlineMismatchError, NoopLoopError } from "./types.js"
import { NIBBLE_STR, DEFAULT_HASH_LENGTH, MIN_HASH_LENGTH, MAX_HASH_LENGTH, buildRefPattern, buildOutputPattern, buildHashDict } from "./constants.js"

export function computeLineHash(content: string, hashLength: number = DEFAULT_HASH_LENGTH): string {
  let hash = 0
  for (let i = 0; i < content.length; i++) {
    hash = ((hash << 5) - hash + content.charCodeAt(i)) | 0
  }
  hash = avalanche(hash)
  const dict = buildHashDict(hashLength)
  const high = (hash >>> 4) & 0x0f
  const low = hash & 0x0f
  // For hashLength > 2, we need more bits
  if (hashLength === 2) {
    return `${NIBBLE_STR[high & 0x0f]}${NIBBLE_STR[low & 0x0f]}`
  }
  // For 3-4 chars, use more of the hash. >>> 0 keeps the hex unsigned: a negative
  // hash formats with a leading "-", which the anchor pattern rejects.
  const hashStr = (hash >>> 0).toString(16).padStart(8, "0")
  return hashStr.slice(-hashLength).toUpperCase().replace(/[0-9A-F]/g, (c) => NIBBLE_STR[parseInt(c, 16) % NIBBLE_STR.length])
}

// The bare 31-multiplier hash cancels case flips. A char code difference of 32
// at position i contributes 32 * 31^i, and 31 is -1 modulo 8, so for every
// even-length word the sum is a multiple of 256: "path" and "PATH" hashed the
// same, and a stale anchor passed validation on content that had changed case.
// One avalanche round scatters that difference across the bits we read back.
function avalanche(hash: number): number {
  hash ^= hash >>> 16
  hash = Math.imul(hash, 0x85ebca6b)
  hash ^= hash >>> 13
  hash = Math.imul(hash, 0xc2b2ae35)
  hash ^= hash >>> 16
  return hash | 0
}

export function computeContextHash(lines: string[], lineIndex: number, hashLength: number = DEFAULT_HASH_LENGTH): string {
  // Context-based hashing: include prev, curr, next lines
  const contextLines: string[] = []
  if (lineIndex > 0) contextLines.push(lines[lineIndex - 1])
  contextLines.push(lines[lineIndex])
  if (lineIndex < lines.length - 1) contextLines.push(lines[lineIndex + 1])
  const contextContent = contextLines.join("\n")
  return computeLineHash(contextContent, hashLength)
}

export const HASHLINE_REF_PATTERN = buildRefPattern(DEFAULT_HASH_LENGTH)
export const HASHLINE_OUTPUT_PATTERN = buildOutputPattern(DEFAULT_HASH_LENGTH)

export function getRefPattern(hashLength: number): RegExp {
  return buildRefPattern(hashLength)
}

export function getOutputPattern(hashLength: number): RegExp {
  return buildOutputPattern(hashLength)
}

export function validateLineRefs(
  lines: string[],
  refs: Map<string, { line: number; hash: string }>,
  hashLength: number = DEFAULT_HASH_LENGTH,
): void {
  // Report every wrong anchor at once: a model that learns them one by one
  // sends the whole batch again each time.
  const wrong: string[] = []
  const shown = new Set<number>()
  for (const [ref, { line, hash }] of refs) {
    if (line < 1 || line > lines.length) {
      throw new HashlineMismatchError(
        `Line ${line} out of range (1-${lines.length}) for ref ${ref}`,
      )
    }
    const actualHash = computeContextHash(lines, line - 1, hashLength)
    if (actualHash === hash) continue
    wrong.push(`Hash mismatch at line ${line}: expected ${hash}, got ${actualHash}.`)
    for (let i = Math.max(0, line - 2); i <= Math.min(lines.length - 1, line); i++) shown.add(i)
  }
  if (wrong.length === 0) return
  const anchors = [...shown].sort((a, b) => a - b).map((i) => `${i + 1}#${computeContextHash(lines, i, hashLength)}|${lines[i]}`)
  const place = wrong.length === 1 ? "this line and its neighbors" : "these lines and their neighbors"
  throw new HashlineMismatchError(
    `${wrong.join("\n")}\nFile content may have changed. Current anchors for ${place}:\n` +
      `${anchors.join("\n")}\n` +
      `Re-read the file and use fresh LINE#ID tags.`,
  )
}

// Models paste anchors with noise: surrounding whitespace, a leading `$`, or the
// rest of a read line (`|content`). Strip that noise, then validate strictly.
export function normalizeAnchor(ref: string): string {
  let value = ref.trim()
  if (value.startsWith("$")) value = value.slice(1).trim()
  const pipe = value.indexOf("|")
  if (pipe !== -1) value = value.slice(0, pipe).trim()
  return value
}

export function parseLineRef(ref: string, hashLength: number = DEFAULT_HASH_LENGTH): { line: number; hash: string } | null {
  const pattern = getRefPattern(hashLength)
  const match = normalizeAnchor(ref).match(pattern)
  if (!match) return null
  return { line: parseInt(match[1], 10), hash: match[2] }
}

export function formatLineRef(line: number, hash: string): string {
  return `${line}#${hash}`
}

// Noop loop tracking
const noopLoopCounter = new Map<string, number>()

export function checkNoopLoop(filePath: string): void {
  const count = noopLoopCounter.get(filePath) ?? 0
  if (count >= 3) {
    noopLoopCounter.delete(filePath)
    throw new NoopLoopError(
      `Three consecutive no-op edits on ${filePath}. File content unchanged. Re-read and provide different content.`,
    )
  }
  noopLoopCounter.set(filePath, count + 1)
}

export function resetNoopLoop(filePath: string): void {
  noopLoopCounter.delete(filePath)
}

export function incrementNoopLoop(filePath: string): void {
  const count = noopLoopCounter.get(filePath) ?? 0
  noopLoopCounter.set(filePath, count + 1)
}
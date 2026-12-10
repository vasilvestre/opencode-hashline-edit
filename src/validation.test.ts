import { describe, expect, it } from "vitest"
import { computeLineHash, getRefPattern, validateLineRefs } from "./validation.js"
import { normalizeHashlineEdits } from "./normalize-edits.js"
import { HashlineMismatchError } from "./types.js"

describe("computeLineHash", () => {
  // The 31-multiplier hash cancelled any all-caps rewrite of an even-length word:
  // the case delta summed to a multiple of 256, so a stale anchor still matched.
  it("changes when a word is uppercased", () => {
    for (const word of ["path", "beta", "true", "read", "edit"]) {
      expect(computeLineHash(word.toUpperCase())).not.toBe(computeLineHash(word))
    }
  })

  it("changes when one character flips case", () => {
    expect(computeLineHash("Beta")).not.toBe(computeLineHash("beta"))
  })

  it("keeps the same hash for the same content", () => {
    expect(computeLineHash("const x = 1")).toBe(computeLineHash("const x = 1"))
  })

  it("returns an anchor the ref pattern accepts at every hash length", () => {
    for (const hashLength of [2, 3, 4]) {
      const hash = computeLineHash("some content", hashLength)
      expect(hash).toHaveLength(hashLength)
      expect(`7#${hash}`).toMatch(getRefPattern(hashLength))
    }
  })
})

describe("validateLineRefs", () => {
  it("rejects an anchor whose line changed case", () => {
    const before = ["const path = 'a'"]
    const after = ["const PATH = 'a'"]
    const stale = computeLineHash("const path = 'a'")
    expect(() =>
      validateLineRefs(after, new Map([["1#", { line: 1, hash: stale }]])),
    ).toThrow(HashlineMismatchError)
  })
})

describe("normalizeHashlineEdits", () => {
  it("names the alphabet when the anchor hash cannot exist", () => {
    expect(() =>
      normalizeHashlineEdits([{ op: "replace", pos: "2#AA", lines: "x" }]),
    ).toThrow(/ZPMQVRWSNKTXJBYH/)
  })
})

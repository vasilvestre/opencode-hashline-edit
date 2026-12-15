import { describe, expect, it } from "vitest"
import { computeContextHash, computeLineHash, getRefPattern, parseLineRef, validateLineRefs } from "./validation.js"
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

  it("includes fresh anchors for the line and its neighbors on mismatch", () => {
    const lines = ["alpha", "beta", "gamma"]
    const stale = computeContextHash(lines, 1)
    const changed = ["alpha", "BETA", "gamma"]
    let message = ""
    try {
      validateLineRefs(changed, new Map([["2#" + stale, { line: 2, hash: stale }]]))
    } catch (error) {
      message = (error as Error).message
    }
    for (let i = 0; i < changed.length; i++) {
      const anchor = `${i + 1}#${computeContextHash(changed, i)}|${changed[i]}`
      expect(message).toContain(anchor)
    }
  })
})

describe("parseLineRef anchor noise", () => {
  const hash = computeLineHash("ctx", 2)
  it.each([
    `2#${hash}`,
    `  2#${hash}  `,
    `$2#${hash}`,
    `$ 2#${hash}`,
    `2#${hash}|line content`,
    `  2#${hash}|line content  `,
  ])("parses %j", (ref) => {
    expect(parseLineRef(ref)).toEqual({ line: 2, hash })
  })

  it("still rejects a wrong alphabet", () => {
    expect(parseLineRef("2#AA")).toBeNull()
  })

  it("still rejects a wrong line number", () => {
    expect(parseLineRef("x#ZP")).toBeNull()
  })
})

describe("normalizeHashlineEdits", () => {
  it("names the alphabet when the anchor hash cannot exist", () => {
    expect(() =>
      normalizeHashlineEdits([{ op: "replace", pos: "2#AA", lines: "x" }]),
    ).toThrow(/ZPMQVRWSNKTXJBYH/)
  })

  it("normalizes anchor noise in stored edits", () => {
    const [edit] = normalizeHashlineEdits([
      { op: "replace", pos: " $2#ZP|const x = 1 " , lines: "y" },
    ])
    expect(edit.op === "replace" && edit.pos).toBe("2#ZP")
  })

  it("reports a missing replace pos", () => {
    expect(() =>
      normalizeHashlineEdits([{ op: "replace", lines: "x" }]),
    ).toThrow(/edits\[0\].*requires "pos"/)
  })

  it("reports missing lines for replace", () => {
    expect(() =>
      normalizeHashlineEdits([{ op: "replace", pos: "1#ZP" }]),
    ).toThrow(/edits\[0\].*requires "lines"/)
  })

  it("reports missing oldText and newText for replace_text", () => {
    expect(() =>
      normalizeHashlineEdits([{ op: "replace_text", newText: "x" }]),
    ).toThrow(/requires a non-empty "oldText"/)
    expect(() =>
      normalizeHashlineEdits([{ op: "replace_text", oldText: "x" }]),
    ).toThrow(/requires "newText"/)
  })

  it("allows an empty newText string to delete text", () => {
    expect(
      normalizeHashlineEdits([{ op: "replace_text", oldText: "x", newText: "" }]),
    ).toEqual([{ op: "replace_text", oldText: "x", newText: "" }])
  })

  it("reports an unknown op with its index", () => {
    expect(() =>
      normalizeHashlineEdits([{ op: "nope" as never }]),
    ).toThrow(/edits\[0\]: unknown op "nope"/)
  })
})

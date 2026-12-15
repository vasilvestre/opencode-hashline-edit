import { describe, expect, it } from "vitest"
import { classifyError } from "./plugin-log.js"

describe("classifyError", () => {
  it.each([
    ["Hash mismatch at line 2", "anchor_mismatch"],
    ["Invalid LINE#ID at edits[0].pos", "anchor_format"],
    ['edits[0] (replace) requires "pos"', "missing_field"],
    ['Text not found: "abc"', "text_not_found"],
    ["Overlapping edits: 1-2 overlaps 2-3", "overlap"],
    ["No changes made to file", "noop"],
    ["File not found: /tmp/x", "file_not_found"],
    ["boom", "other"],
  ] as const)("classifies %j", (message, code) => {
    expect(classifyError(new Error(message))).toBe(code)
  })
})

import { describe, expect, it } from "vitest"
import { withEditHint } from "./edit-nudge.js"

describe("withEditHint", () => {
  it.each([
    "Could not find oldString in /tmp/a.ts. It must match exactly.",
    "Found 2 matches for oldString, but expected exactly one.",
    "No changes to apply: oldString and newString are identical.",
  ])("adds the anchor tip to %s", (message) => {
    const result = withEditHint(new Error(message))
    expect(result).toBeInstanceOf(Error)
    expect((result as Error).message).toContain(message)
    expect((result as Error).message).toContain("hashline_edit")
  })

  it("leaves an unrelated failure alone", () => {
    const original = new Error("EACCES: permission denied")
    expect(withEditHint(original)).toBe(original)
  })

  it("handles a thrown string", () => {
    expect(String(withEditHint("Could not find oldString"))).toContain("hashline_edit")
    expect(withEditHint("boom")).toBe("boom")
  })
})

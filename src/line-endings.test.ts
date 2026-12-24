import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { expect, it } from "vitest"
import { executeHashlineEditTool } from "./hashline-edit-executor.js"

it.each(["\n", "\r\n"])("keeps the line endings of the file: %j", async (eol) => {
  const file = join(mkdtempSync(join(tmpdir(), "hashline-eol-")), "a.txt")
  writeFileSync(file, ["a", "b", "c", ""].join(eol))
  const edits = [{ op: "replace_text", oldText: "b", newText: "B\nB2" }]
  const result = await executeHashlineEditTool({ filePath: file, edits } as any, { progress: async () => {} } as any, undefined)
  expect(result).toMatch(/^Updated/)
  expect(readFileSync(file, "utf-8")).toBe(["a", "B", "B2", "c", ""].join(eol))
})

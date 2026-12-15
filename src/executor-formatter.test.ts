import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { executeHashlineEditTool } from "./hashline-edit-executor.js"
import type { ToolContext } from "./hashline-edit-executor.js"
import { computeContextHash } from "./validation.js"

const dirs: string[] = []

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function makeDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "hashline-exec-"))
  dirs.push(dir)
  return dir
}

function toolContext(): ToolContext {
  return {
    sessionID: "ses",
    messageID: "msg",
    signal: new AbortController().signal,
    progress: async () => {},
  }
}

describe("formatter path", () => {
  it("returns fresh anchors computed after the formatter rewrites the file", async () => {
    const dir = makeDir()
    const file = join(dir, "a.txt")
    const original = ["one", "two", "three"].join("\n")
    writeFileSync(file, original)
    const lines = original.split("\n")
    const pos = `2#${computeContextHash(lines, 1)}`

    const client = {
      api: {
        post: async () => {
          // Formatter doubles the edited line; pre-format anchor would be stale.
          writeFileSync(file, readFileSync(file, "utf-8").replace("TWO", "TWO!").replace("one", "ONE"))
        },
      },
    }
    const telemetry = { formatterRan: false }
    const result = await executeHashlineEditTool(
      { filePath: file, edits: [{ op: "replace", pos, lines: "TWO" }] },
      toolContext(),
      {},
      { client },
      telemetry,
    )

    expect(telemetry.formatterRan).toBe(true)
    expect(result).toContain("(formatted)")
    const formatted = readFileSync(file, "utf-8").split("\n")
    for (let i = 0; i < formatted.length; i++) {
      const anchor = `${i + 1}#${computeContextHash(formatted, i)}|${formatted[i]}`
      expect(result).toContain(anchor)
    }
  })
})

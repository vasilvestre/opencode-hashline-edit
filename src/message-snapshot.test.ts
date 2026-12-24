import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { executeHashlineEditTool } from "./hashline-edit-executor.js"
import { computeContextHash } from "./validation.js"

const dir = mkdtempSync(join(tmpdir(), "hashline-message-"))
let files = 0
const makeFile = (lines: string[]) => {
  const file = join(dir, `${files++}.txt`)
  writeFileSync(file, lines.join("\n"))
  return file
}
const send = (filePath: string, messageID: string, ...edits: any[]) =>
  executeHashlineEditTool({ filePath, edits }, { messageID, progress: async () => {} } as any, undefined)
const numbered = (n: number) => Array.from({ length: n }, (_, i) => `line ${i + 1}`)
const at = (lines: string[], n: number) => `${n}#${computeContextHash(lines, n - 1)}`

describe("calls of one message", () => {
  it("end up like one call with all the edits", async () => {
    for (let seed = 1; seed <= 500; seed++) {
      let state = seed
      const random = () => (state = (state * 48271) % 2147483647) / 2147483647
      // Few different lines, so that wrong places can look right.
      const lines = Array.from({ length: 10 + Math.floor(random() * 50) }, () => `text ${Math.floor(random() * 4)}`)
      const edits: any[] = []
      for (let n = 1; n <= lines.length; n++) {
        if (random() > 0.25) continue
        const op = ["replace", "append", "prepend"][Math.floor(random() * 3)]
        const added = Array.from({ length: Math.floor(random() * 3) + (op === "replace" ? 0 : 1) }, (_, i) => `new ${n}.${i}`)
        const last = op === "replace" ? Math.min(lines.length, n + Math.floor(random() * 3)) : n
        edits.push({ op, pos: at(lines, n), ...(last > n ? { end: at(lines, last) } : {}), lines: added })
        n = last
      }
      if (!edits.length) continue
      const together = makeFile(lines)
      expect(await send(together, `one ${seed}`, ...edits)).toMatch(/^Updated/)

      const apart = makeFile(lines)
      const shuffled = edits.map((edit) => ({ edit, key: random() })).sort((a, b) => a.key - b.key)
      for (const { edit } of shuffled) expect(await send(apart, `many ${seed}`, edit), `seed ${seed}`).toMatch(/^Updated/)
      expect(readFileSync(apart, "utf-8"), `seed ${seed}`).toBe(readFileSync(together, "utf-8"))
    }
  })

  it("tells equal lines apart", async () => {
    const lines = ["same", "same", "end"]
    const file = makeFile(lines)
    await send(file, "m", { op: "append", pos: at(lines, 1), lines: "same" })
    await send(file, "m", { op: "replace", pos: at(lines, 2), lines: "second" })
    expect(readFileSync(file, "utf-8")).toBe("same\nsame\nsecond\nend")
  })

  it("cannot edit a line that an earlier call replaced", async () => {
    const lines = numbered(6)
    const file = makeFile(lines)
    await send(file, "m", { op: "replace", pos: at(lines, 3), lines: "new" })
    expect(await send(file, "m", { op: "replace", pos: at(lines, 3), lines: "other" })).toMatch(/hash mismatch/)
  })

  it("cannot replace a line that an earlier call added inside the range", async () => {
    const lines = numbered(6)
    const file = makeFile(lines)
    await send(file, "m", { op: "append", pos: at(lines, 3), lines: "added" })
    expect(await send(file, "m", { op: "replace", pos: at(lines, 2), end: at(lines, 5), lines: "x" })).toMatch(/hash mismatch/)
    expect(readFileSync(file, "utf-8")).toContain("added")
  })
})

describe("line numbers are followed", () => {
  const lines = numbered(8)
  const insert = { op: "append", pos: at(lines, 1), lines: "added" }
  const later = { op: "replace", pos: at(lines, 6), lines: "x" }

  it("not in the next message: the model has seen the result", async () => {
    const file = makeFile(lines)
    await send(file, "first", insert)
    expect(await send(file, "second", later)).toMatch(/hash mismatch/)
  })

  it("not when something else changed the file in between", async () => {
    const file = makeFile(lines)
    await send(file, "m", insert)
    writeFileSync(file, readFileSync(file, "utf-8").replace("line 8", "changed elsewhere"))
    expect(await send(file, "m", later)).toMatch(/hash mismatch/)
  })
})

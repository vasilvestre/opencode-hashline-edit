import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { homedir, tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { classifyError, resolveLogPath, writePluginLog } from "./plugin-log.js"

const originalEnv = process.env.OPENCODE_PLUGIN_LOG

afterEach(() => {
  if (originalEnv === undefined) delete process.env.OPENCODE_PLUGIN_LOG
  else process.env.OPENCODE_PLUGIN_LOG = originalEnv
})

describe("resolveLogPath", () => {
  it("returns null when no option and no env is set", () => {
    delete process.env.OPENCODE_PLUGIN_LOG
    expect(resolveLogPath(undefined)).toBeNull()
    expect(resolveLogPath("")).toBeNull()
  })

  it("maps true and '1' to the default metrics file", () => {
    delete process.env.OPENCODE_PLUGIN_LOG
    const expected = join(homedir(), ".local/share/opencode/plugin-metrics.jsonl")
    expect(resolveLogPath(true)).toBe(expected)
    expect(resolveLogPath("1")).toBe(expected)
  })

  it("uses an explicit string path and falls back to the env var", () => {
    delete process.env.OPENCODE_PLUGIN_LOG
    expect(resolveLogPath("/tmp/a.jsonl")).toBe("/tmp/a.jsonl")
    process.env.OPENCODE_PLUGIN_LOG = "/tmp/b.jsonl"
    expect(resolveLogPath(undefined)).toBe("/tmp/b.jsonl")
    expect(resolveLogPath(true)).toBe(join(homedir(), ".local/share/opencode/plugin-metrics.jsonl"))
  })
})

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

describe("writePluginLog", () => {
  it("appends one JSON line with the event shape", () => {
    const dir = mkdtempSync(join(tmpdir(), "hashline-log-"))
    try {
      const path = join(dir, "nested", "events.jsonl")
      const fields = {
        event: "execute" as const,
        outcome: "error" as const,
        errorCode: "anchor_mismatch" as const,
        editCount: 1,
        ops: ["replace"],
        formatterRan: false,
      }
      writePluginLog(path, fields)
      writePluginLog(path, { ...fields, outcome: "ok", errorCode: undefined })
      const lines = readFileSync(path, "utf-8").trim().split("\n")
      expect(lines).toHaveLength(2)
      const first = JSON.parse(lines[0])
      expect(first).toMatchObject({
        plugin: "opencode-hashline-edit",
        ...fields,
      })
      expect(typeof first.ts).toBe("string")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it("is a no-op without a path and never throws on an unwritable path", () => {
    expect(() => writePluginLog(null, {
      event: "execute",
      outcome: "ok",
      editCount: 0,
      ops: [],
      formatterRan: false,
    })).not.toThrow()
    const dir = mkdtempSync(join(tmpdir(), "hashline-log-"))
    const blocker = join(dir, "blocker")
    writeFileSync(blocker, "")
    try {
      // A file used as a parent directory fails fast on every Node version.
      expect(() => writePluginLog(join(blocker, "events.jsonl"), {
        event: "execute",
        outcome: "ok",
        editCount: 0,
        ops: [],
        formatterRan: false,
      })).not.toThrow()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

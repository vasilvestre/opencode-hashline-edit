import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import plugin from "./index.js"
import { tagReadContent } from "./read-anchors.js"
import { computeContextHash } from "./validation.js"

const makeFile = (content: string) => {
  const file = join(mkdtempSync(join(tmpdir(), "hashline-safety-")), "a.txt")
  writeFileSync(file, content)
  return file
}
const anchor = (lines: string[], n: number) => `${n}#${computeContextHash(lines, n - 1)}`

async function setupTools() {
  const tools: Record<string, any> = {
    read: { execute: async () => ({ content: "" }) },
    // Like the built-in edit: read, wait, write.
    edit: {
      description: "edit",
      execute: async ({ path, oldString, newString }: any) => {
        const text = readFileSync(path, "utf-8")
        await new Promise((resolve) => setTimeout(resolve, 5))
        writeFileSync(path, text.replace(oldString, newString))
        return {}
      },
    },
  }
  const registration = { dispose: async () => {} }
  await plugin.setup({
    options: {},
    tool: {
      transform: async (callback: any) => {
        callback({ add: (tool: any) => (tools[tool.options?.namespace ? `${tool.options.namespace}_${tool.name}` : tool.name] = tool), update: (id: string, update: any) => update(tools[id]) })
        return registration
      },
    },
    session: { hook: async () => registration },
  } as any)
  return tools
}

describe("calls sent together on one file", () => {
  const context = { sessionID: "ses", progress: async () => {} }
  const numbers = [2, 5, 8, 11, 14, 17]
  const lines = Array.from({ length: 20 }, (_, i) => `line ${i + 1};`)

  it("keeps every hashline_edit", async () => {
    const tools = await setupTools()
    const filePath = makeFile(lines.join("\n"))
    await Promise.all(
      numbers.map((n) => tools.hashline_edit.execute({ filePath, edits: [{ op: "replace", pos: anchor(lines, n), lines: `new ${n}` }] }, context)),
    )
    const after = readFileSync(filePath, "utf-8")
    for (const n of numbers) expect(after).toContain(`new ${n}`)
  })

  it("keeps hashline_edit and edit side by side", async () => {
    const tools = await setupTools()
    const filePath = makeFile(lines.join("\n"))
    await Promise.all([
      tools.edit.execute({ path: filePath, oldString: "line 2;", newString: "from edit" }, context),
      tools.hashline_edit.execute({ filePath, edits: [{ op: "replace", pos: anchor(lines, 17), lines: "from hashline" }] }, context),
    ])
    const after = readFileSync(filePath, "utf-8")
    expect(after).toContain("from edit")
    expect(after).toContain("from hashline")
  })

  it("goes on after a call that fails", async () => {
    const tools = await setupTools()
    const filePath = makeFile(lines.join("\n"))
    const edit = (pos: string) => tools.hashline_edit.execute({ filePath, edits: [{ op: "replace", pos, lines: "new" }] }, context)
    const results = await Promise.allSettled([edit("99#ZZ"), edit(anchor(lines, 5))])
    expect(results.map((r) => r.status)).toEqual(["rejected", "fulfilled"])
  })
})

describe("a file that changes while it is read", () => {
  it("gives no anchor to a line that is no longer there", () => {
    // Without this, the ID vouches for a line the model has never seen.
    const [first, second] = tagReadContent("1: a\n2: OLD", "a\nNEW").split("\n")
    expect(first).toMatch(/^1#..\|a$/)
    expect(second).toBe("2: OLD")
  })
})

describe("a file that contains LINE#ID text", () => {
  it("keeps it through an edit", async () => {
    const tools = await setupTools()
    const filePath = makeFile("Example:\n42#ZP|const a = 1\nend")
    await tools.hashline_edit.execute({ filePath, edits: [{ op: "replace_text", oldText: "end", newText: "END" }] }, { sessionID: "ses", progress: async () => {} })
    expect(readFileSync(filePath, "utf-8")).toBe("Example:\n42#ZP|const a = 1\nEND")
  })
})

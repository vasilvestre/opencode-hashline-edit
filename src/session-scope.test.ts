import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import plugin from "./index.js"
import { HASHLINE_EDIT_TOOL_NAME } from "./constants.js"
import { computeContextHash } from "./validation.js"

const dirs: string[] = []

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function makeFile(): string {
  const dir = mkdtempSync(join(tmpdir(), "hashline-scope-"))
  dirs.push(dir)
  const file = join(dir, "a.txt")
  writeFileSync(file, "hello\nworld")
  return file
}

function makeHarness(options: Record<string, unknown> = {}) {
  const tools: Record<string, any> = {
    read: { execute: async () => ({ content: "1: hello" }) },
    edit: { description: "edit", execute: async () => ({}) },
  }
  const editor = {
    add(tool: any) {
      tools[tool.options?.namespace ? `${tool.options.namespace}_${tool.name}` : tool.name] = tool
    },
    update(id: string, update: (tool: any) => void) {
      update(tools[id])
    },
  }
  const disposed: string[] = []
  let contextHook: ((event: any) => void) | undefined
  const ctx = {
    options,
    tool: {
      transform: async (callback: (editor: typeof editor) => void) => {
        callback(editor)
        return {
          dispose: async () => {
            disposed.push("tool")
          },
        }
      },
    },
    session: {
      hook: async (name: string, callback: (event: any) => void) => {
        if (name === "context") contextHook = callback
        return {
          dispose: async () => {
            disposed.push("session")
          },
        }
      },
    },
  }
  return {
    ctx,
    tools,
    disposed,
    fireContext: (event: any) => contextHook?.(event),
  }
}

describe("plugin session scoping", () => {
  it("keeps anchors and hashline_edit for an editing session", async () => {
    const file = makeFile()
    const harness = makeHarness()
    const cleanup = await plugin.setup(harness.ctx as any)

    const sessionTools: Record<string, unknown> = {
      read: {},
      edit: {},
      [HASHLINE_EDIT_TOOL_NAME]: {},
    }
    harness.fireContext({ sessionID: "ses-edit", agent: "build", tools: sessionTools })

    expect(sessionTools).toHaveProperty(HASHLINE_EDIT_TOOL_NAME)
    const result = await harness.tools.read.execute(
      { filePath: file },
      { sessionID: "ses-edit" },
    )
    const hash = computeContextHash("hello\nworld".split("\n"), 0)
    expect(result.content).toBe(`1#${hash}|hello`)

    await cleanup?.()
    expect(harness.disposed.sort()).toEqual(["session", "tool"])
  })

  it("drops anchors and hashline_edit for a read-only agent session", async () => {
    const file = makeFile()
    const harness = makeHarness()
    await plugin.setup(harness.ctx as any)

    const sessionTools: Record<string, unknown> = {
      read: {},
      [HASHLINE_EDIT_TOOL_NAME]: {},
    }
    harness.fireContext({ sessionID: "ses-read", agent: "explore", tools: sessionTools })

    expect(sessionTools).not.toHaveProperty(HASHLINE_EDIT_TOOL_NAME)
    const result = await harness.tools.read.execute(
      { filePath: file },
      { sessionID: "ses-read" },
    )
    expect(result.content).toBe("1: hello")
  })

  it("drops anchors when the tool map lacks edit, write and patch", async () => {
    const file = makeFile()
    const harness = makeHarness()
    await plugin.setup(harness.ctx as any)

    const sessionTools: Record<string, unknown> = {
      read: {},
      [HASHLINE_EDIT_TOOL_NAME]: {},
    }
    harness.fireContext({ sessionID: "ses-tools", agent: "build", tools: sessionTools })

    expect(sessionTools).not.toHaveProperty(HASHLINE_EDIT_TOOL_NAME)
    const result = await harness.tools.read.execute(
      { filePath: file },
      { sessionID: "ses-tools" },
    )
    expect(result.content).toBe("1: hello")
  })

  it("fails open when the context event has no tool map or the session is unknown", async () => {
    const file = makeFile()
    const harness = makeHarness()
    await plugin.setup(harness.ctx as any)
    const hash = computeContextHash("hello\nworld".split("\n"), 0)
    const tagged = `1#${hash}|hello`

    harness.fireContext({ sessionID: "ses-missing-tools", agent: "build" })
    const fromMissingTools = await harness.tools.read.execute(
      { filePath: file },
      { sessionID: "ses-missing-tools" },
    )
    expect(fromMissingTools.content).toBe(tagged)

    const fromUnknown = await harness.tools.read.execute(
      { filePath: file },
      { sessionID: "ses-unknown" },
    )
    expect(fromUnknown.content).toBe(tagged)
  })

  it("honours the skipAgents and includeAgents options", async () => {
    const file = makeFile()
    const skipHarness = makeHarness({ skipAgents: ["build"] })
    await plugin.setup(skipHarness.ctx as any)
    const skipTools: Record<string, unknown> = {
      edit: {},
      [HASHLINE_EDIT_TOOL_NAME]: {},
    }
    skipHarness.fireContext({ sessionID: "ses-skip", agent: "build", tools: skipTools })
    expect(skipTools).not.toHaveProperty(HASHLINE_EDIT_TOOL_NAME)
    const skipped = await skipHarness.tools.read.execute(
      { filePath: file },
      { sessionID: "ses-skip" },
    )
    expect(skipped.content).toBe("1: hello")

    const includeHarness = makeHarness({ includeAgents: ["planner"] })
    await plugin.setup(includeHarness.ctx as any)
    const includeTools: Record<string, unknown> = {
      edit: {},
      [HASHLINE_EDIT_TOOL_NAME]: {},
    }
    includeHarness.fireContext({ sessionID: "ses-include", agent: "planner", tools: includeTools })
    expect(includeTools).toHaveProperty(HASHLINE_EDIT_TOOL_NAME)
    const included = await includeHarness.tools.read.execute(
      { filePath: file },
      { sessionID: "ses-include" },
    )
    expect(included.content).toContain("|hello")
  })

  it("restores anchors when a session switches from a read-only agent to an editing agent", async () => {
    const file = makeFile()
    const harness = makeHarness()
    await plugin.setup(harness.ctx as any)

    harness.fireContext({
      sessionID: "ses-switch",
      agent: "explore",
      tools: { read: {}, [HASHLINE_EDIT_TOOL_NAME]: {} },
    })
    const readOnly = await harness.tools.read.execute(
      { filePath: file },
      { sessionID: "ses-switch" },
    )
    expect(readOnly.content).toBe("1: hello")

    const tools: Record<string, unknown> = { edit: {}, [HASHLINE_EDIT_TOOL_NAME]: {} }
    harness.fireContext({ sessionID: "ses-switch", agent: "build", tools })
    expect(tools).toHaveProperty(HASHLINE_EDIT_TOOL_NAME)
    const editing = await harness.tools.read.execute(
      { filePath: file },
      { sessionID: "ses-switch" },
    )
    expect(editing.content).toContain("|hello")
  })

  it("leaves no trace of the plugin in the control group of a rollout", async () => {
    const file = makeFile()
    const harness = makeHarness({ rollout: 0 })
    const failure = new Error("Could not find oldString in the file.")
    harness.tools.edit.execute = async () => {
      throw failure
    }
    await plugin.setup(harness.ctx as any)
    expect(harness.tools.edit.description).not.toBe("edit")

    const tools: Record<string, any> = {
      edit: { description: harness.tools.edit.description },
      [HASHLINE_EDIT_TOOL_NAME]: {},
    }
    await harness.fireContext({ sessionID: "ses-off", agent: "build", tools })

    expect(tools).toEqual({ edit: { description: "edit" } })
    const context = { sessionID: "ses-off" }
    expect((await harness.tools.read.execute({ filePath: file }, context)).content).toBe("1: hello")
    await expect(harness.tools.edit.execute({}, context)).rejects.toThrow(/file\.$/)
  })

  it("keeps the plugin whole in the other group of a rollout", async () => {
    const file = makeFile()
    const harness = makeHarness({ rollout: 100 })
    await plugin.setup(harness.ctx as any)
    const tools: Record<string, any> = { edit: {}, [HASHLINE_EDIT_TOOL_NAME]: {} }
    await harness.fireContext({ sessionID: "ses-on", agent: "build", tools })

    expect(tools).toHaveProperty(HASHLINE_EDIT_TOOL_NAME)
    const result = await harness.tools.read.execute({ filePath: file }, { sessionID: "ses-on" })
    expect(result.content).toContain("|hello")
  })
})

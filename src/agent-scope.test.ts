import { describe, expect, it } from "vitest"
import {
  EDIT_CAPABLE_TOOLS,
  READ_ONLY_AGENTS,
  SessionScope,
  applyContextScope,
  decideReadOnly,
  normalizeAgentList,
} from "./agent-scope.js"
import { HASHLINE_EDIT_TOOL_NAME } from "./constants.js"

describe("decideReadOnly", () => {
  it.each(READ_ONLY_AGENTS)("treats the built-in agent %s as read-only", (agent) => {
    const tools = { read: {}, edit: {}, [HASHLINE_EDIT_TOOL_NAME]: {} }
    expect(decideReadOnly({ agent, tools })).toBe(true)
  })

  it.each(EDIT_CAPABLE_TOOLS)("keeps an agent with %s in its tool map as editing", (tool) => {
    expect(decideReadOnly({ agent: "build", tools: { read: {}, [tool]: {} } })).toBe(false)
  })

  it("treats a session whose tool map lacks edit, write and patch as read-only", () => {
    const tools = { read: {}, grep: {}, glob: {}, [HASHLINE_EDIT_TOOL_NAME]: {} }
    expect(decideReadOnly({ agent: "custom", tools })).toBe(true)
  })

  it("treats an empty tool map as read-only", () => {
    expect(decideReadOnly({ agent: "custom", tools: {} })).toBe(true)
  })

  it("fails open when the tool map is missing", () => {
    expect(decideReadOnly({ agent: "custom" })).toBe(false)
    expect(decideReadOnly({ agent: "custom", tools: null })).toBe(false)
  })

  it("fails open when the agent is unknown and tools are present", () => {
    expect(decideReadOnly({ agent: "custom", tools: { edit: {} } })).toBe(false)
  })

  it("treats skipAgents as read-only even when the agent can edit", () => {
    const event = { agent: "build", tools: { edit: {} } }
    expect(decideReadOnly(event, { skipAgents: ["build"] })).toBe(true)
    expect(decideReadOnly(event, { skipAgents: "build, plan" })).toBe(true)
  })

  it("lets includeAgents override the built-in list and skipAgents", () => {
    const event = { agent: "planner", tools: { read: {}, edit: {} } }
    expect(decideReadOnly(event, { includeAgents: ["planner"] })).toBe(false)
    expect(
      decideReadOnly(event, { includeAgents: ["planner"], skipAgents: ["planner"] }),
    ).toBe(false)
  })

  it("ignores an empty agent id", () => {
    expect(decideReadOnly({ agent: "", tools: { edit: {} } })).toBe(false)
  })
})

describe("normalizeAgentList", () => {
  it("accepts a comma-separated string", () => {
    expect(normalizeAgentList("build, plan ,, explore ")).toEqual(["build", "plan", "explore"])
  })

  it("accepts an array and drops non-strings and blanks", () => {
    expect(normalizeAgentList(["build", 3, null, "  ", "plan"])).toEqual(["build", "plan"])
  })

  it("returns an empty list for anything else", () => {
    expect(normalizeAgentList(undefined)).toEqual([])
    expect(normalizeAgentList({})).toEqual([])
  })
})

describe("applyContextScope", () => {
  it("marks a read-only session and removes hashline_edit from its tools", () => {
    const scope = new SessionScope()
    const tools = { read: {}, [HASHLINE_EDIT_TOOL_NAME]: {} }
    const readOnly = applyContextScope(scope, {
      sessionID: "ses-1",
      agent: "explore",
      tools,
    })

    expect(readOnly).toBe(true)
    expect(scope.isReadOnly("ses-1")).toBe(true)
    expect(tools).not.toHaveProperty(HASHLINE_EDIT_TOOL_NAME)
  })

  it("keeps an editing session marked as editing and keeps hashline_edit", () => {
    const scope = new SessionScope()
    const tools = { read: {}, edit: {}, [HASHLINE_EDIT_TOOL_NAME]: {} }
    const readOnly = applyContextScope(scope, {
      sessionID: "ses-2",
      agent: "build",
      tools,
    })

    expect(readOnly).toBe(false)
    expect(scope.isReadOnly("ses-2")).toBe(false)
    expect(tools).toHaveProperty(HASHLINE_EDIT_TOOL_NAME)
  })

  it("clears the read-only mark when the same session switches to an editing agent", () => {
    const scope = new SessionScope()
    applyContextScope(scope, { sessionID: "ses-3", agent: "explore", tools: { read: {} } })
    expect(scope.isReadOnly("ses-3")).toBe(true)

    applyContextScope(scope, { sessionID: "ses-3", agent: "build", tools: { edit: {} } })
    expect(scope.isReadOnly("ses-3")).toBe(false)
  })

  it("does not mark a session when the event carries no session id", () => {
    const scope = new SessionScope()
    const tools = { read: {}, [HASHLINE_EDIT_TOOL_NAME]: {} }
    expect(applyContextScope(scope, { agent: "explore", tools })).toBe(true)
    expect(tools).not.toHaveProperty(HASHLINE_EDIT_TOOL_NAME)
    expect(scope.isReadOnly(undefined)).toBe(false)
  })

  it("fails open when the tool map is missing", () => {
    const scope = new SessionScope()
    expect(applyContextScope(scope, { sessionID: "ses-4", agent: "build" })).toBe(false)
    expect(scope.isReadOnly("ses-4")).toBe(false)
  })

  it("marks a read-only agent without a tool map and does not throw", () => {
    const scope = new SessionScope()
    expect(applyContextScope(scope, { sessionID: "ses-5", agent: "explore" })).toBe(true)
    expect(scope.isReadOnly("ses-5")).toBe(true)
  })

  it("handles a read-only tool map that already lacks hashline_edit", () => {
    const scope = new SessionScope()
    const tools = { read: {} }
    expect(applyContextScope(scope, { sessionID: "ses-6", agent: "explore", tools })).toBe(true)
    expect(tools).toEqual({ read: {} })
  })

  it("forgets every session after clear", () => {
    const scope = new SessionScope()
    scope.markReadOnly("ses-7")
    scope.clear()
    expect(scope.isReadOnly("ses-7")).toBe(false)
  })
})

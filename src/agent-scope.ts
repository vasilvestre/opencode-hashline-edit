/**
 * Session scoping: only sessions that can edit get LINE#ID anchors and the
 * hashline_edit tool. Read-only agents pay neither.
 */

import { HASHLINE_EDIT_TOOL_NAME } from "./constants.js"

export const READ_ONLY_AGENTS: readonly string[] = [
  "explore",
  "librarian",
  "reviewer",
  "preplanner",
  "planner",
  "architecture-consultant",
  "multimodal-looker",
]

export const EDIT_CAPABLE_TOOLS: readonly string[] = ["edit", "write", "patch"]

export interface ScopeOptions {
  skipAgents?: unknown
  includeAgents?: unknown
}

export interface ContextEvent {
  sessionID?: unknown
  agent?: unknown
  tools?: Record<string, unknown> | null
}

export class SessionScope {
  private readonly readOnly = new Set<string>()

  markReadOnly(sessionID: string): void {
    this.readOnly.add(sessionID)
  }

  markEditing(sessionID: string): void {
    this.readOnly.delete(sessionID)
  }

  isReadOnly(sessionID: unknown): boolean {
    return typeof sessionID === "string" && this.readOnly.has(sessionID)
  }

  clear(): void {
    this.readOnly.clear()
  }
}

export function normalizeAgentList(value: unknown): string[] {
  const raw = typeof value === "string" ? value.split(",") : Array.isArray(value) ? value : []
  return raw
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
}

export function decideReadOnly(event: ContextEvent, options: ScopeOptions = {}): boolean {
  const agent = typeof event.agent === "string" ? event.agent : ""
  if (agent && normalizeAgentList(options.includeAgents).includes(agent)) return false
  if (agent && normalizeAgentList(options.skipAgents).includes(agent)) return true
  if (agent && READ_ONLY_AGENTS.includes(agent)) return true
  const tools = event.tools
  if (tools && typeof tools === "object") {
    const names = Object.keys(tools)
    if (!names.some((name) => EDIT_CAPABLE_TOOLS.includes(name))) return true
  }
  return false
}

export function applyContextScope(
  scope: SessionScope,
  event: ContextEvent,
  options: ScopeOptions = {},
): boolean {
  const readOnly = decideReadOnly(event, options)
  if (typeof event.sessionID === "string") {
    if (readOnly) scope.markReadOnly(event.sessionID)
    else scope.markEditing(event.sessionID)
  }
  if (readOnly && event.tools && typeof event.tools === "object") {
    delete event.tools[HASHLINE_EDIT_TOOL_NAME]
  }
  return readOnly
}

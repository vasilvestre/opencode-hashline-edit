/**
 * Session scoping: only sessions that can edit get LINE#ID anchors and the
 * hashline_edit tool. Read-only agents pay neither.
 */
import { HASHLINE_EDIT_TOOL_NAME } from "./constants.js";
export const READ_ONLY_AGENTS = [
    "explore",
    "librarian",
    "reviewer",
    "preplanner",
    "planner",
    "architecture-consultant",
    "multimodal-looker",
];
export const EDIT_CAPABLE_TOOLS = ["edit", "write", "patch"];
export class SessionScope {
    readOnly = new Set();
    markReadOnly(sessionID) {
        this.readOnly.add(sessionID);
    }
    markEditing(sessionID) {
        this.readOnly.delete(sessionID);
    }
    isReadOnly(sessionID) {
        return typeof sessionID === "string" && this.readOnly.has(sessionID);
    }
    clear() {
        this.readOnly.clear();
    }
}
export function normalizeAgentList(value) {
    const raw = typeof value === "string" ? value.split(",") : Array.isArray(value) ? value : [];
    return raw
        .filter((item) => typeof item === "string")
        .map((item) => item.trim())
        .filter((item) => item.length > 0);
}
export function decideReadOnly(event, options = {}) {
    const agent = typeof event.agent === "string" ? event.agent : "";
    if (agent && normalizeAgentList(options.includeAgents).includes(agent))
        return false;
    if (agent && normalizeAgentList(options.skipAgents).includes(agent))
        return true;
    if (agent && READ_ONLY_AGENTS.includes(agent))
        return true;
    const tools = event.tools;
    if (tools && typeof tools === "object") {
        const names = Object.keys(tools);
        if (!names.some((name) => EDIT_CAPABLE_TOOLS.includes(name)))
            return true;
    }
    return false;
}
export function applyContextScope(scope, event, options = {}) {
    const readOnly = decideReadOnly(event, options);
    if (typeof event.sessionID === "string") {
        if (readOnly)
            scope.markReadOnly(event.sessionID);
        else
            scope.markEditing(event.sessionID);
    }
    if (readOnly && event.tools && typeof event.tools === "object") {
        delete event.tools[HASHLINE_EDIT_TOOL_NAME];
    }
    return readOnly;
}
//# sourceMappingURL=agent-scope.js.map
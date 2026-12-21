/**
 * Session scoping: only sessions that can edit get LINE#ID anchors and the
 * hashline_edit tool. Read-only agents pay neither.
 */
export declare const READ_ONLY_AGENTS: readonly string[];
export declare const EDIT_CAPABLE_TOOLS: readonly string[];
export interface ScopeOptions {
    skipAgents?: unknown;
    includeAgents?: unknown;
}
export interface ContextEvent {
    sessionID?: unknown;
    agent?: unknown;
    tools?: Record<string, unknown> | null;
}
export declare class SessionScope {
    private readonly readOnly;
    markReadOnly(sessionID: string): void;
    markEditing(sessionID: string): void;
    isReadOnly(sessionID: unknown): boolean;
    clear(): void;
}
export declare function normalizeAgentList(value: unknown): string[];
export declare function decideReadOnly(event: ContextEvent, options?: ScopeOptions): boolean;
export declare function applyContextScope(scope: SessionScope, event: ContextEvent, options?: ScopeOptions): boolean;
//# sourceMappingURL=agent-scope.d.ts.map
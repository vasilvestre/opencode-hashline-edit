/**
 * Hashline edit tool executor - uses Node.js fs for file operations
 */
import type { RawHashlineEdit } from "./types.js";
export interface ToolContext {
    sessionID: string;
    messageID: string;
    signal: AbortSignal;
    progress: (update: Record<string, any>) => Promise<void>;
    metadata?: (value: unknown) => void;
}
interface HashlineEditArgs {
    filePath: string;
    edits: RawHashlineEdit[];
    delete?: boolean;
    rename?: string;
    hashLength?: number;
}
interface PluginContextWithClient {
    client?: {
        api: {
            post: (path: string, data: unknown) => Promise<unknown>;
        };
    };
}
export interface ExecuteTelemetry {
    formatterRan?: boolean;
}
export declare function executeHashlineEditTool(args: HashlineEditArgs, toolContext: ToolContext, _pluginContext: unknown, pluginCtx?: PluginContextWithClient, telemetry?: ExecuteTelemetry): Promise<string>;
export {};
//# sourceMappingURL=hashline-edit-executor.d.ts.map
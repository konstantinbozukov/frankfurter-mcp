declare module "../scripts/preflight.mjs" {
  export type PreflightLevel = "pass" | "warn" | "fail";

  export interface PreflightResult {
    id: string;
    level: PreflightLevel;
    message: string;
  }

  export function runPreflight(options: {
    url: string;
    fetch?: typeof fetch;
    auth?: "none" | "oauth";
    sampleCall?: unknown;
  }): Promise<PreflightResult[]>;

  export function checkToolMetadata(tool: Record<string, unknown>): PreflightResult[];
  export function checkInputSchemaForCatchAll(
    schema: Record<string, unknown>,
    toolName: string,
  ): PreflightResult[];
  export function scanPromptInjection(text: string, contextId: string): PreflightResult[];
  export function checkErrorMessage(message: string): PreflightResult;
}
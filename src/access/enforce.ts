/**
 * HTTP access enforcement for the hosted MCP endpoint and the REST tool endpoints.
 *
 * Product rule (Philipp, 2026-11-28): the tool is FREE for everyone. No x402
 * payment, no NFT-holder check, no API key — every tools/call on /mcp and every
 * REST action is served. The only thing left is a generous per-caller sliding-window
 * rate limit (abuse protection, see gate.ts), which answers 429 when exceeded.
 */
import type { OperatorConfig } from "../config.js";
import { AccessGate } from "./gate.js";

export type HeaderMap = Record<string, string | string[] | undefined>;

export interface EnforceResult {
  allowed: boolean;
  /** HTTP status to answer with when not allowed (429 rate limit). */
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
}

function header(headers: HeaderMap, name: string): string | undefined {
  const v = headers[name] ?? headers[name.toLowerCase()];
  return Array.isArray(v) ? v[0] : v;
}

/** True when the JSON-RPC body (single or batch) contains a tools/call (rate-limited, never paid). */
export function isToolCall(body: unknown): boolean {
  const items = Array.isArray(body) ? body : [body];
  return items.some((item) => !!item && typeof item === "object" && (item as { method?: unknown }).method === "tools/call");
}

export interface EnforceInput {
  headers: HeaderMap;
  body: unknown;
  /** Absolute resource URL of the endpoint (kept for API compatibility). */
  resourceUrl: string;
}

export class AccessEnforcer {
  private readonly gate: AccessGate;

  constructor(op: OperatorConfig) {
    this.gate = new AccessGate(op);
  }

  async enforce(input: EnforceInput): Promise<EnforceResult> {
    // Discovery (initialize, tools/list, ping) is never counted.
    if (!isToolCall(input.body)) return { allowed: true };

    const identity = header(input.headers, "x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
    const decision = await this.gate.evaluate({ identity });
    return decision.allowed
      ? { allowed: true }
      : {
          allowed: false,
          status: 429,
          body: { error: "rate limit", retryAfterSec: decision.retryAfterSec },
          headers: { "retry-after": String(decision.retryAfterSec ?? 60) },
        };
  }
}

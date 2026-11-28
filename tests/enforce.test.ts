import { describe, expect, it } from "vitest";
import type { OperatorConfig } from "../src/config.js";
import { AccessEnforcer, isToolCall } from "../src/access/enforce.js";
import { TIER_LIMITS } from "../src/access/gate.js";

// 2026-11-28: the tool is free for everyone — no x402, no NFT-holder check.
// Only the per-caller rate limit remains.

function opConfig(): OperatorConfig {
  return {
    access: { gatingEnabled: true, holderNftChain: "ethereum", treasuryAddress: "0xbC5CbC5434D3846BC445723e82B51b3932795e6d" },
    x402: {
      facilitatorUrl: "https://facilitator.example",
      network: "base",
      asset: "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913",
      priceAtomic: "10000",
      assetName: "USD Coin",
      assetVersion: "2",
    },
  };
}

const call = (name: string) => ({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: {} } });
const toolsList = { jsonrpc: "2.0", id: 1, method: "tools/list" };

describe("isToolCall", () => {
  it("detects tools/call in single and batch bodies, not discovery", () => {
    expect(isToolCall(call("security"))).toBe(true);
    expect(isToolCall([toolsList, call("knowledge")])).toBe(true);
    expect(isToolCall(toolsList)).toBe(false);
  });
});

describe("AccessEnforcer (free for everyone)", () => {
  it("serves every tool without payment or wallet proof, even with ACCESS_GATING_ENABLED=true", async () => {
    const enforcer = new AccessEnforcer(opConfig());
    for (const name of ["security", "knowledge", "catalog", "routing", "portfolio"]) {
      const v = await enforcer.enforce({ headers: { "x-forwarded-for": `10.0.0.${name.length}` }, body: call(name), resourceUrl: "https://x/mcp" });
      expect(v).toEqual({ allowed: true });
    }
  });

  it("never answers 402", async () => {
    const enforcer = new AccessEnforcer(opConfig());
    const v = await enforcer.enforce({ headers: {}, body: call("security"), resourceUrl: "https://x/mcp" });
    expect(v.status).not.toBe(402);
    expect(v.allowed).toBe(true);
  });

  it("answers 429 only once the per-caller rate limit is exceeded", async () => {
    const enforcer = new AccessEnforcer(opConfig());
    const headers = { "x-forwarded-for": "203.0.113.7" };
    for (let i = 0; i < TIER_LIMITS.open.perMinute; i++) {
      expect((await enforcer.enforce({ headers, body: call("security"), resourceUrl: "https://x/mcp" })).allowed).toBe(true);
    }
    const blocked = await enforcer.enforce({ headers, body: call("security"), resourceUrl: "https://x/mcp" });
    expect(blocked.allowed).toBe(false);
    expect(blocked.status).toBe(429);
    // discovery is never counted
    expect((await enforcer.enforce({ headers, body: toolsList, resourceUrl: "https://x/mcp" })).allowed).toBe(true);
  });
});

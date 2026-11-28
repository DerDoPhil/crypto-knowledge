import type { OperatorConfig } from "../config.js";
import { SlidingWindowLimiter, type RateLimitRule } from "./ratelimit.js";

/**
 * Access (product decision 2026-11-28): the tool is free for everyone — no payment
 * tier, no NFT-holder tier. A single generous rate limit per caller remains as
 * abuse protection.
 */
export type Tier = "open";

export const TIER_LIMITS: Record<Tier, RateLimitRule> = {
  open: { perMinute: 120, perDay: 20_000 },
};

export interface AccessRequest {
  /** Stable identity for rate-limiting: client IP or hashed agent id. */
  identity: string;
}

export interface AccessDecision {
  allowed: boolean;
  tier: Tier;
  reason?: string;
  retryAfterSec?: number;
}

/** Enforces the per-caller rate limit. Everyone gets the same free tier. */
export class AccessGate {
  private readonly limiter = new SlidingWindowLimiter();

  // Operator config is kept in the signature so callers don't change.
  constructor(_op?: OperatorConfig) {}

  async evaluate(req: AccessRequest): Promise<AccessDecision> {
    const rl = this.limiter.check(req.identity, TIER_LIMITS.open);
    return rl.allowed
      ? { allowed: true, tier: "open" }
      : { allowed: false, tier: "open", reason: "rate limit", retryAfterSec: rl.retryAfterSec };
  }
}

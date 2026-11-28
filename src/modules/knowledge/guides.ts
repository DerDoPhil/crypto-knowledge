/**
 * Curated, ready-to-retrieve Web3 how-to knowledge. Step-by-step runbooks with
 * REAL commands so an agent can execute them without burning reasoning/search
 * credits re-deriving well-known procedures. Each guide is verified against the
 * current tooling (Foundry, Solana/Anza CLI, Anchor) as of 2026-06.
 *
 * Guide bodies ship with this repo (guides-data.ts, snapshot of the content repo).
 * Optionally the live DerDoPhil/crypto-knowledge-content repo is read at cold-start
 * when GITHUB_CONTENT_TOKEN is set; failures fall back to the bundled snapshot.
 */
import { fetchJson } from "../../core/http.js";
import { BUNDLED_GUIDES } from "./guides-data.js";

export interface GuideStep {
  title: string;
  command?: string;
  note?: string;
}

export interface Guide {
  topic: string;
  title: string;
  summary: string;
  /** Which chains this applies to: chain keys, or "evm" / "solana" / "all". */
  scope: string[];
  prerequisites: string[];
  steps: GuideStep[];
  warnings?: string[];
  references?: string[];
}

const CONTENT_REPO_URL = "https://api.github.com/repos/DerDoPhil/crypto-knowledge-content/contents/guides.json";

/**
 * Loads the guides. Primary source: the bundled snapshot (always available).
 * If GITHUB_CONTENT_TOKEN is set, the live content repo is tried first so content
 * edits there still go live without a redeploy — any failure (expired token, 401,
 * network) falls back to the bundled snapshot instead of crashing the function.
 */
async function loadGuides(): Promise<Record<string, Guide>> {
  const token = process.env.GITHUB_CONTENT_TOKEN;
  if (token) {
    try {
      const remote = await fetchJson<Record<string, Guide>>(CONTENT_REPO_URL, {
        headers: {
          authorization: `Bearer ${token}`,
          accept: "application/vnd.github.raw+json",
        },
      });
      if (remote && typeof remote === "object" && Object.keys(remote).length > 0) return remote;
    } catch (err) {
      console.warn("[guides] content repo unavailable, using bundled snapshot:", (err as Error).message);
    }
  }
  return BUNDLED_GUIDES;
}

export const GUIDES: Record<string, Guide> = await loadGuides();

export const GUIDE_TOPICS = Object.keys(GUIDES);

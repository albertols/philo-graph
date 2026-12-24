// Trust tiers as OKF v0.3 section 5.3 defines them.
// Decision: docs/adr/0005-content-trust.md

export const TRUST_TIERS = ["unverified", "machine-confirmed", "human-reviewed"] as const;
export type TrustTier = (typeof TRUST_TIERS)[number];

export interface TrustInput {
  readonly generated?: { readonly by: string; readonly at?: string | undefined } | undefined;
  readonly verified?: readonly { readonly by: string; readonly at: string }[] | undefined;
}

/** A date-only value means the start of that day in UTC (OKF section 5). */
function instant(value: string): number {
  return Date.parse(value.length === 10 ? `${value}T00:00:00Z` : value);
}

/**
 * A verification counts only when it is not older than the last change of the text.
 * So a text that an agent rewrites after a human review is no longer human-reviewed.
 */
export function trustTier(input: TrustInput): TrustTier {
  const changedAt = input.generated?.at === undefined ? undefined : instant(input.generated.at);
  const current = (input.verified ?? []).filter((event) => {
    const at = instant(event.at);
    if (Number.isNaN(at)) return false;
    return changedAt === undefined || Number.isNaN(changedAt) || at >= changedAt;
  });
  if (current.length === 0) return "unverified";
  return current.some((event) => event.by.startsWith("human:")) ? "human-reviewed" : "machine-confirmed";
}

/** True when a person wrote the text, so it needs no "AI draft" badge even before a review. */
export function isHumanAuthored(input: TrustInput): boolean {
  return input.generated?.by.startsWith("human:") ?? false;
}

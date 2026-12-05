export const T0: "T0";
export const T1: "T1";
export const T2: "T2";
export const T3: "T3";
export const UNKNOWN: "unknown";

export function publisherKey(url: string): string;
export function validCodeIdentity(value: unknown): boolean;
export function validCheckDate(value: unknown): boolean;
export function formatScopedCheckStamp(iso: string, locale?: string): string;
export function normalizedStatus(status: string | null | undefined): string;
export function qualifyClaim(claim: Record<string, unknown>): {
  qualified: boolean;
  reason: string;
  source_tier: string;
  normalized_status: string;
  publisher_checked_at: string | null;
};
export function decidePublication(args?: {
  claims?: Record<string, unknown>[];
  code?: string | null;
}): {
  publishable: boolean;
  rule_id: string;
  rule: string;
  strongest: string;
  tiers: Record<string, string[]>;
  qualified_tiers: Record<string, string[]>;
  code: string | null;
  evidence_mode: string;
  qualifications: Array<Record<string, unknown>>;
  qualified_sources: string[];
  status_conflict: boolean;
  rule_version: string;
};
export function selectQualifyingClaim(
  row: Record<string, unknown>,
): Record<string, unknown> | null;
export function rowIsPublishable(row: Record<string, unknown>): boolean;
export function workingRowsFromPayload(payload: {
  data?: Record<string, unknown>[];
}): Record<string, unknown>[];

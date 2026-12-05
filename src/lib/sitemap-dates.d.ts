export function trustworthyDate(
  stamp: string | null | undefined,
  today?: string,
): string | null;

export function resolveLastmod(
  declared: string | null | undefined,
  preserved: string | null | undefined,
  today?: string,
): string | null;

export function serializeSitemapDates(args: {
  routes: Array<string | { path: string; lastmod?: string | null }>;
  manifestRoutes?: Record<string, string>;
  declaredByPath?: Record<string, string | null | undefined>;
  origin: string;
  today?: string;
}): Record<string, string | null>;

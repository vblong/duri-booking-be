// Reserved per-studio role that carries the full support permission set.
// This slug is what identify the support role across the codebase, since
// studio_role.isSystem was removed in migration 20261012171500.
export const SUPPORT_ROLE_SLUG = "duri-support";
export const SUPPORT_ROLE_NAME = "Duri Support";

// Support access TTL in days. Can be overridden with env variables.
function readPositiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export const SUPPORT_ACCESS_DEFAULT_TTL_DAYS = readPositiveInt(
  process.env.SUPPORT_ACCESS_DEFAULT_TTL_DAYS,
  1,
);

export const SUPPORT_ACCESS_MAX_TTL_DAYS = readPositiveInt(
  process.env.SUPPORT_ACCESS_MAX_TTL_DAYS,
  7,
);

/**
 * Development-only helpers. Everything here is switched off in production
 * builds (`next build` sets NODE_ENV=production), so it can never be used to
 * log in on the real site.
 */
export const IS_DEV = process.env.NODE_ENV === "development";

/**
 * In `next dev` the app uses a throwaway in-memory database instead of
 * Supabase's Postgres, unless DEV_DB=remote is set in .env.local.
 */
export const USE_LOCAL_DB = IS_DEV && process.env.DEV_DB !== "remote";

/** Cookie that marks the browser as logged in as the dev test user. */
export const DEV_USER_COOKIE = "brabbel-dev-user";

/** The permanent test account: always present in the local dev database. */
export const TEST_USER = {
  id: "00000000-0000-4000-8000-000000007e57",
  username: "tester",
  displayName: "Tester",
} as const;

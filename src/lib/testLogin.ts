// TEST-LOGIN: remove this file (and every "TEST-LOGIN" marker) before release.

/**
 * Lets you play against yourself in an incognito window without a second
 * Discord account. Uses Supabase anonymous sign-ins, so the test user is a real
 * auth user and everything else works unchanged.
 *
 * Never enabled in production builds.
 */
export const TEST_LOGIN_ENABLED = process.env.NODE_ENV !== "production";

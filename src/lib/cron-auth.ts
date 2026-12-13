import crypto from "node:crypto";

/**
 * Verifies `Authorization: Bearer <CRON_SECRET>` using constant-time comparison.
 * Rejects all requests when `CRON_SECRET` is unset or empty.
 */
export function isAuthorizedCronRequest(
  authorizationHeader: string | null | undefined,
  expectedSecretValue: string | undefined = process.env.CRON_SECRET
): boolean {
  const expectedSecret = expectedSecretValue?.trim();
  if (!expectedSecret) {
    return false;
  }

  if (!authorizationHeader || !authorizationHeader.startsWith("Bearer ")) {
    return false;
  }

  const providedToken = authorizationHeader.slice("Bearer ".length).trim();
  const expectedBuf = Buffer.from(expectedSecret, "utf8");
  const providedBuf = Buffer.from(providedToken, "utf8");

  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

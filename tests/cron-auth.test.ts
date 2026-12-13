import assert from "node:assert/strict";
import test from "node:test";
import { isAuthorizedCronRequest } from "../src/lib/cron-auth";

test("rejects when CRON_SECRET is missing or empty", () => {
  assert.equal(isAuthorizedCronRequest("Bearer some-secret", undefined), false);
  assert.equal(isAuthorizedCronRequest("Bearer some-secret", ""), false);
  assert.equal(isAuthorizedCronRequest("Bearer some-secret", "   "), false);
});

test("rejects missing, non-Bearer, or wrong Authorization headers", () => {
  assert.equal(isAuthorizedCronRequest(null, "my-secret-token"), false);
  assert.equal(isAuthorizedCronRequest(undefined, "my-secret-token"), false);
  assert.equal(isAuthorizedCronRequest("Basic my-secret-token", "my-secret-token"), false);
  assert.equal(isAuthorizedCronRequest("Bearer wrong", "my-secret-token"), false);
  assert.equal(isAuthorizedCronRequest("Bearer my-secret-tokeX", "my-secret-token"), false);
});

test("accepts matching Bearer CRON_SECRET", () => {
  assert.equal(isAuthorizedCronRequest("Bearer my-secret-token", "my-secret-token"), true);
  assert.equal(isAuthorizedCronRequest("Bearer  my-secret-token ", " my-secret-token "), true);
});

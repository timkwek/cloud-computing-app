import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { allowLoginAttempt } from "../src/server/login-limit.ts";

test("login attempts are limited per account and reset after the window", (context) => {
  context.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const username = randomUUID();
  for (let attempt = 0; attempt < 10; attempt++) {
    assert.equal(allowLoginAttempt(username), true);
  }

  assert.equal(allowLoginAttempt(username), false);
  assert.equal(allowLoginAttempt(randomUUID()), true);
  context.mock.timers.tick(15 * 60 * 1000);
  assert.equal(allowLoginAttempt(username), true);
});

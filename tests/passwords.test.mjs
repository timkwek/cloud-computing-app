import assert from "node:assert/strict";
import test from "node:test";
import { hashPassword, verifyPassword } from "../src/server/passwords.ts";

test("a stored password hash accepts the correct password and rejects an incorrect one", async () => {
  const password = "Demo password with spaces";
  const hash = await hashPassword(password);

  assert.equal(await verifyPassword(password, hash), true);
  assert.equal(await verifyPassword("Incorrect password", hash), false);
  assert.equal(await verifyPassword(` ${password}`, hash), false);
});

test("hashes use fresh salts and invalid stored hashes are rejected", async () => {
  const first = await hashPassword("Another demo password");
  const second = await hashPassword("Another demo password");

  assert.notEqual(first, second);
  assert.equal(await verifyPassword("Another demo password", "invalid-hash"), false);
  assert.equal(await verifyPassword("", first), false);
  await assert.rejects(hashPassword(""), /cannot be empty/);
});

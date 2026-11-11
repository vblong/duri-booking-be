import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";
import jwt from "jsonwebtoken";
import { SECRET_KEY, signToken, verifyToken } from "../helper/token.js";

const original = { ...process.env };
afterEach(() => {
  for (const key of ["JWT_SECRET", "JWT_ALLOW_LEGACY_SECRET"]) {
    if (original[key] === undefined) delete process.env[key];
    else process.env[key] = original[key];
  }
});

const payload = { id: "user-1", role: "admin" };

describe("JWT secret from .env with the deprecated hard-coded fallback", () => {
  test("with JWT_SECRET set, new tokens are signed with it, not the hard-coded one", () => {
    process.env.JWT_SECRET = "env-secret";
    const token = signToken(payload, { expiresIn: 60 });
    assert.equal(jwt.verify(token, "env-secret").id, "user-1");
    assert.throws(() => jwt.verify(token, SECRET_KEY));
    assert.equal(verifyToken(token).id, "user-1");
  });

  test("tokens signed with the old hard-coded secret are still accepted", () => {
    process.env.JWT_SECRET = "env-secret";
    const legacy = jwt.sign(payload, SECRET_KEY, { expiresIn: 60 });
    assert.equal(verifyToken(legacy).id, "user-1");
  });

  test("tokens signed with any other secret are rejected", () => {
    process.env.JWT_SECRET = "env-secret";
    const forged = jwt.sign(payload, "something-else", { expiresIn: 60 });
    assert.throws(() => verifyToken(forged));
  });

  test("JWT_ALLOW_LEGACY_SECRET=false stops accepting the hard-coded secret", () => {
    process.env.JWT_SECRET = "env-secret";
    process.env.JWT_ALLOW_LEGACY_SECRET = "false";
    const legacy = jwt.sign(payload, SECRET_KEY, { expiresIn: 60 });
    assert.throws(() => verifyToken(legacy));
    assert.equal(verifyToken(signToken(payload, { expiresIn: 60 })).id, "user-1");
  });

  test("without JWT_SECRET everything keeps working on the hard-coded secret", () => {
    delete process.env.JWT_SECRET;
    const token = signToken(payload, { expiresIn: 60 });
    assert.equal(jwt.verify(token, SECRET_KEY).id, "user-1");
    assert.equal(verifyToken(token).id, "user-1");
    // the kill switch cannot lock everybody out when no real secret is configured
    process.env.JWT_ALLOW_LEGACY_SECRET = "false";
    assert.equal(verifyToken(token).id, "user-1");
  });

  test("an expired token is rejected and reports the expiry", () => {
    process.env.JWT_SECRET = "env-secret";
    const expired = jwt.sign({ ...payload, exp: Math.floor(Date.now() / 1000) - 10 }, "env-secret");
    assert.throws(() => verifyToken(expired), { name: "TokenExpiredError" });
  });

  test("garbage is rejected", () => {
    process.env.JWT_SECRET = "env-secret";
    assert.throws(() => verifyToken("not-a-token"));
  });
});

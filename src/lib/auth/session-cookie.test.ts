import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  isSupabaseAuthCookieName,
  SESION_TEMPORAL_COOKIE,
  toSessionCookieOptions,
} from "./session-cookie.ts";

describe("toSessionCookieOptions", () => {
  it("quita maxAge y expires a las cookies de sesión temporal", () => {
    const original = {
      path: "/",
      sameSite: "lax" as const,
      httpOnly: false,
      maxAge: 400 * 24 * 60 * 60,
      expires: new Date("2027-01-01T00:00:00Z"),
    };

    const result = toSessionCookieOptions(original);

    assert.equal("maxAge" in result, false);
    assert.equal("expires" in result, false);
    assert.equal(result.path, "/");
    assert.equal(result.sameSite, "lax");
    assert.equal(result.httpOnly, false);
    // No muta el objeto original.
    assert.equal(original.maxAge, 400 * 24 * 60 * 60);
  });

  it("conserva las cookies que se eliminan con maxAge 0", () => {
    const removal = { path: "/", maxAge: 0 };
    assert.deepEqual(toSessionCookieOptions(removal), removal);
  });
});

describe("isSupabaseAuthCookieName", () => {
  it("reconoce las cookies de sesión de Supabase y sus fragmentos", () => {
    assert.equal(isSupabaseAuthCookieName("sb-wblgdcmobiyovfuptjer-auth-token"), true);
    assert.equal(isSupabaseAuthCookieName("sb-wblgdcmobiyovfuptjer-auth-token.0"), true);
    assert.equal(isSupabaseAuthCookieName("sb-wblgdcmobiyovfuptjer-auth-token.1"), true);
  });

  it("ignora otras cookies", () => {
    assert.equal(isSupabaseAuthCookieName(SESION_TEMPORAL_COOKIE), false);
    assert.equal(isSupabaseAuthCookieName("sb-wblgdcmobiyovfuptjer-other"), false);
    assert.equal(isSupabaseAuthCookieName("otra-auth-token"), false);
  });
});

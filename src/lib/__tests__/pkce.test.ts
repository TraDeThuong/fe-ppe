import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  consumePkceVerifier,
  createCodeChallenge,
  generateCodeVerifier,
  preparePkce,
} from "../pkce";

describe("PKCE (#81 SF-1)", () => {
  const g = globalThis as unknown as { sessionStorage?: unknown };
  const original = g.sessionStorage;

  beforeEach(() => {
    const store = new Map<string, string>();
    g.sessionStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
  });

  afterEach(() => {
    g.sessionStorage = original;
  });

  it("verifier 43 ký tự hợp lệ theo RFC 7636", () => {
    const verifier = generateCodeVerifier();
    assert.match(verifier, /^[A-Za-z0-9\-._~]{43}$/);
    assert.notEqual(verifier, generateCodeVerifier());
  });

  it("challenge = BASE64URL(SHA256(verifier)), không padding", async () => {
    const verifier = generateCodeVerifier();
    const expected = createHash("sha256").update(verifier).digest("base64url");
    const challenge = await createCodeChallenge(verifier);
    assert.equal(challenge, expected);
    assert.doesNotMatch(challenge, /[=+/]/);
  });

  it("preparePkce lưu verifier, consume trả đúng 1 lần", async () => {
    const pkce = await preparePkce();
    assert.ok(pkce);
    assert.equal(pkce.codeChallengeMethod, "S256");
    const verifier = consumePkceVerifier();
    assert.ok(verifier);
    assert.equal(await createCodeChallenge(verifier), pkce.codeChallenge);
    assert.equal(consumePkceVerifier(), null);
  });
});

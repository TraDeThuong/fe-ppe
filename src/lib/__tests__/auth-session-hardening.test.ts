import "@/hooks/auth/__tests__/setup";
import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { AxiosError, type InternalAxiosRequestConfig } from "axios";
import {
  apiClient,
  ApiError,
  AUTH_SESSION_EXPIRED_EVENT,
  ensureFreshAccessToken,
  refreshClient,
} from "@/lib/axios";
import { eventBus } from "@/lib/event-bus";
import { getAccessTokenScope, getAccessTokenSiteIds, tokenStore } from "@/lib/token";

const originalApiAdapter = apiClient.defaults.adapter;
const originalRefreshAdapter = refreshClient.defaults.adapter;

afterEach(() => {
  apiClient.defaults.adapter = originalApiAdapter;
  refreshClient.defaults.adapter = originalRefreshAdapter;
  tokenStore.clear();
});

function httpError(config: InternalAxiosRequestConfig, status: number, data: unknown) {
  return new AxiosError("error", "ERR_BAD_REQUEST", config, undefined, {
    status,
    statusText: String(status),
    headers: {},
    config,
    data,
  });
}

function jwt(claims: Record<string, unknown>): string {
  const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${part({ alg: "RS256" })}.${part(claims)}.sig`;
}

async function captureError(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof ApiError);
    return error;
  }
  throw new Error("expected rejection");
}

describe("refresh token rotation across tabs", () => {
  it("never sends the in-memory refresh token: another tab may already have rotated it", async () => {
    tokenStore.setTokens("access", "stale-refresh-token");
    let body: unknown;
    refreshClient.defaults.adapter = async (config) => {
      body = config.data;
      return {
        status: 200,
        statusText: "OK",
        headers: {},
        config,
        data: { success: true, data: { accessToken: "a2", refreshToken: "r2" } },
      };
    };
    assert.equal(await ensureFreshAccessToken(), true);
    assert.equal(String(body).includes("stale-refresh-token"), false);
  });

  for (const [status, expired] of [[429, false], [503, false], [404, false], [401, true], [422, true]] as const) {
    it(`refresh HTTP ${status} ${expired ? "ends" : "keeps"} the session`, async () => {
      let events = 0;
      const off = eventBus.on(AUTH_SESSION_EXPIRED_EVENT, () => { events += 1; });
      refreshClient.defaults.adapter = async (config) => {
        throw httpError(config, status, { success: false, code: "X", message: "x" });
      };
      apiClient.defaults.adapter = async (config) => {
        throw httpError(config, 401, { success: false, code: "TOKEN_EXPIRED", message: "x" });
      };
      try {
        const error = await captureError(apiClient.get("/auth/me"));
        assert.equal(error.status, 401);
        assert.equal(error.sessionUncertain, !expired);
        assert.equal(events, expired ? 1 : 0);
      } finally {
        off();
      }
    });
  }
});

describe("blob downloads", () => {
  it("reads the JSON error out of the Blob so an expired token is refreshed and retried", async () => {
    let refreshed = 0;
    refreshClient.defaults.adapter = async (config) => {
      refreshed += 1;
      return {
        status: 200, statusText: "OK", headers: {}, config,
        data: { success: true, data: { accessToken: "a2", refreshToken: "r2" } },
      };
    };
    let calls = 0;
    apiClient.defaults.adapter = async (config) => {
      calls += 1;
      if (calls === 1) {
        throw httpError(config, 401, new Blob([JSON.stringify({ success: false, code: "TOKEN_EXPIRED", message: "x" })]));
      }
      return { status: 200, statusText: "OK", headers: {}, config, data: new Blob(["pdf"]) };
    };
    const res = (await apiClient.get("/reports/1/content", { responseType: "blob" })) as unknown as Blob;
    assert.equal(refreshed, 1);
    assert.equal(await res.text(), "pdf");
  });

  it("surfaces the backend message of a failed download", async () => {
    apiClient.defaults.adapter = async (config) => {
      throw httpError(config, 403, new Blob([JSON.stringify({ success: false, code: "FORBIDDEN", message: "Ngoài phạm vi" })]));
    };
    const error = await captureError(apiClient.get("/reports/1/content", { responseType: "blob" }));
    assert.equal(error.code, "FORBIDDEN");
    assert.equal(error.message, "Ngoài phạm vi");
  });
});

describe("token scope", () => {
  it("exposes the JWT claims that satellite services authorize against", () => {
    tokenStore.setTokens(jwt({ id: "u1", role: "SAFETY_OFFICER", siteIds: ["s1"], permissions: ["PPE_SITE_READ"] }), "r");
    assert.deepEqual(getAccessTokenScope(), {
      id: "u1", role: "SAFETY_OFFICER", siteIds: ["s1"], permissions: ["PPE_SITE_READ"], mustChangePassword: false,
    });
    assert.deepEqual(getAccessTokenSiteIds(), ["s1"]);
    tokenStore.clear();
    assert.equal(getAccessTokenScope(), null);
  });
});

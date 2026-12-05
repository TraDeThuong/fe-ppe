import "@/hooks/auth/__tests__/setup";
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { apiClient, extractBearerToken, LAST_REFRESH_AT_KEY, refreshClient } from "@/lib/axios";
import { tokenStore } from "@/lib/token";

const originalApiAdapter = apiClient.defaults.adapter;
const originalRefreshAdapter = refreshClient.defaults.adapter;
const globals = globalThis as Record<string, unknown>;
const originalWindow = globals.window;

let storage: Map<string, string>;

beforeEach(() => {
  storage = new Map();
  globals.window = {
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => void storage.set(key, value),
      removeItem: (key: string) => void storage.delete(key),
    },
  };
});

afterEach(() => {
  apiClient.defaults.adapter = originalApiAdapter;
  refreshClient.defaults.adapter = originalRefreshAdapter;
  tokenStore.clear();
  globals.window = originalWindow;
});

function create401(config: InternalAxiosRequestConfig) {
  return new AxiosError("Unauthorized", "ERR_BAD_REQUEST", config, undefined, {
    status: 401,
    statusText: "Unauthorized",
    headers: {},
    config,
    data: { success: false, code: "TOKEN_EXPIRED", message: "Token expired" },
  });
}

function ok(config: InternalAxiosRequestConfig, data: unknown) {
  return { status: 200, statusText: "OK", headers: {}, config, data: { success: true, data } };
}

describe("Refresh nhiều tab (#80)", () => {
  it("không gọi POST /auth/refresh khi tab khác vừa refresh, retry chỉ dựa vào cookie", async () => {
    tokenStore.setTokens("Access_Old", "Refresh_Old");
    storage.set(LAST_REFRESH_AT_KEY, String(Date.now() - 1_000));

    let refreshCalls = 0;
    refreshClient.defaults.adapter = async (config) => {
      refreshCalls += 1;
      return ok(config, { accessToken: "A2", refreshToken: "R2" });
    };
    const sentTokens: string[] = [];
    apiClient.defaults.adapter = async (config) => {
      const token = extractBearerToken(config.headers);
      sentTokens.push(token);
      if (token === "Access_Old") throw create401(config);
      return ok(config, { id: "u1" });
    };

    const result = await apiClient.get("/auth/me");
    assert.deepEqual(result, { id: "u1" });
    assert.equal(refreshCalls, 0);
    assert.deepEqual(sentTokens, ["Access_Old", ""]);
    assert.equal(tokenStore.getAccessToken(), null);
  });

  it("vẫn refresh khi lần refresh gần nhất đã cũ và ghi lại mốc thời gian", async () => {
    tokenStore.setTokens("Access_Old", "Refresh_Old");
    const staleAt = Date.now() - 60_000;
    storage.set(LAST_REFRESH_AT_KEY, String(staleAt));

    let refreshCalls = 0;
    refreshClient.defaults.adapter = async (config) => {
      refreshCalls += 1;
      return ok(config, { accessToken: "Access_New", refreshToken: "Refresh_New" });
    };
    apiClient.defaults.adapter = async (config) => {
      if (extractBearerToken(config.headers) !== "Access_New") throw create401(config);
      return ok(config, { id: "u1" });
    };

    await apiClient.get("/auth/me");
    assert.equal(refreshCalls, 1);
    assert.equal(tokenStore.getAccessToken(), "Access_New");
    assert.ok(Number(storage.get(LAST_REFRESH_AT_KEY)) > staleAt);
  });
});

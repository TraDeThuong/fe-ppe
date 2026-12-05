import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { buildContentSecurityPolicy } from "@/config/security";
import { tokenStore } from "@/lib/token";
import {
  aiSandboxService,
  aiTestService,
  AiServiceHttpError,
  isAiEndpointNotFoundError,
} from "../ai-test.service";

const originalFetch = globalThis.fetch;
const originalPublicAiUrl = process.env.NEXT_PUBLIC_AI_ENGINE_URL;
const originalPublicSandboxUrl = process.env.NEXT_PUBLIC_AI_SANDBOX_URL;

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalPublicAiUrl === undefined) {
    delete process.env.NEXT_PUBLIC_AI_ENGINE_URL;
  } else {
    process.env.NEXT_PUBLIC_AI_ENGINE_URL = originalPublicAiUrl;
  }
  if (originalPublicSandboxUrl === undefined) {
    delete process.env.NEXT_PUBLIC_AI_SANDBOX_URL;
  } else {
    process.env.NEXT_PUBLIC_AI_SANDBOX_URL = originalPublicSandboxUrl;
  }
  tokenStore.clear();
});

describe("aiTestService (Production 24/7 & Auth integration)", () => {
  it("attaches Bearer token, sends credentials, and reads X-Live-Max-Sessions header", async () => {
    tokenStore.setTokens("test-access-token", "test-refresh-token");

    let capturedAuth: string | null = null;
    let capturedCreds: RequestCredentials | undefined;

    globalThis.fetch = (async (_input, init) => {
      capturedCreds = init?.credentials;
      const headers = new Headers(init?.headers);
      capturedAuth = headers.get("Authorization");
      return new Response(
        JSON.stringify([{ camera_id: "CAM-01", status: "running", managed: true }]),
        {
          status: 200,
          headers: {
            "content-type": "application/json",
            "X-Live-Max-Sessions": "24",
          },
        },
      );
    }) as typeof fetch;

    const result = await aiTestService.listLiveSessionsWithMeta();
    assert.equal(capturedAuth, "Bearer test-access-token");
    assert.equal(capturedCreds, "include");
    assert.equal(result.maxSessions, 24);
    assert.equal(result.sessions.length, 1);
    assert.equal(result.sessions[0].managed, true);
  });

  it("classifies 404 responses via AiServiceHttpError for production vs sandbox detection", async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ detail: "Not Found" }), {
        status: 404,
        headers: { "content-type": "application/json" },
      })) as typeof fetch;

    await assert.rejects(
      () => aiTestService.listJobs(),
      (err: unknown) =>
        err instanceof AiServiceHttpError &&
        err.status === 404 &&
        isAiEndpointNotFoundError(err),
    );
  });

  it("fetches runtime config and triggers 24/7 live sync", async () => {
    const calls: string[] = [];
    globalThis.fetch = (async (input, init) => {
      const url = String(input);
      calls.push(`${init?.method ?? "GET"} ${url}`);
      if (url.endsWith("/api/live/config")) {
        return new Response(
          JSON.stringify({
            max_sessions: 16,
            active_sessions: 3,
            dispatch_enabled: true,
            auto_sync_enabled: true,
            sync_interval_s: 15,
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          status: "synced",
          last_synced_count: 3,
          max_sessions: 16,
          skipped_over_limit: [],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }) as typeof fetch;

    const cfg = await aiTestService.getLiveRuntimeConfig();
    assert.equal(cfg.max_sessions, 16);
    assert.equal(cfg.auto_sync_enabled, true);

    const syncRes = await aiTestService.triggerLiveSync();
    assert.equal(syncRes.status, "synced");
    assert.equal(syncRes.last_synced_count, 3);
    assert.deepEqual(calls, ["GET /api/live/config", "POST /api/live/sync"]);
  });

  it("treats { supported: false } from /api/live/config proxy as 404 endpoint-not-found without browser network 404", async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ supported: false }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })) as typeof fetch;

    await assert.rejects(
      () => aiTestService.getLiveRuntimeConfig(),
      (err: unknown) =>
        err instanceof AiServiceHttpError &&
        err.status === 404 &&
        isAiEndpointNotFoundError(err),
    );
  });

  it("uploads directly to NEXT_PUBLIC_AI_ENGINE_URL/api/upload when configured and falls back to Next proxy when unset", async () => {
    tokenStore.setTokens("direct-upload-token", "refresh-token");
    const sampleFile = new File([new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112])], "demo.mp4", {
      type: "video/mp4",
    });

    const recorded: Array<{ url: string; auth: string | null }> = [];
    globalThis.fetch = (async (input, init) => {
      const headers = new Headers(init?.headers);
      recorded.push({ url: String(input), auth: headers.get("Authorization") });
      return new Response(
        JSON.stringify({ job_id: "abc123def456", filename: "abc123def456.mp4", size_mb: 10.5 }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }) as typeof fetch;

    process.env.NEXT_PUBLIC_AI_ENGINE_URL = "https://smart-ppe-api.eastasia.cloudapp.azure.com/";
    const directRes = await aiTestService.uploadVideo(sampleFile);
    const sandboxDirectRes = await aiSandboxService.uploadVideo(sampleFile);
    assert.equal(directRes.filename, "abc123def456.mp4");
    assert.equal(sandboxDirectRes.job_id, "abc123def456");

    delete process.env.NEXT_PUBLIC_AI_ENGINE_URL;
    await aiTestService.uploadVideo(sampleFile);
    await aiSandboxService.uploadVideo(sampleFile);

    assert.deepEqual(recorded, [
      {
        url: "https://smart-ppe-api.eastasia.cloudapp.azure.com/api/upload",
        auth: "Bearer direct-upload-token",
      },
      {
        url: "https://smart-ppe-api.eastasia.cloudapp.azure.com/api/upload",
        auth: "Bearer direct-upload-token",
      },
      { url: "/api/ai-test/upload", auth: "Bearer direct-upload-token" },
      { url: "/api/ai-test/studio/upload", auth: "Bearer direct-upload-token" },
    ]);

    const csp = buildContentSecurityPolicy({
      NODE_ENV: "production",
      NEXT_PUBLIC_AI_ENGINE_URL: "https://smart-ppe-api.eastasia.cloudapp.azure.com",
    });
    assert.ok(csp.includes("https://smart-ppe-api.eastasia.cloudapp.azure.com"));
  });

  it("Sandbox upload ưu tiên NEXT_PUBLIC_AI_SANDBOX_URL, AI Live vẫn dùng NEXT_PUBLIC_AI_ENGINE_URL (#85)", async () => {
    tokenStore.setTokens("direct-upload-token", "refresh-token");
    const sampleFile = new File([new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112])], "demo.mp4", {
      type: "video/mp4",
    });
    const urls: string[] = [];
    globalThis.fetch = (async (input) => {
      urls.push(String(input));
      return new Response(JSON.stringify({ job_id: "j1", filename: "j1.mp4" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }) as typeof fetch;

    process.env.NEXT_PUBLIC_AI_ENGINE_URL = "https://ai.example.com";
    process.env.NEXT_PUBLIC_AI_SANDBOX_URL = " https://sandbox.example.com/ ";
    await aiSandboxService.uploadVideo(sampleFile);
    await aiTestService.uploadVideo(sampleFile);
    assert.deepEqual(urls, [
      "https://sandbox.example.com/api/upload",
      "https://ai.example.com/api/upload",
    ]);

    const csp = buildContentSecurityPolicy({
      NODE_ENV: "production",
      NEXT_PUBLIC_AI_SANDBOX_URL: "https://sandbox.example.com",
    });
    assert.ok(csp.includes("https://sandbox.example.com"));
  });
});

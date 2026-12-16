import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { NextRequest } from "next/server";
import { GET as getLiveSessions } from "../../../app/api/live/sessions/route";
import { GET as getLiveVideos } from "../../../app/api/live/videos/route";
import { GET as getLiveConfig, PATCH as patchLiveConfig } from "../../../app/api/live/config/route";
import { GET as getLiveDynamic, POST as postLiveDynamic, PATCH as patchLiveDynamic } from "../../../app/api/live/[...path]/route";
import { GET as getAiModels } from "../../../app/api/ai-test/models/route";
import { POST as postAiUpload } from "../../../app/api/ai-test/upload/route";
import { GET as getAiEvidence } from "../../../app/api/ai-test/live/evidence/[filename]/route";
import { __resetApiAuthCache } from "../server-api-auth";

const originalFetch = globalThis.fetch;
const originalAiBase = process.env.AI_ENGINE_URL;
const originalApiBase = process.env.NEXT_PUBLIC_API_BASE_URL;

type MeStub = { status?: number; role?: string; permissions?: string[]; isActive?: boolean };
let meStub: MeStub = { role: "SAFETY_OFFICER", permissions: ["PPE_CAMERA_READ", "PPE_MODEL_READ"] };
let upstreamFetch: typeof fetch = originalFetch;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

const routedFetch: typeof fetch = async (url, init) => {
  if (String(url).endsWith("/auth/me")) {
    if (meStub.status && meStub.status !== 200) {
      return json({ success: false, code: "UNAUTHORIZED" }, meStub.status);
    }
    return json({
      success: true,
      data: {
        id: "u1",
        role: meStub.role ?? "SAFETY_OFFICER",
        permissions: meStub.permissions ?? [],
        isActive: meStub.isActive ?? true,
      },
    });
  }
  return upstreamFetch(url, init);
};

beforeEach(() => {
  process.env.AI_ENGINE_URL = "http://ai.internal:8000/";
  process.env.NEXT_PUBLIC_API_BASE_URL = "http://gateway.internal/api/v1/";
  meStub = { role: "SAFETY_OFFICER", permissions: ["PPE_CAMERA_READ", "PPE_MODEL_READ"] };
  __resetApiAuthCache();
  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    get: () => routedFetch,
    set: (fn: typeof fetch) => {
      upstreamFetch = fn;
    },
  });
});

afterEach(() => {
  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    writable: true,
    value: originalFetch,
  });
  upstreamFetch = originalFetch;
  if (originalAiBase === undefined) delete process.env.AI_ENGINE_URL;
  else process.env.AI_ENGINE_URL = originalAiBase;
  if (originalApiBase === undefined) delete process.env.NEXT_PUBLIC_API_BASE_URL;
  else process.env.NEXT_PUBLIC_API_BASE_URL = originalApiBase;
});

describe("AI Engine GET & mutating proxy routes", () => {
  it("forwards auth headers and X-Live-Max-Sessions for /api/live/sessions", async () => {
    let capturedUrl = "";
    let capturedAuth: string | null = null;
    let capturedCookie: string | null = null;

    globalThis.fetch = (async (url, init) => {
      capturedUrl = String(url);
      const headers = new Headers(init?.headers);
      capturedAuth = headers.get("authorization");
      capturedCookie = headers.get("cookie");
      return new Response(JSON.stringify([{ camera_id: "CAM-01", status: "running" }]), {
        status: 200,
        headers: {
          "content-type": "application/json",
          "X-Live-Max-Sessions": "16",
        },
      });
    }) as typeof fetch;

    const req = new NextRequest("http://localhost:3000/api/live/sessions", {
      headers: {
        authorization: "Bearer jwt-token",
        cookie: "accessToken=jwt-token; refreshToken=secret-refresh",
      },
    });
    const res = await getLiveSessions(req);

    assert.equal(capturedUrl, "http://ai.internal:8000/api/live/sessions");
    assert.equal(capturedAuth, "Bearer jwt-token");
    assert.equal(capturedCookie, "accessToken=jwt-token");
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("x-live-max-sessions"), "16");
    assert.deepEqual(await res.json(), [{ camera_id: "CAM-01", status: "running" }]);
  });

  it("rejects unauthenticated and fake-token requests with 401 across AI and Live routes", async () => {
    let aiCalls = 0;
    globalThis.fetch = (async () => {
      aiCalls++;
      return json([]);
    }) as typeof fetch;

    const routes: Array<() => Promise<Response>> = [
      () => getLiveSessions(new NextRequest("http://localhost:3000/api/live/sessions")),
      () => getLiveVideos(new NextRequest("http://localhost:3000/api/live/videos")),
      () => getAiModels(new NextRequest("http://localhost:3000/api/ai-test/models")),
      () => getLiveConfig(new NextRequest("http://localhost:3000/api/live/config")),
      () =>
        patchLiveConfig(
          new NextRequest("http://localhost:3000/api/live/config", {
            method: "PATCH",
            body: JSON.stringify({ max_sessions: 4 }),
          }),
        ),
      () =>
        postAiUpload(
          new NextRequest("http://localhost:3000/api/ai-test/upload", {
            method: "POST",
            body: "data",
          }),
        ),
      () =>
        getAiEvidence(
          new NextRequest("http://localhost:3000/api/ai-test/live/evidence/snap.jpg"),
          { params: Promise.resolve({ filename: "snap.jpg" }) },
        ),
      () =>
        postLiveDynamic(
          new NextRequest("http://localhost:3000/api/live/start", { method: "POST" }),
          { params: Promise.resolve({ path: ["start"] }) },
        ),
    ];

    for (const call of routes) {
      const res = await call();
      assert.equal(res.status, 401);
    }

    meStub = { status: 401 };
    const fakeHeaders = { authorization: "Bearer fake" };
    assert.equal(
      (await getAiModels(new NextRequest("http://localhost:3000/api/ai-test/models", { headers: fakeHeaders }))).status,
      401,
    );
    assert.equal(
      (
        await patchLiveConfig(
          new NextRequest("http://localhost:3000/api/live/config", {
            method: "PATCH",
            headers: fakeHeaders,
            body: "{}",
          }),
        )
      ).status,
      401,
    );
    assert.equal(aiCalls, 0);
  });

  it("returns 403 when user lacks RBAC permissions for AI/Live routes", async () => {
    let aiCalls = 0;
    globalThis.fetch = (async () => {
      aiCalls++;
      return json({});
    }) as typeof fetch;

    meStub = { role: "WORKER", permissions: ["PPE_INCIDENT_READ"] };
    const headers = { cookie: "accessToken=worker-jwt" };

    assert.equal(
      (await getAiModels(new NextRequest("http://localhost:3000/api/ai-test/models", { headers }))).status,
      403,
    );
    assert.equal(
      (await getLiveSessions(new NextRequest("http://localhost:3000/api/live/sessions", { headers }))).status,
      403,
    );
    assert.equal(
      (await getLiveConfig(new NextRequest("http://localhost:3000/api/live/config", { headers }))).status,
      403,
    );
    assert.equal(
      (
        await getAiEvidence(
          new NextRequest("http://localhost:3000/api/ai-test/live/evidence/snap.jpg", { headers }),
          { params: Promise.resolve({ filename: "snap.jpg" }) },
        )
      ).status,
      403,
    );

    // User chỉ có quyền đọc camera không được PATCH /api/live/config hoặc POST /api/ai-test/upload
    __resetApiAuthCache();
    meStub = { role: "SAFETY_OFFICER", permissions: ["PPE_CAMERA_READ"] };
    assert.equal(
      (
        await patchLiveConfig(
          new NextRequest("http://localhost:3000/api/live/config", {
            method: "PATCH",
            headers,
            body: JSON.stringify({ max_sessions: 2 }),
          }),
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await postAiUpload(
          new NextRequest("http://localhost:3000/api/ai-test/upload", {
            method: "POST",
            headers,
            body: "payload",
          }),
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await postLiveDynamic(
          new NextRequest("http://localhost:3000/api/live/start", {
            method: "POST",
            headers,
            body: "{}",
          }),
          { params: Promise.resolve({ path: ["start"] }) },
        )
      ).status,
      403,
    );
    assert.equal(aiCalls, 0);
  });

  it("blocks cross-origin and cross-site CSRF requests on mutating AI/Live routes with 403", async () => {
    meStub = { role: "ADMIN", permissions: [] };
    let aiCalls = 0;
    globalThis.fetch = (async () => {
      aiCalls++;
      return json({ ok: true });
    }) as typeof fetch;

    const crossOriginPatch = new NextRequest("https://ppe.example/api/live/config", {
      method: "PATCH",
      headers: {
        cookie: "accessToken=admin-jwt",
        origin: "https://evil.example",
      },
      body: JSON.stringify({ max_sessions: 8 }),
    });
    assert.equal((await patchLiveConfig(crossOriginPatch)).status, 403);

    const crossSitePatch = new NextRequest("https://ppe.example/api/live/config", {
      method: "PATCH",
      headers: {
        cookie: "accessToken=admin-jwt",
        "sec-fetch-site": "cross-site",
      },
      body: JSON.stringify({ max_sessions: 8 }),
    });
    assert.equal((await patchLiveConfig(crossSitePatch)).status, 403);

    const crossSiteLivePatch = new NextRequest("https://ppe.example/api/live/cam-1/config", {
      method: "PATCH",
      headers: {
        cookie: "accessToken=admin-jwt",
        "sec-fetch-site": "cross-site",
      },
      body: "{}",
    });
    assert.equal(
      (await patchLiveDynamic(crossSiteLivePatch, { params: Promise.resolve({ path: ["cam-1", "config"] }) })).status,
      403,
    );
    assert.equal(aiCalls, 0);

    // Same-origin PATCH succeeds for authorized admin
    const sameOriginPatch = new NextRequest("https://ppe.example/api/live/config", {
      method: "PATCH",
      headers: {
        cookie: "accessToken=admin-jwt",
        origin: "https://ppe.example",
        "sec-fetch-site": "same-origin",
      },
      body: JSON.stringify({ max_sessions: 8 }),
    });
    assert.equal((await patchLiveConfig(sameOriginPatch)).status, 200);
    assert.equal(aiCalls, 1);
  });

  it("maps /api/live/config 404/405 to { supported: false } and proxies live evidence/stats", async () => {
    globalThis.fetch = (async (url) => {
      const target = String(url);
      if (target.endsWith("/api/live/config")) return json({ detail: "Not Found" }, 404);
      if (target.endsWith("/api/live/evidence/snap.jpg")) {
        return new Response("img-bytes", {
          status: 200,
          headers: { "content-type": "image/jpeg" },
        });
      }
      return json({ fps: 24 });
    }) as typeof fetch;

    const auth = { cookie: "accessToken=valid" };
    const cfgRes = await getLiveConfig(new NextRequest("http://localhost:3000/api/live/config", { headers: auth }));
    assert.equal(cfgRes.status, 200);
    assert.deepEqual(await cfgRes.json(), { supported: false });

    const evRes = await getAiEvidence(
      new NextRequest("http://localhost:3000/api/ai-test/live/evidence/snap.jpg", { headers: auth }),
      { params: Promise.resolve({ filename: "snap.jpg" }) },
    );
    assert.equal(evRes.status, 200);
    assert.equal(await evRes.text(), "img-bytes");

    const statsRes = await getLiveDynamic(
      new NextRequest("http://localhost:3000/api/live/cam-1/stats", { headers: auth }),
      { params: Promise.resolve({ path: ["cam-1", "stats"] }) },
    );
    assert.equal(statsRes.status, 200);
    assert.deepEqual(await statsRes.json(), { fps: 24 });
  });

  it("passes through upstream 401 status without masking as 500", async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ detail: "Unauthorized" }), {
        status: 401,
        headers: { "content-type": "application/json" },
      })) as typeof fetch;

    const res = await getLiveSessions(
      new NextRequest("http://localhost:3000/api/live/sessions", {
        headers: { authorization: "Bearer valid-gateway-token" },
      }),
    );
    assert.equal(res.status, 401);
    assert.deepEqual(await res.json(), { detail: "Unauthorized" });
  });

  it("returns 503 JSON with detail instead of 500 when AI Engine refuses connection", async () => {
    globalThis.fetch = (async () => {
      throw Object.assign(new Error("fetch failed"), {
        cause: { code: "ECONNREFUSED", message: "connect ECONNREFUSED 127.0.0.1:8000" },
      });
    }) as typeof fetch;

    const headers = { authorization: "Bearer valid-gateway-token" };
    for (const [handler, url] of [
      [getLiveSessions, "http://localhost:3000/api/live/sessions"],
      [getLiveVideos, "http://localhost:3000/api/live/videos"],
      [getAiModels, "http://localhost:3000/api/ai-test/models"],
    ] as const) {
      const res = await handler(new NextRequest(url, { headers }));
      assert.equal(res.status, 503);
      const body = (await res.json()) as { detail?: string };
      assert.match(body.detail ?? "", /ECONNREFUSED/);
    }
  });

  it("maps upstream timeout to 503 JSON", async () => {
    globalThis.fetch = (async () => {
      throw new DOMException("Aborted", "AbortError");
    }) as typeof fetch;

    const res = await getLiveSessions(
      new NextRequest("http://localhost:3000/api/live/sessions", {
        headers: { authorization: "Bearer valid-gateway-token" },
      }),
    );
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), { detail: "AI Engine request timed out" });
  });

  it("propagates stream cancellation and req.signal abort to upstream MJPEG fetch", async () => {
    let capturedSignal: AbortSignal | undefined;
    let upstreamCancelled = false;

    globalThis.fetch = (async (_url, init) => {
      capturedSignal = init?.signal ?? undefined;
      const body = new ReadableStream<Uint8Array>({
        cancel() {
          upstreamCancelled = true;
        },
      });
      return new Response(body, {
        status: 200,
        headers: { "content-type": "multipart/x-mixed-replace; boundary=frame" },
      });
    }) as typeof fetch;

    const reqController = new AbortController();
    const res = await getLiveDynamic(
      new NextRequest("http://localhost:3000/api/live/cam-1/stream", {
        headers: { cookie: "accessToken=valid" },
        signal: reqController.signal,
      }),
      { params: Promise.resolve({ path: ["cam-1", "stream"] }) },
    );

    assert.equal(res.status, 200);
    assert.equal(capturedSignal?.aborted, false);
    await res.body?.cancel();
    assert.equal(capturedSignal?.aborted, true);
    assert.equal(upstreamCancelled, true);
  });

  it("routes loopback AI_ENGINE_URL through Gateway origin when GATEWAY_INTERNAL_SECRET is unset", async () => {
    const prevSecret = process.env.GATEWAY_INTERNAL_SECRET;
    delete process.env.GATEWAY_INTERNAL_SECRET;
    process.env.AI_ENGINE_URL = "http://127.0.0.1:8000";
    process.env.NEXT_PUBLIC_API_BASE_URL = "http://gateway.internal/api/v1";

    let capturedUrl = "";
    globalThis.fetch = (async (url) => {
      capturedUrl = String(url);
      return json({ status: "ok" });
    }) as typeof fetch;

    try {
      const req = new NextRequest("http://localhost:3000/api/live/config", {
        headers: { cookie: "accessToken=valid" },
      });
      const res = await getLiveConfig(req);
      assert.equal(res.status, 200);
      assert.equal(capturedUrl, "http://gateway.internal/api/live/config");
    } finally {
      if (prevSecret === undefined) delete process.env.GATEWAY_INTERNAL_SECRET;
      else process.env.GATEWAY_INTERNAL_SECRET = prevSecret;
    }
  });
});

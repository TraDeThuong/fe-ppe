import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { GET, POST, PATCH } from "../../../app/api/ai-test/studio/[...path]/route";
import { __resetApiAuthCache } from "../server-api-auth";

const path = ["jobs", "fixture-job", "video"];
const url = new URL("https://ppe.example/api/ai-test/studio/jobs/fixture-job/video?t=1");
const context = { params: Promise.resolve({ path }) };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

function stubSandboxAuth(
  t: test.TestContext,
  me: { status?: number; role?: string; permissions?: string[]; isActive?: boolean },
  upstreamHandler: (target: URL, init: RequestInit) => Promise<Response> | Response,
) {
  __resetApiAuthCache();
  const savedApiBase = process.env.NEXT_PUBLIC_API_BASE_URL;
  process.env.NEXT_PUBLIC_API_BASE_URL = "http://gateway.internal/api/v1/";
  t.after(() => {
    if (savedApiBase === undefined) delete process.env.NEXT_PUBLIC_API_BASE_URL;
    else process.env.NEXT_PUBLIC_API_BASE_URL = savedApiBase;
    __resetApiAuthCache();
  });

  t.mock.method(globalThis, "fetch", async (target: URL | string, init: RequestInit = {}) => {
    if (String(target).endsWith("/auth/me")) {
      if (me.status && me.status !== 200) {
        return json({ success: false }, me.status);
      }
      return json({
        success: true,
        data: {
          id: "u1",
          role: me.role ?? "SAFETY_OFFICER",
          permissions: me.permissions ?? ["PPE_AI_METRICS_READ", "PPE_MODEL_MANAGE"],
          isActive: me.isActive ?? true,
        },
      });
    }
    return upstreamHandler(new URL(String(target)), init);
  });
}

const UPSTREAM_ENV_KEYS = ["AI_SANDBOX_URL", "AI_ENGINE_URL", "NEXT_PUBLIC_AI_ENGINE_URL"] as const;

function withUpstreamEnv(
  t: test.TestContext,
  values: Partial<Record<(typeof UPSTREAM_ENV_KEYS)[number], string>>,
) {
  const saved = UPSTREAM_ENV_KEYS.map((key) => [key, process.env[key]] as const);
  for (const key of UPSTREAM_ENV_KEYS) {
    const value = values[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  t.after(() => {
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
}

test("the Sandbox proxy requires valid credentials and an explicit upstream", async (t) => {
  stubSandboxAuth(t, { role: "ADMIN", permissions: [] }, () => assert.fail("should not call upstream"));
  withUpstreamEnv(t, {});

  assert.equal((await GET(new NextRequest(url), context)).status, 401);
  const request = new NextRequest(url, { headers: { cookie: "accessToken=fixture" } });
  assert.equal((await GET(request, context)).status, 503);
});

test("the Sandbox proxy rejects fake tokens (401) and insufficient RBAC (403)", async (t) => {
  const saved = process.env.AI_SANDBOX_URL;
  process.env.AI_SANDBOX_URL = "http://sandbox.internal:8010";
  t.after(() => {
    if (saved === undefined) delete process.env.AI_SANDBOX_URL;
    else process.env.AI_SANDBOX_URL = saved;
  });

  stubSandboxAuth(t, { status: 401 }, () => assert.fail("should not call upstream"));
  assert.equal(
    (await GET(new NextRequest(url, { headers: { authorization: "Bearer fake" } }), context)).status,
    401,
  );

  stubSandboxAuth(
    t,
    { role: "SAFETY_OFFICER", permissions: ["PPE_AI_METRICS_READ"] },
    () => assert.fail("should not call upstream"),
  );
  assert.equal(
    (await GET(new NextRequest(url, { headers: { cookie: "accessToken=no-model-manage" } }), context)).status,
    403,
  );

  stubSandboxAuth(
    t,
    { role: "ADMIN", permissions: [], isActive: false },
    () => assert.fail("should not call upstream"),
  );
  assert.equal(
    (await GET(new NextRequest(url, { headers: { cookie: "accessToken=inactive-admin" } }), context)).status,
    403,
  );
});

test("development uses the Sandbox published by Docker Compose", async (t) => {
  const savedMode = process.env.NODE_ENV;
  withUpstreamEnv(t, {});
  Object.assign(process.env, { NODE_ENV: "development" });
  t.after(() => {
    if (savedMode === undefined) Reflect.deleteProperty(process.env, "NODE_ENV");
    else Object.assign(process.env, { NODE_ENV: savedMode });
  });

  stubSandboxAuth(
    t,
    { role: "SAFETY_OFFICER", permissions: ["PPE_AI_METRICS_READ", "PPE_MODEL_MANAGE"] },
    async (target) => {
      assert.equal(target.href, "http://127.0.0.1:8010/studio/api/jobs/fixture-job/video?t=1");
      return new Response("data");
    },
  );

  const request = new NextRequest(url, { headers: { cookie: "accessToken=fixture" } });
  assert.equal((await GET(request, context)).status, 200);
});

test("the Sandbox proxy preserves range delivery and only sends the access cookie", async (t) => {
  const saved = process.env.AI_SANDBOX_URL;
  process.env.AI_SANDBOX_URL = "http://sandbox.internal:8010";
  t.after(() => {
    if (saved === undefined) delete process.env.AI_SANDBOX_URL;
    else process.env.AI_SANDBOX_URL = saved;
  });

  stubSandboxAuth(t, { role: "ADMIN", permissions: [] }, async (target, init) => {
    assert.equal(target.href, "http://sandbox.internal:8010/studio/api/jobs/fixture-job/video?t=1");
    const headers = new Headers(init.headers);
    assert.equal(headers.get("cookie"), "accessToken=fixture");
    assert.equal(headers.get("range"), "bytes=0-3");
    return new Response("data", {
      status: 206,
      headers: { "content-range": "bytes 0-3/10", "content-type": "video/mp4", "content-length": "4" },
    });
  });

  const request = new NextRequest(url, {
    headers: { cookie: "accessToken=fixture; refreshToken=other", range: "bytes=0-3" },
  });
  const response = await GET(request, context);
  assert.equal(response.status, 206);
  assert.equal(response.headers.get("content-range"), "bytes 0-3/10");
  assert.equal(response.headers.get("content-length"), "4");
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal(await response.text(), "data");
});

test("the Sandbox proxy blocks cross-origin CSRF and forwards upstream authorization decision", async (t) => {
  const saved = process.env.AI_SANDBOX_URL;
  process.env.AI_SANDBOX_URL = "http://sandbox.internal:8010";
  t.after(() => {
    if (saved === undefined) delete process.env.AI_SANDBOX_URL;
    else process.env.AI_SANDBOX_URL = saved;
  });

  stubSandboxAuth(t, { role: "ADMIN", permissions: [] }, async () =>
    Response.json({ detail: "Forbidden" }, { status: 403 }),
  );

  const csrfReq = new NextRequest("https://ppe.example/api/ai-test/studio/live/start", {
    method: "PATCH",
    headers: { cookie: "accessToken=fixture", origin: "https://attacker.example" },
    body: "{}",
  });
  assert.equal((await PATCH(csrfReq, { params: Promise.resolve({ path: ["live", "start"] }) })).status, 403);

  const request = new NextRequest("https://ppe.example/api/ai-test/studio/live/start", {
    method: "POST",
    headers: { cookie: "accessToken=fixture" },
    body: "{}",
  });
  const response = await POST(request, { params: Promise.resolve({ path: ["live", "start"] }) });
  assert.equal(response.status, 403);
});

test("without AI_SANDBOX_URL the proxy falls back to AI_ENGINE_URL /api/* (Vercel production)", async (t) => {
  withUpstreamEnv(t, { AI_ENGINE_URL: "https://engine.example/" });
  const seen: string[] = [];
  stubSandboxAuth(t, { role: "ADMIN", permissions: [] }, async (target, init) => {
    seen.push(`${init.method} ${target.href}`);
    assert.equal(new Headers(init.headers).get("cookie"), "accessToken=fixture");
    return Response.json([{ filename: "clip.mp4" }]);
  });

  const listReq = new NextRequest("https://ppe.example/api/ai-test/studio/live/videos", {
    headers: { cookie: "accessToken=fixture" },
  });
  const listRes = await GET(listReq, { params: Promise.resolve({ path: ["live", "videos"] }) });
  assert.equal(listRes.status, 200);

  const modelsReq = new NextRequest("https://ppe.example/api/ai-test/studio/models", {
    headers: { cookie: "accessToken=fixture" },
  });
  assert.equal((await GET(modelsReq, { params: Promise.resolve({ path: ["models"] }) })).status, 200);

  assert.deepEqual(seen, [
    "GET https://engine.example/api/live/videos",
    "GET https://engine.example/api/models",
  ]);
});

test("engine fallback uses NEXT_PUBLIC_AI_ENGINE_URL and answers 404 for offline jobs", async (t) => {
  withUpstreamEnv(t, { NEXT_PUBLIC_AI_ENGINE_URL: "https://public-engine.example" });
  const seen: string[] = [];
  stubSandboxAuth(t, { role: "ADMIN", permissions: [] }, async (target) => {
    seen.push(target.href);
    return Response.json({ max_sessions: 4 });
  });

  const request = new NextRequest(url, { headers: { cookie: "accessToken=fixture" } });
  const jobsRes = await GET(request, context);
  assert.equal(jobsRes.status, 404);

  const cfgReq = new NextRequest("https://ppe.example/api/ai-test/studio/live/config", {
    headers: { cookie: "accessToken=fixture" },
  });
  assert.equal((await GET(cfgReq, { params: Promise.resolve({ path: ["live", "config"] }) })).status, 200);
  assert.deepEqual(seen, ["https://public-engine.example/api/live/config"]);
});

test("AI_SANDBOX_URL still wins over the engine fallback", async (t) => {
  withUpstreamEnv(t, {
    AI_SANDBOX_URL: "http://sandbox.internal:8010",
    AI_ENGINE_URL: "https://engine.example",
  });
  stubSandboxAuth(t, { role: "ADMIN", permissions: [] }, async (target) => {
    assert.equal(target.href, "http://sandbox.internal:8010/studio/api/jobs/fixture-job/video?t=1");
    return new Response("data");
  });
  const request = new NextRequest(url, { headers: { cookie: "accessToken=fixture" } });
  assert.equal((await GET(request, context)).status, 200);
});

test("the Sandbox proxy sends AI_SANDBOX_AUTH_TOKEN as x-test-ui-token instead of the user JWT (#85)", async (t) => {
  const savedUrl = process.env.AI_SANDBOX_URL;
  const savedToken = process.env.AI_SANDBOX_AUTH_TOKEN;
  process.env.AI_SANDBOX_URL = "http://sandbox.internal:8010";
  process.env.AI_SANDBOX_AUTH_TOKEN = " sandbox-secret ";
  t.after(() => {
    if (savedUrl === undefined) delete process.env.AI_SANDBOX_URL;
    else process.env.AI_SANDBOX_URL = savedUrl;
    if (savedToken === undefined) delete process.env.AI_SANDBOX_AUTH_TOKEN;
    else process.env.AI_SANDBOX_AUTH_TOKEN = savedToken;
  });

  stubSandboxAuth(t, { role: "ADMIN", permissions: [] }, async (_target, init) => {
    const headers = new Headers(init.headers);
    assert.equal(headers.get("x-test-ui-token"), "sandbox-secret");
    // test-ui ưu tiên Bearer, nên JWT người dùng không được đi kèm.
    assert.equal(headers.get("authorization"), null);
    assert.equal(headers.get("cookie"), null);
    assert.equal(headers.get("range"), "bytes=0-3");
    return new Response("data");
  });

  const request = new NextRequest(url, {
    headers: { authorization: "Bearer user-jwt", cookie: "accessToken=fixture", range: "bytes=0-3" },
  });
  assert.equal((await GET(request, context)).status, 200);
});

test("the Sandbox proxy keeps forwarding the user JWT when no Sandbox token is configured", async (t) => {
  const savedUrl = process.env.AI_SANDBOX_URL;
  const savedToken = process.env.AI_SANDBOX_AUTH_TOKEN;
  process.env.AI_SANDBOX_URL = "http://sandbox.internal:8010";
  delete process.env.AI_SANDBOX_AUTH_TOKEN;
  t.after(() => {
    if (savedUrl === undefined) delete process.env.AI_SANDBOX_URL;
    else process.env.AI_SANDBOX_URL = savedUrl;
    if (savedToken !== undefined) process.env.AI_SANDBOX_AUTH_TOKEN = savedToken;
  });

  stubSandboxAuth(t, { role: "ADMIN", permissions: [] }, async (_target, init) => {
    const headers = new Headers(init.headers);
    assert.equal(headers.get("x-test-ui-token"), null);
    assert.equal(headers.get("authorization"), "Bearer user-jwt");
    return new Response("data");
  });

  const request = new NextRequest(url, { headers: { authorization: "Bearer user-jwt" } });
  assert.equal((await GET(request, context)).status, 200);
});

test("the Sandbox token is ignored when AI_SANDBOX_URL is not set explicitly (#85)", async (t) => {
  const savedUrl = process.env.AI_SANDBOX_URL;
  const savedToken = process.env.AI_SANDBOX_AUTH_TOKEN;
  const savedMode = process.env.NODE_ENV;
  delete process.env.AI_SANDBOX_URL;
  process.env.AI_SANDBOX_AUTH_TOKEN = "sandbox-secret";
  Object.assign(process.env, { NODE_ENV: "development" });
  t.after(() => {
    if (savedUrl !== undefined) process.env.AI_SANDBOX_URL = savedUrl;
    if (savedToken === undefined) delete process.env.AI_SANDBOX_AUTH_TOKEN;
    else process.env.AI_SANDBOX_AUTH_TOKEN = savedToken;
    if (savedMode === undefined) Reflect.deleteProperty(process.env, "NODE_ENV");
    else Object.assign(process.env, { NODE_ENV: savedMode });
  });

  stubSandboxAuth(t, { role: "ADMIN", permissions: [] }, async (_target, init) => {
    const headers = new Headers(init.headers);
    assert.equal(headers.get("x-test-ui-token"), null);
    assert.equal(headers.get("authorization"), "Bearer user-jwt");
    return new Response("data");
  });

  const request = new NextRequest(url, { headers: { authorization: "Bearer user-jwt" } });
  assert.equal((await GET(request, context)).status, 200);
});

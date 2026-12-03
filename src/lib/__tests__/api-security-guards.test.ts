import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { NextRequest } from "next/server";
import { PUT as putAvatarUpload } from "../../../app/api/avatar-upload/route";
import { GET as getJobsIndex } from "../../../app/api/ai-test/jobs/route";
import { GET as getJobsPath } from "../../../app/api/jobs/[...path]/route";
import nextConfig from "../../../next.config";
import { __resetApiAuthCache } from "../server-api-auth";

const originalFetch = globalThis.fetch;
const originalApiBase = process.env.NEXT_PUBLIC_API_BASE_URL;
const originalMinio = process.env.MINIO_ENDPOINT;
const originalSandbox = process.env.AI_SANDBOX_URL;

type MeStub = { status?: number; role?: string; permissions?: string[]; isActive?: boolean };
let meStub: MeStub = { role: "WORKER", permissions: [] };
let uploadFetchCalls = 0;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

beforeEach(() => {
  process.env.NEXT_PUBLIC_API_BASE_URL = "http://gateway.internal/api/v1/";
  process.env.MINIO_ENDPOINT = "https://cdn.ppe.example";
  process.env.AI_SANDBOX_URL = "http://sandbox.internal:8010";
  meStub = { role: "WORKER", permissions: [] };
  uploadFetchCalls = 0;
  __resetApiAuthCache();
  globalThis.fetch = (async (url) => {
    if (String(url).endsWith("/auth/me")) {
      if (meStub.status && meStub.status !== 200) {
        return json({ success: false }, meStub.status);
      }
      return json({
        success: true,
        data: {
          id: "u1",
          role: meStub.role ?? "WORKER",
          permissions: meStub.permissions ?? [],
          isActive: meStub.isActive ?? true,
        },
      });
    }
    uploadFetchCalls++;
    return new Response(null, { status: 200 });
  }) as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  __resetApiAuthCache();
  if (originalApiBase === undefined) delete process.env.NEXT_PUBLIC_API_BASE_URL;
  else process.env.NEXT_PUBLIC_API_BASE_URL = originalApiBase;
  if (originalMinio === undefined) delete process.env.MINIO_ENDPOINT;
  else process.env.MINIO_ENDPOINT = originalMinio;
  if (originalSandbox === undefined) delete process.env.AI_SANDBOX_URL;
  else process.env.AI_SANDBOX_URL = originalSandbox;
});

describe("API security guards (avatar-upload, jobs routes, next.config rewrites)", () => {
  it("rejects missing token, refreshToken-only, and fake Bearer token on PUT /api/avatar-upload with 401", async () => {
    const targetUrl = "https://cdn.ppe.example/avatars/u1.png";

    const noAuthReq = new NextRequest("https://ppe.example/api/avatar-upload", {
      method: "PUT",
      headers: { "x-upload-url": targetUrl, "content-type": "image/png" },
      body: "pngbytes",
    });
    assert.equal((await putAvatarUpload(noAuthReq)).status, 401);

    const refreshOnlyReq = new NextRequest("https://ppe.example/api/avatar-upload", {
      method: "PUT",
      headers: {
        cookie: "refreshToken=only-refresh",
        "x-upload-url": targetUrl,
        "content-type": "image/png",
      },
      body: "pngbytes",
    });
    assert.equal((await putAvatarUpload(refreshOnlyReq)).status, 401);

    meStub = { status: 401 };
    const fakeBearerReq = new NextRequest("https://ppe.example/api/avatar-upload", {
      method: "PUT",
      headers: {
        authorization: "Bearer fake",
        "x-upload-url": targetUrl,
        "content-type": "image/png",
      },
      body: "pngbytes",
    });
    assert.equal((await putAvatarUpload(fakeBearerReq)).status, 401);
    assert.equal(uploadFetchCalls, 0);
  });

  it("blocks inactive users and cross-origin/cross-site CSRF on PUT /api/avatar-upload with 403", async () => {
    const targetUrl = "https://cdn.ppe.example/avatars/u1.png";

    meStub = { role: "WORKER", permissions: [], isActive: false };
    const inactiveReq = new NextRequest("https://ppe.example/api/avatar-upload", {
      method: "PUT",
      headers: {
        cookie: "accessToken=inactive-user",
        "x-upload-url": targetUrl,
        "content-type": "image/png",
      },
      body: "pngbytes",
    });
    assert.equal((await putAvatarUpload(inactiveReq)).status, 403);

    __resetApiAuthCache();
    meStub = { role: "WORKER", permissions: [], isActive: true };

    const crossOriginReq = new NextRequest("https://ppe.example/api/avatar-upload", {
      method: "PUT",
      headers: {
        cookie: "accessToken=valid-user",
        origin: "https://evil.example",
        "x-upload-url": targetUrl,
        "content-type": "image/png",
      },
      body: "pngbytes",
    });
    assert.equal((await putAvatarUpload(crossOriginReq)).status, 403);

    const crossSiteReq = new NextRequest("https://ppe.example/api/avatar-upload", {
      method: "PUT",
      headers: {
        cookie: "accessToken=valid-user",
        "sec-fetch-site": "cross-site",
        "x-upload-url": targetUrl,
        "content-type": "image/png",
      },
      body: "pngbytes",
    });
    assert.equal((await putAvatarUpload(crossSiteReq)).status, 403);
    assert.equal(uploadFetchCalls, 0);

    // Same-origin valid user upload succeeds
    const validReq = new NextRequest("https://ppe.example/api/avatar-upload", {
      method: "PUT",
      headers: {
        cookie: "accessToken=valid-user",
        origin: "https://ppe.example",
        "sec-fetch-site": "same-origin",
        "x-upload-url": targetUrl,
        "content-type": "image/png",
      },
      body: "pngbytes",
    });
    assert.equal((await putAvatarUpload(validReq)).status, 200);
    assert.equal(uploadFetchCalls, 1);
  });

  it("enforces auth and AI Sandbox RBAC on /api/ai-test/jobs and /api/jobs/*", async () => {
    assert.equal(
      (await getJobsIndex(new NextRequest("https://ppe.example/api/ai-test/jobs"))).status,
      401,
    );
    assert.equal(
      (
        await getJobsPath(new NextRequest("https://ppe.example/api/jobs/j1/status"), {
          params: Promise.resolve({ path: ["j1", "status"] }),
        })
      ).status,
      401,
    );

    meStub = { role: "WORKER", permissions: ["PPE_AI_METRICS_READ"] };
    assert.equal(
      (
        await getJobsIndex(
          new NextRequest("https://ppe.example/api/ai-test/jobs", {
            headers: { cookie: "accessToken=no-manage" },
          }),
        )
      ).status,
      403,
    );

    __resetApiAuthCache();
    meStub = { role: "SAFETY_OFFICER", permissions: ["PPE_AI_METRICS_READ", "PPE_MODEL_MANAGE"] };
    assert.equal(
      (
        await getJobsIndex(
          new NextRequest("https://ppe.example/api/ai-test/jobs", {
            headers: { cookie: "accessToken=sandbox-user" },
          }),
        )
      ).status,
      200,
    );
  });

  it("exposes no raw AI Engine or Studio rewrites in next.config.ts", async () => {
    const rewrites = await nextConfig.rewrites?.();
    const list = Array.isArray(rewrites) ? rewrites : [];
    for (const rule of list) {
      assert.equal(rule.source.startsWith("/api/ai-test"), false, rule.source);
      assert.equal(rule.source.startsWith("/api/live"), false, rule.source);
      assert.equal(rule.source.startsWith("/api/jobs"), false, rule.source);
    }
  });
});

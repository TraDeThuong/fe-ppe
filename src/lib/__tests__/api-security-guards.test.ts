import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { NextRequest } from "next/server";
import { PUT as putAvatarUpload } from "../../../app/api/avatar-upload/route";
import { GET as getJobsIndex } from "../../../app/api/ai-test/jobs/route";
import { GET as getJobsPath } from "../../../app/api/jobs/[...path]/route";
import nextConfig from "../../../next.config";
import {
  buildApiProxyRewrites,
  buildSecurityHeaders,
  resolveApiProxyBaseUrl,
} from "@/config/security";
import { __resetApiAuthCache } from "../server-api-auth";

const originalFetch = globalThis.fetch;
const originalApiBase = process.env.NEXT_PUBLIC_API_BASE_URL;
const originalApiProxy = process.env.API_PROXY_URL;
const originalIdentityInternal = process.env.IDENTITY_INTERNAL_URL;
const originalApiInternal = process.env.API_INTERNAL_BASE_URL;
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
  if (originalApiProxy === undefined) delete process.env.API_PROXY_URL;
  else process.env.API_PROXY_URL = originalApiProxy;
  if (originalIdentityInternal === undefined) delete process.env.IDENTITY_INTERNAL_URL;
  else process.env.IDENTITY_INTERNAL_URL = originalIdentityInternal;
  if (originalApiInternal === undefined) delete process.env.API_INTERNAL_BASE_URL;
  else process.env.API_INTERNAL_BASE_URL = originalApiInternal;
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

  it("maps HTTP 403 from /auth/me to 403 (not 503) and keeps 5xx as 503 (#80)", async () => {
    const targetUrl = "https://cdn.ppe.example/avatars/u1.png";
    const makeReq = () =>
      new NextRequest("https://ppe.example/api/avatar-upload", {
        method: "PUT",
        headers: {
          cookie: "accessToken=restricted",
          "x-upload-url": targetUrl,
          "content-type": "image/png",
        },
        body: "pngbytes",
      });

    meStub = { status: 403 };
    const forbidden = await putAvatarUpload(makeReq());
    assert.equal(forbidden.status, 403);
    assert.deepEqual(await forbidden.json(), { detail: "Forbidden" });

    meStub = { status: 502 };
    assert.equal((await putAvatarUpload(makeReq())).status, 503);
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

  it("exposes no raw AI Engine, Studio, or /api/docs rewrites in next.config.ts", async () => {
    const rewrites = await nextConfig.rewrites?.();
    const list = Array.isArray(rewrites) ? rewrites : [];
    for (const rule of list) {
      assert.equal(rule.source.startsWith("/api/ai-test"), false, rule.source);
      assert.equal(rule.source.startsWith("/api/live"), false, rule.source);
      assert.equal(rule.source.startsWith("/api/jobs"), false, rule.source);
      assert.equal(rule.source.startsWith("/api/docs"), false, rule.source);
    }
  });

  it("normalizes API_PROXY_URL rewrites and excludes unsafe or empty values", () => {
    assert.equal(
      resolveApiProxyBaseUrl({ API_PROXY_URL: "https://smart-ppe-api.eastasia.cloudapp.azure.com/" }),
      "https://smart-ppe-api.eastasia.cloudapp.azure.com",
    );
    assert.equal(
      resolveApiProxyBaseUrl({ API_PROXY_URL: "https://smart-ppe-api.eastasia.cloudapp.azure.com/api/v1/" }),
      "https://smart-ppe-api.eastasia.cloudapp.azure.com",
    );
    assert.equal(resolveApiProxyBaseUrl({ API_PROXY_URL: "javascript:alert(1)" }), null);
    assert.equal(resolveApiProxyBaseUrl({ API_PROXY_URL: "https://user:pass@example.com" }), null);
    assert.deepEqual(buildApiProxyRewrites({ API_PROXY_URL: "" }), []);

    const rewrites = buildApiProxyRewrites({
      API_PROXY_URL: "https://smart-ppe-api.eastasia.cloudapp.azure.com/",
    });
    assert.deepEqual(
      rewrites.map((r) => [r.source, r.destination]),
      [
        ["/api/v1/:path*", "https://smart-ppe-api.eastasia.cloudapp.azure.com/api/v1/:path*"],
        ["/.well-known/:path*", "https://smart-ppe-api.eastasia.cloudapp.azure.com/.well-known/:path*"],
        ["/ppe-evidences/:path*", "https://smart-ppe-api.eastasia.cloudapp.azure.com/ppe-evidences/:path*"],
        ["/smart-ppe-evidence/:path*", "https://smart-ppe-api.eastasia.cloudapp.azure.com/smart-ppe-evidence/:path*"],
      ],
    );
  });

  it("hardens security headers and CSP with configured API origins and without secret leakage", async () => {
    const devHeaders = buildSecurityHeaders({
      NODE_ENV: "development",
      NEXT_PUBLIC_API_BASE_URL: "http://localhost:80/api/v1",
    });
    const devMap = new Map(devHeaders.map((h) => [h.key, h.value]));
    assert.equal(devMap.get("X-Content-Type-Options"), "nosniff");
    assert.equal(devMap.get("X-Frame-Options"), "SAMEORIGIN");
    assert.equal(devMap.get("Referrer-Policy"), "strict-origin-when-cross-origin");
    assert.equal(
      devMap.get("Permissions-Policy"),
      "camera=(), microphone=(), geolocation=(), payment=()",
    );
    assert.equal(devMap.has("Strict-Transport-Security"), false);

    const prodHeaders = buildSecurityHeaders({
      NODE_ENV: "production",
      API_PROXY_URL: "https://smart-ppe-api.eastasia.cloudapp.azure.com",
      NEXT_PUBLIC_API_BASE_URL: "https://fe-ppe.vercel.app/api/v1",
      NEXT_PUBLIC_STREAM_BASE_URL: "https://stream.ppe.example/api/v1",
    });
    const prodMap = new Map(prodHeaders.map((h) => [h.key, h.value]));
    assert.equal(
      prodMap.get("Strict-Transport-Security"),
      "max-age=31536000; includeSubDomains",
    );
    const csp = prodMap.get("Content-Security-Policy") ?? "";
    assert.match(csp, /frame-ancestors 'self'/);
    assert.match(csp, /base-uri 'self'/);
    assert.match(csp, /form-action 'self'/);
    assert.match(csp, /https:\/\/challenges\.cloudflare\.com/);
    assert.match(csp, /https:\/\/smart-ppe-api\.eastasia\.cloudapp\.azure\.com/);
    assert.match(csp, /https:\/\/stream\.ppe\.example/);
    assert.match(csp, /upgrade-insecure-requests/);
    assert.equal(csp.includes("'unsafe-eval'"), false);

    const nextHeaders = await nextConfig.headers?.();
    assert.ok(Array.isArray(nextHeaders) && nextHeaders.length > 0);
    for (const rule of nextHeaders) {
      for (const h of rule.headers) {
        assert.equal(h.key.toLowerCase().includes("gateway-secret"), false);
      }
    }
  });

  it("prefers API_PROXY_URL over NEXT_PUBLIC_API_BASE_URL in server-api-auth when internal URLs are unset", async () => {
    const calledUrls: string[] = [];
    globalThis.fetch = (async (url) => {
      calledUrls.push(String(url));
      return json({
        success: true,
        data: { id: "u1", role: "WORKER", permissions: [], isActive: true },
      });
    }) as typeof fetch;

    process.env.NEXT_PUBLIC_API_BASE_URL = "https://fe-ppe.vercel.app/api/v1";
    process.env.API_PROXY_URL = "https://smart-ppe-api.eastasia.cloudapp.azure.com";
    delete process.env.IDENTITY_INTERNAL_URL;
    delete process.env.API_INTERNAL_BASE_URL;
    __resetApiAuthCache();

    const res = await getJobsIndex(
      new NextRequest("https://fe-ppe.vercel.app/api/ai-test/jobs", {
        headers: { cookie: "accessToken=proxy-token" },
      }),
    );
    assert.equal(res.status, 403);
    assert.deepEqual(calledUrls, [
      "https://smart-ppe-api.eastasia.cloudapp.azure.com/api/v1/auth/me",
    ]);
  });

  it("allows gateway storage prefixes on API_PROXY_URL in /api/avatar-upload while rejecting API endpoints", async () => {
    process.env.API_PROXY_URL = "https://smart-ppe-api.eastasia.cloudapp.azure.com";
    delete process.env.MINIO_ENDPOINT;

    const storageReq = new NextRequest("https://fe-ppe.vercel.app/api/avatar-upload", {
      method: "PUT",
      headers: {
        cookie: "accessToken=valid-user",
        origin: "https://fe-ppe.vercel.app",
        "sec-fetch-site": "same-origin",
        "x-upload-url":
          "https://smart-ppe-api.eastasia.cloudapp.azure.com/ppe-evidences/avatars/u1.png?X-Amz-Signature=abc",
        "content-type": "image/png",
      },
      body: "pngbytes",
    });
    assert.equal((await putAvatarUpload(storageReq)).status, 200);
    assert.equal(uploadFetchCalls, 1);

    const apiTargetReq = new NextRequest("https://fe-ppe.vercel.app/api/avatar-upload", {
      method: "PUT",
      headers: {
        cookie: "accessToken=valid-user",
        origin: "https://fe-ppe.vercel.app",
        "sec-fetch-site": "same-origin",
        "x-upload-url":
          "https://smart-ppe-api.eastasia.cloudapp.azure.com/api/v1/users/me",
        "content-type": "image/png",
      },
      body: "pngbytes",
    });
    assert.equal((await putAvatarUpload(apiTargetReq)).status, 400);
    assert.equal(uploadFetchCalls, 1);
  });
});

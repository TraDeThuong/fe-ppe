import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildContentSecurityPolicy } from "../security";

function directive(csp: string, name: string): string {
  return csp.split("; ").find((d) => d.startsWith(`${name} `)) ?? "";
}

describe("CSP img-src/media-src cho origin http cấu hình trong env", () => {
  const lanMinio = "http://192.168.110.151";

  it("dev cho phép ảnh/video từ MinIO local qua IP LAN (NEXT_PUBLIC_MINIO_PUBLIC_URL)", () => {
    const csp = buildContentSecurityPolicy({
      NODE_ENV: "development",
      NEXT_PUBLIC_MINIO_PUBLIC_URL: `${lanMinio}/`,
    });
    for (const name of ["img-src", "media-src", "connect-src"]) {
      assert.ok(directive(csp, name).split(" ").includes(lanMinio), `${name} thiếu ${lanMinio}`);
    }
    assert.ok(directive(csp, "media-src").includes("http://localhost:*"));
  });

  it("production giữ nguyên img-src/media-src, không thêm origin http", () => {
    const csp = buildContentSecurityPolicy({
      NODE_ENV: "production",
      NEXT_PUBLIC_MINIO_PUBLIC_URL: lanMinio,
      NEXT_PUBLIC_AI_ENGINE_URL: "https://engine.example",
    });
    assert.equal(directive(csp, "media-src"), "media-src 'self' blob: data: https:");
    assert.equal(directive(csp, "img-src"), "img-src 'self' data: blob: https:");
  });

  it("origin https trong env không bị lặp vào img-src/media-src ở dev", () => {
    const csp = buildContentSecurityPolicy({
      NODE_ENV: "development",
      NEXT_PUBLIC_AI_ENGINE_URL: "https://engine.example",
    });
    assert.equal(directive(csp, "media-src").includes("engine.example"), false);
  });
});

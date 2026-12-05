import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  consumePendingNext,
  consumeSkipNextOnce,
  markSkipNextOnce,
  resolvePostLoginRedirect,
  sanitizeNextPath,
  savePendingNext,
} from "../safe-redirect";

const ORIGIN = "http://localhost:3000";

describe("sanitizeNextPath", () => {
  it("giữ path nội bộ kèm query và hash", () => {
    assert.equal(sanitizeNextPath("/incidents?status=OPEN#top", ORIGIN), "/incidents?status=OPEN#top");
    assert.equal(sanitizeNextPath("/dashboard", ORIGIN), "/dashboard");
  });

  it("chặn URL tuyệt đối và protocol-relative", () => {
    assert.equal(sanitizeNextPath("https://evil.com", ORIGIN), "/");
    assert.equal(sanitizeNextPath("//evil.com", ORIGIN), "/");
    assert.equal(sanitizeNextPath("javascript:alert(1)", ORIGIN), "/");
  });

  it("chặn backslash và ký tự điều khiển (trình duyệt chuẩn hóa thành //)", () => {
    assert.equal(sanitizeNextPath("/\\evil.com", ORIGIN), "/");
    assert.equal(sanitizeNextPath("/\\/evil.com", ORIGIN), "/");
    assert.equal(sanitizeNextPath("/foo\\bar", ORIGIN), "/");
    assert.equal(sanitizeNextPath("/\t/evil.com", ORIGIN), "/");
    assert.equal(sanitizeNextPath("/\n/evil.com", ORIGIN), "/");
  });

  it("rỗng / null về trang gốc", () => {
    assert.equal(sanitizeNextPath(null, ORIGIN), "/");
    assert.equal(sanitizeNextPath("", ORIGIN), "/");
    assert.equal(sanitizeNextPath("dashboard", ORIGIN), "/");
  });
});

describe("resolvePostLoginRedirect (#81 MF-4: PublicGuard cùng đích với form)", () => {
  const g = globalThis as unknown as { window?: unknown; sessionStorage?: unknown };
  const originalWindow = g.window;
  const originalSessionStorage = g.sessionStorage;

  function setup(search: string) {
    const store = new Map<string, string>();
    g.sessionStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
    g.window = { location: { origin: ORIGIN, search } };
  }

  afterEach(() => {
    g.window = originalWindow;
    g.sessionStorage = originalSessionStorage;
  });

  it("ưu tiên ?next= trên URL", () => {
    setup("?next=%2Fincidents%3Fstatus%3DOPEN");
    savePendingNext("/reports");
    assert.equal(resolvePostLoginRedirect(), "/incidents?status=OPEN");
  });

  it("không có ?next= → dùng next đang chờ nhưng KHÔNG xóa (form vẫn consume được)", () => {
    setup("");
    savePendingNext("/reports");
    assert.equal(resolvePostLoginRedirect(), "/reports");
    assert.equal(consumePendingNext(), "/reports");
  });

  it("cờ skipNextOnce chỉ có hiệu lực đúng 1 lần (#81 SF-8)", () => {
    setup("");
    assert.equal(consumeSkipNextOnce(), false);
    markSkipNextOnce();
    assert.equal(consumeSkipNextOnce(), true);
    assert.equal(consumeSkipNextOnce(), false);
  });

  it("không có gì → về trang gốc; next độc hại bị chặn", () => {
    setup("?next=%2F%2Fevil.com");
    assert.equal(resolvePostLoginRedirect(), "/");
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isSafeEvidenceDataUrl,
  isSignedInternalMinioUrl,
  resolveEvidenceDownloadTarget,
  resolveEvidenceUrl,
} from "../evidence-url";

const SIGNED =
  "http://ppe-minio:9000/ppe-evidences/a.jpg?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-SignedHeaders=host&X-Amz-Signature=abc";

describe("evidence-url", () => {
  it("nhận diện URL presigned ký cho host nội bộ", () => {
    assert.equal(isSignedInternalMinioUrl(SIGNED), true);
    assert.equal(isSignedInternalMinioUrl("http://ppe-minio:9000/ppe-evidences/a.jpg"), false);
    assert.equal(
      isSignedInternalMinioUrl("http://localhost:9000/ppe-evidences/a.jpg?X-Amz-Signature=abc"),
      false,
    );
  });

  it("không đổi host của URL đã ký (giữ chữ ký SigV4) và chỉ cảnh báo một lần", () => {
    const original = console.warn;
    const warnings: unknown[] = [];
    console.warn = (...args: unknown[]) => warnings.push(args);
    try {
      assert.equal(resolveEvidenceUrl(SIGNED), SIGNED);
      resolveEvidenceUrl(SIGNED);
    } finally {
      console.warn = original;
    }
    assert.equal(warnings.length, 1);
  });

  it("không có fallback localhost cứng cho storage key khi chưa cấu hình bucket công khai", () => {
    const prev = process.env.NEXT_PUBLIC_EVIDENCE_PUBLIC_BASE_URL;
    delete process.env.NEXT_PUBLIC_EVIDENCE_PUBLIC_BASE_URL;
    try {
      assert.equal(resolveEvidenceUrl("tenant/site/cam/snap.jpg"), "");
      assert.equal(
        resolveEvidenceUrl("http://ppe-minio:9000/ppe-evidences/a.jpg"),
        "http://ppe-minio:9000/ppe-evidences/a.jpg",
      );
    } finally {
      if (prev === undefined) delete process.env.NEXT_PUBLIC_EVIDENCE_PUBLIC_BASE_URL;
      else process.env.NEXT_PUBLIC_EVIDENCE_PUBLIC_BASE_URL = prev;
    }
  });

  it("ghép storage key và đổi host nội bộ (chưa ký) theo bucket công khai đã cấu hình", () => {
    const prev = process.env.NEXT_PUBLIC_EVIDENCE_PUBLIC_BASE_URL;
    process.env.NEXT_PUBLIC_EVIDENCE_PUBLIC_BASE_URL = "https://cdn.example.com/ppe-evidences/";
    try {
      assert.equal(
        resolveEvidenceUrl("/tenant/snap.jpg"),
        "https://cdn.example.com/ppe-evidences/tenant/snap.jpg",
      );
      assert.equal(
        resolveEvidenceUrl("http://ppe-minio:9000/ppe-evidences/a.jpg"),
        "https://cdn.example.com/ppe-evidences/a.jpg",
      );
    } finally {
      if (prev === undefined) delete process.env.NEXT_PUBLIC_EVIDENCE_PUBLIC_BASE_URL;
      else process.env.NEXT_PUBLIC_EVIDENCE_PUBLIC_BASE_URL = prev;
    }
  });

  it("chặn data:text/html và data:image/svg+xml, chỉ cho phép data:image raster an toàn", () => {
    assert.equal(resolveEvidenceUrl("data:text/html,<script>alert(1)</script>"), "");
    assert.equal(resolveEvidenceUrl("DATA:TEXT/HTML;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg=="), "");
    assert.equal(resolveEvidenceUrl("data:image/svg+xml,<svg onload=alert(1)></svg>"), "");
    assert.equal(resolveEvidenceUrl("data:application/javascript,alert(1)"), "");
    assert.equal(resolveEvidenceUrl("data:image/png+xml,<svg/>"), "");

    assert.equal(isSafeEvidenceDataUrl("data:image/png;base64,iVBORw0KGgo="), true);
    assert.equal(
      resolveEvidenceUrl("data:image/png;base64,iVBORw0KGgo="),
      "data:image/png;base64,iVBORw0KGgo=",
    );
    assert.equal(
      resolveEvidenceUrl("data:image/jpeg;base64,/9j/4AAQ"),
      "data:image/jpeg;base64,/9j/4AAQ",
    );
    assert.equal(
      resolveEvidenceUrl("data:image/webp;base64,UklGRg=="),
      "data:image/webp;base64,UklGRg==",
    );
    assert.equal(
      resolveEvidenceUrl("data:image/gif;base64,R0lGODlh"),
      "data:image/gif;base64,R0lGODlh",
    );
  });

  it("resolveEvidenceDownloadTarget không fallback về URL thô khi URL là data: độc hại", () => {
    assert.equal(resolveEvidenceDownloadTarget("data:text/html,<script>alert(1)</script>", null), "");
    assert.equal(resolveEvidenceDownloadTarget("data:image/svg+xml,<svg/>", null), "");
    assert.equal(resolveEvidenceDownloadTarget(SIGNED, "data:image/svg+xml,<svg/>"), "");
    assert.equal(
      resolveEvidenceDownloadTarget("data:image/png;base64,iVBORw0KGgo=", null),
      "data:image/png;base64,iVBORw0KGgo=",
    );
  });
});

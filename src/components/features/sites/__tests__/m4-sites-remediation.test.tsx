import "@/hooks/auth/__tests__/setup";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import React, { act } from "react";
import { JSDOM } from "jsdom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LocaleProvider } from "@/providers/locale-provider";
import {
  isAdminRole,
  normalizeOfficerRoleTitle,
  suggestSiteRoleTitle,
} from "../site-helpers";
import {
  buildValidOfficersPayload,
  createDefaultOfficer,
  validateOfficersAndDates,
} from "../site-officers-editor";
import { SiteStatusBadge, ZoneStatusBadge } from "../site-status-badge";

async function withDom(run: (rootEl: HTMLElement, createRoot: typeof import("react-dom/client").createRoot) => Promise<void>) {
  const dom = new JSDOM("<!DOCTYPE html><html><body><div id='root'></div></body></html>", {
    url: "http://localhost:3000/sites",
  });
  const prev = {
    window: globalThis.window,
    self: (globalThis as Record<string, unknown>).self,
    document: globalThis.document,
    navigator: globalThis.navigator,
    localStorage: globalThis.localStorage,
    HTMLElement: globalThis.HTMLElement,
    Node: globalThis.Node,
    fetch: globalThis.fetch,
    IS_REACT_ACT_ENVIRONMENT: (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT,
  };

  Object.assign(globalThis, {
    window: dom.window,
    self: dom.window,
    document: dom.window.document,
    localStorage: dom.window.localStorage,
    HTMLElement: dom.window.HTMLElement,
    Node: dom.window.Node,
    IS_REACT_ACT_ENVIRONMENT: true,
    fetch: async () =>
      new Response(JSON.stringify({}), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
  });
  Object.defineProperty(globalThis, "navigator", {
    value: dom.window.navigator,
    configurable: true,
    writable: true,
  });

  try {
    const { createRoot } = await import("react-dom/client");
    const rootEl = dom.window.document.getElementById("root")!;
    await run(rootEl, createRoot);
  } finally {
    Object.assign(globalThis, prev);
    dom.window.close();
  }
}

describe("M4 Sites, Zones & Safety Rules Remediation", () => {
  it("normalizes officer role titles without English parentheticals", () => {
    assert.equal(suggestSiteRoleTitle("SAFETY_MANAGER", true), "Trưởng ban an toàn");
    assert.equal(suggestSiteRoleTitle("SAFETY_OFFICER", true), "Cán bộ giám sát an toàn");
    assert.equal(
      normalizeOfficerRoleTitle("Trưởng ban an toàn (Lead)", true),
      "Trưởng ban an toàn",
    );
    assert.equal(
      normalizeOfficerRoleTitle("Phó ban an toàn (Deputy)", true),
      "Phó ban an toàn",
    );
    assert.equal(
      normalizeOfficerRoleTitle("Cán bộ giám sát an toàn (Officer)", true),
      "Cán bộ giám sát an toàn",
    );
  });

  it("validates site date ranges and officer contact details", () => {
    const valid = createDefaultOfficer(0, true);
    valid.name = "Nguyễn Văn A";
    valid.phones = ["0901234567"];

    assert.equal(
      validateOfficersAndDates({
        startDate: "2026-06-10",
        endDate: "2026-06-01",
        officers: [valid],
        isVietnamese: true,
      }),
      "Ngày dự kiến hoàn thành phải lớn hơn hoặc bằng ngày khởi công.",
    );

    const shortName = { ...valid, name: "A" };
    assert.match(
      validateOfficersAndDates({ officers: [shortName], isVietnamese: true }) || "",
      /tối thiểu 2 ký tự|ít nhất 2 ký tự/,
    );

    const shortPhone = { ...valid, phones: ["123"] };
    assert.match(
      validateOfficersAndDates({ officers: [shortPhone], isVietnamese: true }) || "",
      /tối thiểu 5 chữ số/,
    );

    assert.equal(
      validateOfficersAndDates({
        startDate: "2026-06-01",
        endDate: "2026-06-10",
        officers: [valid],
        isVietnamese: true,
      }),
      null,
    );

    const payload = buildValidOfficersPayload([valid]);
    assert.equal(payload.length, 1);
    assert.equal(payload[0].name, "Nguyễn Văn A");
    assert.deepEqual(payload[0].phones, ["0901234567"]);
  });

  it("enforces Decision 1 & 2 ADMIN role detection", () => {
    assert.equal(isAdminRole("ADMIN"), true);
    assert.equal(isAdminRole(" admin "), true);
    assert.equal(isAdminRole("SAFETY_MANAGER"), false);
    assert.equal(isAdminRole("SAFETY_OFFICER"), false);
    assert.equal(isAdminRole(undefined), false);
  });

  it("renders localized SiteStatusBadge and ZoneStatusBadge without raw enums", async () => {
    await withDom(async (rootEl, createRoot) => {
      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false, gcTime: 0 } },
      });
      const root = createRoot(rootEl);
      await act(async () => {
        root.render(
          <QueryClientProvider client={queryClient}>
            <LocaleProvider>
              <div>
                <SiteStatusBadge status="ACTIVE" />
                <SiteStatusBadge status="ARCHIVED" />
                <ZoneStatusBadge status="ACTIVE" />
                <ZoneStatusBadge status="MAINTENANCE" />
                <ZoneStatusBadge status="INACTIVE" />
              </div>
            </LocaleProvider>
          </QueryClientProvider>,
        );
      });

      const text = rootEl.textContent || "";
      assert.match(text, /Đang hoạt động/);
      assert.match(text, /Đã lưu trữ/);
      assert.match(text, /Hoạt động/);
      assert.match(text, /Bảo trì/);
      assert.match(text, /Tạm dừng/);
      assert.doesNotMatch(text, /\b(ACTIVE|INACTIVE|ARCHIVED|MAINTENANCE)\b/);

      await act(async () => {
        root.unmount();
      });
      queryClient.clear();
    });
  });
});

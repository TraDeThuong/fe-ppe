import "@/hooks/auth/__tests__/setup";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { JSDOM } from "jsdom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LocaleProvider } from "@/providers/locale-provider";
import { DeleteSiteDialog } from "../delete-site-dialog";

async function withDom(fn: (dom: JSDOM, container: HTMLElement) => Promise<void>) {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "http://localhost:3000",
  });
  const g = globalThis as Record<string, unknown>;
  const keys = [
    "window",
    "document",
    "HTMLElement",
    "localStorage",
    "requestAnimationFrame",
    "cancelAnimationFrame",
    "IS_REACT_ACT_ENVIRONMENT",
  ];
  const prev = Object.fromEntries(keys.map((k) => [k, g[k]]));
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    HTMLElement: dom.window.HTMLElement,
    localStorage: dom.window.localStorage,
    requestAnimationFrame: (cb: FrameRequestCallback) => {
      cb(0);
      return 1;
    },
    cancelAnimationFrame: () => {},
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const container = dom.window.document.createElement("div");
  dom.window.document.body.appendChild(container);
  try {
    await fn(dom, container);
  } finally {
    Object.assign(globalThis, prev);
    dom.window.close();
  }
}

const site = {
  id: "s1",
  code: "SITE-01",
  name: "North Plant",
  _count: { zones: 2, restrictedAreas: 1 },
} as never;

function findConfirmButton(dom: JSDOM): HTMLButtonElement {
  const buttons = Array.from(
    dom.window.document.body.querySelectorAll("button"),
  ) as HTMLButtonElement[];
  const btn = buttons.find((b) => /Xác nhận xóa|Xóa vĩnh viễn/.test(b.textContent ?? ""));
  assert.ok(btn, "Expected confirm button");
  return btn;
}

describe("DeleteSiteDialog (#83 — SEC-20)", () => {
  it("mặc định gửi force=false; force=true chỉ khi tick và nhập đúng mã công trường", async () => {
    await withDom(async (dom, container) => {
      const calls: Array<[string, string | undefined, boolean | undefined]> = [];
      const client = new QueryClient();
      const root = createRoot(container);

      const render = () =>
        root.render(
          <QueryClientProvider client={client}>
            <LocaleProvider>
              <DeleteSiteDialog
                open={true}
                onOpenChange={() => {}}
                site={site}
                onConfirm={async (id, name, force) => {
                  calls.push([id, name, force]);
                }}
              />
            </LocaleProvider>
          </QueryClientProvider>,
        );

      act(() => render());

      const body = dom.window.document.body;
      assert.match(body.innerHTML, /2 phân khu và 1 vùng hạn chế/);

      // Xóa thông thường → force=false
      await act(async () => {
        findConfirmButton(dom).click();
      });
      assert.deepEqual(calls[0], ["s1", "North Plant", false]);

      // Tick xóa vĩnh viễn → nút bị khóa cho tới khi nhập đúng mã
      const checkbox = body.querySelector('input[type="checkbox"]') as HTMLInputElement;
      assert.ok(checkbox);
      act(() => {
        checkbox.click();
      });
      assert.equal(findConfirmButton(dom).disabled, true);

      const input = body.querySelector('input[aria-label="Mã công trường xác nhận"]') as HTMLInputElement;
      assert.ok(input, "Expected confirm-code input");
      const setter = Object.getOwnPropertyDescriptor(
        dom.window.HTMLInputElement.prototype,
        "value",
      )!.set!;
      // react-dom được nạp trước khi có DOM nên dùng nhánh polyfill cũ (focus + keyup,
      // gọi attachEvent/detachEvent). JSDOM không có hai hàm này → stub rỗng.
      Object.assign(input, { attachEvent: () => {}, detachEvent: () => {} });
      act(() => {
        input.focus();
      });
      act(() => {
        setter.call(input, "site-01");
        input.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
        input.dispatchEvent(new dom.window.KeyboardEvent("keyup", { bubbles: true }));
      });
      assert.equal(findConfirmButton(dom).disabled, false);

      await act(async () => {
        findConfirmButton(dom).click();
      });
      assert.deepEqual(calls[1], ["s1", "North Plant", true]);

      act(() => root.unmount());
    });
  });
});

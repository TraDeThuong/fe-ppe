import "@/hooks/auth/__tests__/setup";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { JSDOM } from "jsdom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LocaleProvider } from "@/providers/locale-provider";
import { DeployModelDialog } from "../deploy-model-dialog";

const candidate = {
  id: "v2",
  modelId: "m1",
  version: "2.0.0",
  framework: "PyTorch",
  metrics: { mAP50: 0.9, latencyMs: 12 },
} as never;

async function clickSubmit(onConfirm: () => Promise<void>) {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "http://localhost:3000",
  });
  const prev = {
    window: globalThis.window,
    document: globalThis.document,
    HTMLElement: globalThis.HTMLElement,
    localStorage: globalThis.localStorage,
    requestAnimationFrame: globalThis.requestAnimationFrame,
    cancelAnimationFrame: globalThis.cancelAnimationFrame,
    IS_REACT_ACT_ENVIRONMENT: (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT,
  };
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

  const openChanges: boolean[] = [];
  const container = dom.window.document.createElement("div");
  dom.window.document.body.appendChild(container);
  const root = createRoot(container);
  try {
    act(() => {
      root.render(
        <QueryClientProvider client={new QueryClient()}>
          <LocaleProvider>
            <DeployModelDialog
              open
              onOpenChange={(open) => openChanges.push(open)}
              candidateVersion={candidate}
              onConfirm={onConfirm}
            />
          </LocaleProvider>
        </QueryClientProvider>,
      );
    });
    const button = Array.from(dom.window.document.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Cập nhật Registry"),
    );
    assert.ok(button, "không tìm thấy nút xác nhận deploy");
    await act(async () => {
      button.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    act(() => root.unmount());
  } finally {
    Object.assign(globalThis, prev);
    dom.window.close();
  }
  return openChanges;
}

describe("DeployModelDialog (#85)", () => {
  it("đóng dialog khi deploy thành công", async () => {
    const changes = await clickSubmit(async () => {});
    assert.deepEqual(changes, [false]);
  });

  it("giữ dialog mở và không ném lỗi ra ngoài khi deploy thất bại", async () => {
    let unhandled = false;
    const onUnhandled = () => {
      unhandled = true;
    };
    process.on("unhandledRejection", onUnhandled);
    try {
      const changes = await clickSubmit(async () => {
        throw new Error("deploy failed");
      });
      await new Promise((resolve) => setTimeout(resolve, 0));
      assert.deepEqual(changes, []);
      assert.equal(unhandled, false);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});

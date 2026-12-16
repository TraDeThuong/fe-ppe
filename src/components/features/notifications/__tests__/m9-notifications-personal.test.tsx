import "@/hooks/auth/__tests__/setup";
import assert from "node:assert/strict";
import React, { act } from "react";
import { describe, it } from "node:test";
import { renderToString } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { JSDOM } from "jsdom";
import { createRoot } from "react-dom/client";

import { AuthContext, type AuthContextValue } from "@/contexts/AuthContext";
import { RealtimeContext } from "@/contexts/RealtimeContext";
import { LocaleProvider } from "@/providers/locale-provider";
import { notificationKeys } from "@/hooks/notifications/notification.query-keys";
import { useMarkAsRead } from "@/hooks/notifications/use-notification-mutations";
import { notificationService } from "@/services/notification.service";
import { ZaloBotChannelCard } from "../zalo-bot-channel-card";
import { NotificationTemplatesTab } from "../notification-templates-tab";
import type { MeDto, ZaloBotStatusDto } from "@/types";

const ADMIN_USER: MeDto = {
  id: "u-admin",
  email: "admin@ppe.local",
  fullName: "Admin User",
  avatarUrl: null,
  phoneNumber: null,
  role: "ADMIN",
  roleId: "r-admin",
  permissions: ["NOTIFICATION_READ", "NOTIFICATION_CREATE", "NOTIFICATION_TEMPLATE_MANAGE"],
  isActive: true,
  twoFactorEnabled: false,
  createdAt: "2026-11-01T00:00:00Z",
};

function renderWithNotifications(
  element: React.ReactElement,
  zaloStatus?: ZaloBotStatusDto,
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity, staleTime: Infinity } },
  });
  if (zaloStatus) {
    queryClient.setQueryData(notificationKeys.zaloStatus(), zaloStatus);
  }
  const authValue: AuthContextValue = {
    user: ADMIN_USER,
    status: "authenticated",
    logout: async () => {},
    setUser: () => {},
  };
  try {
    return renderToString(
      React.createElement(
        QueryClientProvider,
        { client: queryClient },
        React.createElement(
          AuthContext.Provider,
          { value: authValue },
          React.createElement(
            RealtimeContext.Provider,
            { value: { isConnected: true, lastAlert: null } },
            React.createElement(LocaleProvider, null, element),
          ),
        ),
      ),
    );
  } finally {
    queryClient.clear();
  }
}

describe("Mục 9 Notifications & Personal Remediation", () => {
  it("ZaloBotChannelCard renders 'Mở Zalo Bot' link and QR toggle when botUrl is present (not_linked & linked), and hides them when null/empty", () => {
    const botUrl = "https://zalo.me/649037683810544842";
    const baseStatus: ZaloBotStatusDto = {
      botConfigured: true,
      botMode: "polling",
      botAccountName: "PPE Monitor Bot",
      botUrl,
      canJoinGroups: true,
      linked: false,
      binding: null,
    };

    const notLinkedWithUrl = renderWithNotifications(
      React.createElement(ZaloBotChannelCard),
      baseStatus,
    );
    assert.ok(notLinkedWithUrl.includes(`href="${botUrl}"`));
    assert.ok(
      notLinkedWithUrl.includes("Mở Zalo Bot") ||
        notLinkedWithUrl.includes("Open Zalo Bot"),
    );
    assert.ok(notLinkedWithUrl.includes('data-testid="zalo-toggle-qr-btn"'));
    assert.ok(
      notLinkedWithUrl.includes("Mã QR") ||
        notLinkedWithUrl.includes("QR Code"),
    );

    const linkedWithUrl = renderWithNotifications(
      React.createElement(ZaloBotChannelCard),
      {
        ...baseStatus,
        linked: true,
        binding: {
          id: "zb-1",
          userId: "u-admin",
          chatIdMasked: "1234****7890",
          chatType: "PRIVATE",
          displayName: "Zalo Admin",
          linkedAt: "2026-12-15T10:00:00.000Z",
          updatedAt: "2026-12-15T10:00:00.000Z",
        },
      },
    );
    assert.ok(linkedWithUrl.includes(`href="${botUrl}"`));
    assert.ok(linkedWithUrl.includes('data-testid="zalo-toggle-qr-btn"'));
    assert.ok(
      linkedWithUrl.includes("Mã QR") || linkedWithUrl.includes("QR Code"),
    );

    const withoutUrl = renderWithNotifications(
      React.createElement(ZaloBotChannelCard),
      { ...baseStatus, botUrl: null },
    );
    assert.equal(withoutUrl.includes(botUrl), false);
    assert.equal(
      withoutUrl.includes("Mở Zalo Bot") || withoutUrl.includes("Open Zalo Bot"),
      false,
    );

    const withEmptyUrl = renderWithNotifications(
      React.createElement(ZaloBotChannelCard),
      { ...baseStatus, botUrl: "   " },
    );
    assert.equal(
      withEmptyUrl.includes("Mở Zalo Bot") || withEmptyUrl.includes("Open Zalo Bot"),
      false,
    );
  });

  it("NotificationTemplatesTab renders Status column in table mode instead of fake Sound column", () => {
    const html = renderWithNotifications(
      React.createElement(NotificationTemplatesTab, {
        defaultViewMode: "table",
        onEditTemplate: () => {},
      }),
    );

    assert.ok(
      html.includes(">Trạng thái<") || html.includes(">Status<"),
      "Templates table header must include Trạng thái / Status",
    );
    assert.equal(
      html.includes(">Âm thanh<") || html.includes(">Sound<"),
      false,
      "Templates table header must not render fake Âm thanh / Sound column",
    );
  });

  it("useMarkAsRead invalidates unreadCount query key on success", async () => {
    const dom = new JSDOM("<!doctype html><div id='root'></div>");
    const globals = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
    const prevGlobals = {
      window: globals.window,
      document: globals.document,
      IS_REACT_ACT_ENVIRONMENT: globals.IS_REACT_ACT_ENVIRONMENT,
    };
    Object.assign(globals, {
      window: dom.window,
      document: dom.window.document,
      IS_REACT_ACT_ENVIRONMENT: true,
    });

    const originalMarkAsRead = notificationService.markAsRead;
    notificationService.markAsRead = async () => ({} as never);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidatedKeys: unknown[] = [];
    const originalInvalidate = queryClient.invalidateQueries.bind(queryClient);
    queryClient.invalidateQueries = ((filters?: { queryKey?: unknown }) => {
      if (filters?.queryKey) invalidatedKeys.push(filters.queryKey);
      return originalInvalidate(filters as never);
    }) as typeof queryClient.invalidateQueries;

    let mutateAsyncFn: ((id: string) => Promise<unknown>) | null = null;
    function Harness() {
      const m = useMarkAsRead();
      mutateAsyncFn = m.mutateAsync;
      return null;
    }

    const root = createRoot(dom.window.document.getElementById("root")!);
    const authValue: AuthContextValue = {
      user: ADMIN_USER,
      status: "authenticated",
      logout: async () => {},
      setUser: () => {},
    };

    try {
      await act(async () => {
        root.render(
          React.createElement(
            QueryClientProvider,
            { client: queryClient },
            React.createElement(
              AuthContext.Provider,
              { value: authValue },
              React.createElement(Harness),
            ),
          ),
        );
      });

      await act(async () => {
        await mutateAsyncFn?.("notif-123");
      });

      assert.ok(
        invalidatedKeys.some(
          (k) => JSON.stringify(k) === JSON.stringify(notificationKeys.unreadCount()),
        ),
        "useMarkAsRead must invalidate notificationKeys.unreadCount()",
      );
    } finally {
      notificationService.markAsRead = originalMarkAsRead;
      await act(async () => root.unmount());
      queryClient.clear();
      Object.assign(globals, prevGlobals);
      dom.window.close();
    }
  });
});

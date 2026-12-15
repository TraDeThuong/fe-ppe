import "@/hooks/auth/__tests__/setup";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LocaleProvider } from "@/providers/locale-provider";
import type { ServiceHealthItem, SystemHealthReport } from "@/types";
import { SystemHealthMatrix } from "../system-health-matrix";
import { SystemHealthCards } from "../system-health-cards";
import {
  SystemInfoPanel,
  buildOrphanCleanupPayload,
  normalizeCleanupCounts,
} from "../system-info-panel";
import { AuthContext, type AuthContextValue } from "@/contexts/AuthContext";
import {
  countHealthServices,
  filterHealthServices,
  resolveHealthFilter,
} from "../system-health-shared";

function render(element: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <LocaleProvider>{element}</LocaleProvider>
    </QueryClientProvider>,
  );
}

const svc = (over: Partial<ServiceHealthItem>): ServiceHealthItem => ({
  name: "Identity & Core Auth",
  serviceCode: "identity-service",
  port: 9999,
  endpoint: "http://localhost:9999/health",
  type: "SERVICE",
  status: "HEALTHY",
  latencyMs: 12,
  uptime: "1d 2h",
  lastChecked: "2026-11-28T08:00:00.000Z",
  ...over,
});

const SERVICES = [
  svc({}),
  svc({ name: "MinIO S3 Object Storage", serviceCode: "minio-storage", port: 9000, type: "INFRASTRUCTURE", status: "DOWN", latencyMs: 2001, details: { reason: "Failed to fetch" } }),
  svc({ name: "Traefik Reverse Proxy", serviceCode: "traefik-gateway", port: 80, type: "INFRASTRUCTURE" }),
];

const REPORT: SystemHealthReport = {
  overallStatus: "DEGRADED",
  healthyCount: 2,
  totalServices: 3,
  averageLatencyMs: 40,
  checkedAt: "2026-11-28T08:00:00.000Z",
  services: SERVICES,
};

describe("Shared health filters (table & cards)", () => {
  it("counts types and issues", () => {
    assert.deepEqual(countHealthServices(SERVICES), { all: 3, service: 1, infra: 2, issues: 1 });
  });

  it("filters by ISSUES and search together", () => {
    assert.deepEqual(filterHealthServices(SERVICES, "ISSUES", "").map((s) => s.serviceCode), ["minio-storage"]);
    assert.deepEqual(filterHealthServices(SERVICES, "INFRASTRUCTURE", "traefik").map((s) => s.serviceCode), ["traefik-gateway"]);
    assert.deepEqual(filterHealthServices(SERVICES, "ALL", "9999").map((s) => s.serviceCode), ["identity-service"]);
    assert.equal(filterHealthServices(SERVICES, "ISSUES", "identity").length, 0);
  });

  it("falls back to ALL when ISSUES is selected but no issue remains", () => {
    const healthyOnly = countHealthServices([SERVICES[0]]);
    assert.equal(resolveHealthFilter("ISSUES", healthyOnly), "ALL");
    assert.equal(resolveHealthFilter("ISSUES", countHealthServices(SERVICES)), "ISSUES");
  });
});

describe("SystemHealthMatrix (table view)", () => {
  it("offers the ISSUES filter, clickable rows with a fix-guide hint, and no duplicate refresh button", () => {
    const html = render(<SystemHealthMatrix healthReport={REPORT} onRefresh={() => {}} />);
    assert.ok(html.includes("Cần chú ý (1)"));
    assert.ok(html.includes("Xem hướng dẫn xử lý"));
    assert.ok(html.includes("data-clickable"));
    assert.ok(!html.includes("Làm mới"));
  });

  it("applies a filter shared from the parent", () => {
    const html = render(
      <SystemHealthMatrix healthReport={REPORT} onRefresh={() => {}} filter="ISSUES" search="" />,
    );
    assert.ok(html.includes("Lưu trữ đối tượng MinIO S3") || html.includes("MinIO S3 Object Storage"));
    assert.equal(html.includes("traefik-gateway"), false);
  });
});

describe("SystemHealthCards (cards view)", () => {
  it("offers search alongside the ISSUES filter and honours a shared search", () => {
    const html = render(
      <SystemHealthCards healthReport={REPORT} onRefresh={() => {}} filter="ALL" search="traefik" />,
    );
    assert.ok(html.includes('type="search"'));
    assert.ok(html.includes("Cổng định tuyến Traefik") || html.includes("Traefik Reverse Proxy"));
    assert.equal(html.includes("identity-service"), false);
  });
});

describe("SystemInfoPanel & Admin Orphan Media Cleanup", () => {
  const renderWithUser = (role: string, permissions: string[]) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    const authValue: AuthContextValue = {
      status: "authenticated",
      user: {
        id: "u-1",
        email: "user@ppe.local",
        fullName: "Test User",
        role,
        permissions,
        isActive: true,
        twoFactorEnabled: false,
        createdAt: "2026-11-01T00:00:00.000Z",
      } as any,
      logout: async () => {},
      setUser: () => {},
    };
    return renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <AuthContext.Provider value={authValue}>
          <LocaleProvider>
            <SystemInfoPanel healthReport={REPORT} />
          </LocaleProvider>
        </AuthContext.Provider>
      </QueryClientProvider>,
    );
  };

  it("shows Cleanup Orphan Media only for ADMIN with FILE_MANAGE and enforces >=30d soft-delete retention", () => {
    const adminHtml = renderWithUser("ADMIN", ["FILE_MANAGE"]);
    assert.ok(adminHtml.includes('data-testid="admin-orphan-media-cleanup"'));
    assert.ok(adminHtml.includes("Dọn dẹp tệp mồ côi") || adminHtml.includes("Cleanup Orphan Media"));

    const managerHtml = renderWithUser("SAFETY_MANAGER", ["FILE_MANAGE", "SYSTEM_CONFIG_MANAGE"]);
    assert.equal(managerHtml.includes('data-testid="admin-orphan-media-cleanup"'), false);

    assert.deepEqual(buildOrphanCleanupPayload(), {
      unconfirmedMaxAgeHours: 24,
      softDeletedRetentionDays: 30,
    });
    assert.deepEqual(buildOrphanCleanupPayload(12, 7), {
      unconfirmedMaxAgeHours: 12,
      softDeletedRetentionDays: 30,
    });
    assert.deepEqual(
      normalizeCleanupCounts({ unconfirmedCleaned: 4, softDeletedCleaned: 2, cleanedAt: "2026-12-01T00:00:00Z" }),
      { unconfirmedCleaned: 4, softDeletedCleaned: 2, cleanedAt: "2026-12-01T00:00:00Z" },
    );
  });
});

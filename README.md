# fe-ppe — Smart PPE Monitoring Control Plane

**English** | [Tiếng Việt](./README.vi.md)

[![Live Demo](https://img.shields.io/badge/Live_Demo-fe--ppe.vercel.app-0ea5e9?style=flat-square&logo=vercel)](https://fe-ppe.vercel.app)
[![Next.js](https://img.shields.io/badge/Next.js-16_App_Router-000000?style=flat-square&logo=nextdotjs)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![HTTP Observatory](https://img.shields.io/badge/HTTP_Observatory-B%2B_(80%2F100)-22c55e?style=flat-square)](https://developer.mozilla.org/en-US/observatory/analyze?host=fe-ppe.vercel.app)

The web control plane for **Smart PPE Monitoring**, built with **Next.js 16 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS v4**, **TanStack Query/Table**, and **Three.js**. Includes a standalone Design System workspace and full bilingual UI (`vi-VN` / `en-US`).

> Part of the [`smart-ppe-monitoring`](https://github.com/smart-ppe-monitoring) multi-repo platform. See [`smart-ppe-infra`](https://github.com/smart-ppe-monitoring/smart-ppe-infra) for system architecture and [ADRs](https://github.com/smart-ppe-monitoring/smart-ppe-infra/tree/develop/docs/adr).

---

## Key Modules

- **Operations Dashboard:** Real-time safety KPIs, interactive 3D PPE helmet showcase (Three.js), dynamic rule-category breakdown charts, shift trends, and live incident queue.
- **Sites, Zones & Dynamic Safety Rules:** Spatial zone management, 3-tier policy inheritance (`Site -> Zone -> Camera`), `RuleConfigEditorList` driven by `RuleCatalogProvider`, and automatic UI gating by AI `ModelCapability`.
- **Live Camera Studio & ROI Drawer:** MJPEG live AI overlay stream, hot FPS/confidence controls, interactive polygon ROI drawer synced against camera frames/snapshots, and masked RTSP/HLS/`media://` playback.
- **Incidents & Digital Evidence:** Violation triage workflow (True/False Alarm review), private MinIO presigned snapshot viewer, Lightbox inspection, and SHA-256 evidence integrity verification.
- **AI Metrics & Model Governance:** Weighted P95/E2E latency telemetry, model version registry with `supportedClasses[]` / `supportedRuleCodes[]` manifests, and AI Sandbox test runner (`/ai-metrics/test`).
- **Real-Time Notifications:** Server-Sent Events (SSE) inbox & header bell, severity/sound matrix preferences, Zalo Bot linking with QR code, and notification template administration.
- **RBAC & System Administration:** User/Role/Permission matrix (59 permissions), Audit Logs, Maintenance Mode, Scheduled Cron Tasks, Service Health Diagnostics, and Admin Safety Rule Catalog manager (`/system?tab=catalog`).
- **Design System (`:3001`):** Shared tokens (`src/styles/tokens.css`) and reusable UI primitives (`src/components/ui/`) browsable via `design-system/`.

---

## Security Architecture

- **HttpOnly Cookie Session & BFF Proxies:** Tokens are kept out of `localStorage`; Next.js server routes/rewrites proxy API, storage, and AI live stream traffic cleanly.
- **HTTP Security Headers & CSP:** Configured in `next.config.ts`, `src/config/security.ts`, and `proxy.ts` (HSTS, `frame-ancestors`, Referrer-Policy, Content Security Policy — **Grade B+ / 80/100** on MDN HTTP Observatory).
- **Safe Demo Showcase Mode:** Optional read-only demo auto-fill button on `/login`, shown **only** when both `NEXT_PUBLIC_DEMO_EMAIL` and `NEXT_PUBLIC_DEMO_PASSWORD` are configured. Clicking fills the fields while preserving normal login and Cloudflare Turnstile verification.

---

## Getting Started

```bash
# 1. Install dependencies
pnpm install

# 2. Configure local environment
cp .env.example .env.local

# 3. Start main app (:3000) and Design System (:3001)
pnpm dev

# Or run the main app only
pnpm dev:app
```

### Key Environment Variables

See [`.env.example`](./.env.example) for the complete annotated reference:

| Variable | Purpose |
| :--- | :--- |
| `NEXT_PUBLIC_API_BASE_URL` | API Gateway base URL (e.g. `http://localhost:80/api/v1`) |
| `API_PROXY_URL` | Backend origin for Next.js rewrites/BFF (when FE & BE are on different hosts) |
| `NEXT_PUBLIC_STREAM_BASE_URL` | Direct SSE stream base URL (recommended on Vercel to avoid proxy timeouts) |
| `AI_ENGINE_URL` / `NEXT_PUBLIC_AI_ENGINE_URL` | AI Engine endpoints for live MJPEG/snapshots and direct large uploads |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Cloudflare Turnstile site key for auth bot protection |
| `NEXT_PUBLIC_DEMO_EMAIL` / `NEXT_PUBLIC_DEMO_PASSWORD` | Optional read-only demo account auto-fill credentials for `/login` (never use an admin account) |

---

## Quality & Commands

```bash
pnpm typecheck      # next typegen && tsc --noEmit
pnpm test           # Unit & component tests (node --test)
pnpm build          # Production build verification
pnpm start          # Serve production build
```

---

## Related Documentation

- [System Overview & Infrastructure (`smart-ppe-infra`)](https://github.com/smart-ppe-monitoring/smart-ppe-infra)
- [ADR-003: Data-Driven Safety Rule Catalog & 3-Tier Inheritance](https://github.com/smart-ppe-monitoring/smart-ppe-infra/blob/develop/docs/adr/003-data-driven-safety-rule-catalog-and-inheritance.md)
- [ADR-005: Defense-in-Depth Security Hardening](https://github.com/smart-ppe-monitoring/smart-ppe-infra/blob/develop/docs/adr/005-defense-in-depth-security-hardening.md)

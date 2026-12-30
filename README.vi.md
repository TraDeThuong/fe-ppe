# fe-ppe — Giao diện Điều hành Smart PPE Monitoring

[English](./README.md) | **Tiếng Việt**

Giao diện quản trị và giám sát thời gian thực cho nền tảng **Smart PPE Monitoring**, phát triển bằng **Next.js 16 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS v4**, **TanStack Query/Table** và **Three.js**. Hỗ trợ song ngữ đầy đủ (`vi-VN` / `en-US`) kèm ứng dụng **Design System** độc lập (`:3001`).

> Thuộc tổ chức [`smart-ppe-monitoring`](https://github.com/smart-ppe-monitoring). Xem tổng quan hạ tầng tại [`smart-ppe-infra`](https://github.com/smart-ppe-monitoring/smart-ppe-infra) và bộ [ADRs](https://github.com/smart-ppe-monitoring/smart-ppe-infra/tree/develop/docs/adr).

---

## Các Phân hệ Chính

- **Tổng quan (Dashboard):** Thẻ KPI thời gian thực, mô hình nón bảo hộ 3D tương tác (Three.js), biểu đồ phân bổ vi phạm động theo danh mục quy tắc, xu hướng theo ca và hàng đợi sự cố nóng.
- **Công trường, Khu vực & Quy tắc An toàn:** Cấu hình kế thừa 3 tầng (`Site -> Zone -> Camera`), trình biên tập mảng quy tắc `RuleConfigEditorList` dựa trên `RuleCatalogProvider` và tự động khóa/mở theo `ModelCapability`.
- **Camera Studio & Vẽ vùng cấm (ROI):** Phát luồng MJPEG trực tiếp có khung nhận diện AI, chỉnh nóng FPS/ngưỡng tin cậy, vẽ polygon ROI khớp tỷ lệ khung hình thật và phát video an toàn qua `media://`.
- **Sự cố & Bằng chứng số:** Thẩm duyệt True/False Alarm, xem ảnh chụp từ MinIO private qua presigned URL, Lightbox và công cụ kiểm tra toàn vẹn SHA-256 ở `/evidences`.
- **Hiệu năng AI & Quản trị Mô hình:** Theo dõi P95/E2E latency có trọng số, quản lý phiên bản mô hình kèm `supportedClasses[]` / `supportedRuleCodes[]` và trang thử nghiệm Sandbox (`/ai-metrics/test`).
- **Thông báo Thời gian thực:** Hộp thư và chuông SSE, ma trận âm thanh theo mức độ, liên kết Zalo Bot kèm mã QR và quản lý mẫu thông báo.
- **RBAC & Quản trị Hệ thống:** Ma trận 59 quyền hạn, Audit Logs, chế độ bảo trì, tác vụ định kỳ, chẩn đoán sức khỏe dịch vụ và tab quản trị Danh mục Quy tắc (`/system?tab=catalog`).
- **Design System (`:3001`):** Design tokens dùng chung (`src/styles/tokens.css`) và bộ UI primitives (`src/components/ui/`).

---

## Bảo mật Giao diện

- **Cookie HttpOnly & BFF Proxy:** Không lưu JWT nhạy cảm trong `localStorage`; chuyển tiếp an toàn các request API, media và AI stream.
- **HTTP Security Headers & CSP:** Cấu hình tập trung tại `next.config.ts`, `src/config/security.ts` và `proxy.ts` (đạt hạng **B+ / 80/100** trên MDN HTTP Observatory).
- **Nút Tự điền Tài khoản Demo (Chỉ xem):** Hiển thị tùy chọn trên `/login` **chỉ khi** cấu hình đủ `NEXT_PUBLIC_DEMO_EMAIL` và `NEXT_PUBLIC_DEMO_PASSWORD`, giữ nguyên luồng đăng nhập chuẩn và Cloudflare Turnstile.

---

## Khởi chạy Cục bộ

```bash
# 1. Cài đặt dependencies
pnpm install

# 2. Tạo file biến môi trường
cp .env.example .env.local

# 3. Chạy đồng thời app chính (:3000) và Design System (:3001)
pnpm dev

# Hoặc chỉ chạy app chính
pnpm dev:app
```

Xem giải thích chi tiết từng biến môi trường trong [`.env.example`](./.env.example).

---

## Kiểm tra & Build

```bash
pnpm typecheck      # next typegen && tsc --noEmit
pnpm test           # Kiểm thử unit & component (node --test)
pnpm build          # Kiểm tra build production
pnpm start          # Chạy bản production
```

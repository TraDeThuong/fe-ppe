import { notFound } from "next/navigation";

export function generateStaticParams() {
  return [
    { catchAll: ["not-found-placeholder"] },
  ];
}

/**
 * Mọi URL không khớp route nào rơi vào đây. Gọi notFound() (ngoài Suspense, trước khi
 * stream) để Next trả HTTP 404 và hiển thị app/(auth)/not-found.tsx, thay vì render
 * <NotFound /> với HTTP 200 (soft-404).
 */
export default function CatchAllPage(): never {
  notFound();
}

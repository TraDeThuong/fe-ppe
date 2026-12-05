"use client";

import { useIsDesktop } from "@/hooks/use-media-query";
import type { ResolutionAction } from "@/types";

/**
 * Biện pháp xử lý cho form khắc phục (#84). Không có FALSE_POSITIVE: báo nhầm đi theo luồng "Bác bỏ"
 * (REJECT → DISMISSED), không phải "Khắc phục".
 */
export const RESOLUTION_ACTION_OPTIONS: ReadonlyArray<{ value: ResolutionAction; vi: string; en: string }> = [
  { value: "WARNING_ISSUED", vi: "Nhắc nhở / cảnh cáo công nhân", en: "Warning issued to worker" },
  { value: "EQUIPMENT_PROVIDED", vi: "Cấp phát đồ bảo hộ", en: "PPE equipment provided" },
  { value: "SITE_SUSPENSION", vi: "Tạm dừng thi công khu vực", en: "Work area suspended" },
];

export const DEFAULT_RESOLUTION_ACTION: ResolutionAction = "WARNING_ISSUED";

/**
 * Chỉ hiện ô chọn trên desktop. Trên mobile (form của officer giữ tối giản) không gửi trường này,
 * BE tự lấy mặc định WARNING_ISSUED.
 */
export function useResolutionActionVisible(): boolean {
  return useIsDesktop();
}

export function ResolutionActionField({
  value,
  onChange,
  disabled,
  isVietnamese,
}: {
  value: ResolutionAction;
  onChange: (value: ResolutionAction) => void;
  disabled?: boolean;
  isVietnamese: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor="resolution-action" className="text-sm font-medium text-[var(--neu-text-primary)]">
        {isVietnamese ? "Biện pháp xử lý" : "Action taken"}
      </label>
      <select
        id="resolution-action"
        value={value}
        onChange={(e) => onChange(e.target.value as ResolutionAction)}
        disabled={disabled}
        className="w-full rounded-xl border border-[var(--neu-border)] bg-[var(--neu-inset)] px-3.5 py-2.5 text-sm text-[var(--neu-text-primary)] focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
      >
        {RESOLUTION_ACTION_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {isVietnamese ? option.vi : option.en}
          </option>
        ))}
      </select>
    </div>
  );
}

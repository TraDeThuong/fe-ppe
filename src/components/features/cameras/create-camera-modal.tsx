"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Camera, Loader2, Plus, RefreshCw } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useCamerasCatalog } from "@/hooks/cameras";
import { useCan } from "@/hooks/use-can";
import { useSitesCatalog, useSiteZones } from "@/hooks/sites";
import {
  generateUniqueEntityCode,
  isCodeTaken,
  sanitizeManualCode,
} from "@/lib/code-generator";
import { isAdminRole } from "@/lib/roles";
import { useLocale } from "@/providers/locale-provider";
import { hasMaskedCredentials } from "./camera-live-helpers";
import { CameraVideoUploadField } from "./camera-video-upload-field";
import type { CameraSourceType, CreateCameraPayload } from "@/types";

/** Chỗ giữ IP LAN của máy chạy MediaMTX — user phải gõ đè trước khi lưu. */
const WEBCAM_IP_PLACEHOLDER = "<IP-LAN>";
const WEBCAM_RTSP_TEMPLATE = `rtsp://${WEBCAM_IP_PLACEHOLDER}:8554/webcam`;

export interface CreateCameraModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (payload: CreateCameraPayload) => Promise<void>;
  loading?: boolean;
  defaultSiteId?: string;
  defaultZoneId?: string;
}

export function CreateCameraModal({
  open,
  onOpenChange,
  onSubmit,
  loading = false,
  defaultSiteId,
  defaultZoneId,
}: CreateCameraModalProps) {
  const { t, locale } = useLocale();
  const isVietnamese = locale === "vi-VN";
  const formId = useId();
  const { user } = useAuth();
  const isAdmin = isAdminRole(user?.role);
  const can = useCan();
  const canReadSites = can("PPE_SITE_READ");
  const canReadZones = can("PPE_ZONE_READ");
  const canReadCameras = can("PPE_CAMERA_READ");

  // Chỉ tải danh sách site khi modal mở và có quyền PPE_SITE_READ
  const { data: sitesData, isLoading: sitesLoading } = useSitesCatalog({
    enabled: open && canReadSites,
  });
  const sites = sitesData ?? [];

  // Tải danh sách mã camera hiện có để đảm bảo mã tự sinh hoặc nhập tay không bị trùng
  const { data: camerasCatalog } = useCamerasCatalog({
    enabled: open && canReadCameras,
  });
  const existingCameraCodes = useMemo(
    () => (camerasCatalog ?? []).map((c) => c.code),
    [camerasCatalog],
  );

  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [isCodeManual, setIsCodeManual] = useState(false);
  const [siteId, setSiteId] = useState(defaultSiteId || "");
  const [zoneId, setZoneId] = useState(defaultZoneId || "");
  const [sourceType, setSourceType] = useState<CameraSourceType>("RTSP");
  const [streamUrl, setStreamUrl] = useState("");
  const streamUrlInputRef = useRef<HTMLInputElement>(null);
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [videoUploading, setVideoUploading] = useState(false);
  const [demoMode, setDemoMode] = useState(false);

  const { data: zones = [] } = useSiteZones(
    siteId,
    open && Boolean(siteId) && canReadZones,
  );

  // Chỉ khởi tạo giá trị mặc định khi mở modal (không đặt siteId trong deps để tránh tự snap back)
  // Đặt lại chế độ trình diễn về mặc định tắt mỗi khi đóng/mở modal
  useEffect(() => {
    if (!open) {
      setDemoMode(false);
      return;
    }
    setError(null);
    if (defaultSiteId) {
      setSiteId(defaultSiteId);
      setZoneId(defaultZoneId || "");
    } else if (sites.length > 0) {
      setSiteId((prev) => prev || sites[0].id);
    }
    setCode((prev) => {
      if (prev.trim() && !isCodeTaken(prev, existingCameraCodes)) return prev;
      return generateUniqueEntityCode({
        prefix: "CAM",
        nameHint: name,
        existingCodes: existingCameraCodes,
      });
    });
  }, [open, defaultSiteId, defaultZoneId, sites, existingCameraCodes]);

  const handleRandomizeCode = (customHint?: string) => {
    const nextCode = generateUniqueEntityCode({
      prefix: "CAM",
      nameHint: customHint !== undefined ? customHint : name,
      existingCodes: [...existingCameraCodes, code],
    });
    setCode(nextCode);
    setIsCodeManual(false);
    setError(null);
  };

  const handleNameChange = (nextName: string) => {
    setName(nextName);
    if (!isCodeManual) {
      setCode(
        generateUniqueEntityCode({
          prefix: "CAM",
          nameHint: nextName,
          existingCodes: existingCameraCodes,
        }),
      );
    }
  };

  const isDuplicateCode = useMemo(
    () => Boolean(code.trim()) && isCodeTaken(code, existingCameraCodes),
    [code, existingCameraCodes],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError(isVietnamese ? "Vui lòng nhập tên camera." : "Please enter camera name.");
      return;
    }

    const sanitizedManual = sanitizeManualCode(code, "standard");
    const formattedCode =
      sanitizedManual.length >= 2
        ? sanitizedManual
        : generateUniqueEntityCode({
            prefix: "CAM",
            nameHint: name,
            existingCodes: existingCameraCodes,
          });

    if (isCodeTaken(formattedCode, existingCameraCodes)) {
      setError(
        isVietnamese
          ? `Mã camera "${formattedCode}" đã tồn tại trong danh sách. Vui lòng nhập mã khác hoặc bấm nút Random mã mới.`
          : `Camera code "${formattedCode}" already exists. Please enter another code or click Randomize.`,
      );
      return;
    }

    if (!streamUrl.trim()) {
      setError(isVietnamese ? "Vui lòng nhập địa chỉ URL luồng video." : "Please enter video stream URL.");
      return;
    }

    if (hasMaskedCredentials(streamUrl)) {
      setError(
        isVietnamese
          ? "Địa chỉ URL không được chứa mật khẩu che giấu (***). Vui lòng nhập mật khẩu thực tế."
          : "Stream URL cannot contain masked credentials (***). Please enter the actual password.",
      );
      return;
    }

    if (videoUploading) {
      setError(isVietnamese ? "Vui lòng chờ tải video xong." : "Please wait for the video upload to finish.");
      return;
    }

    if (streamUrl.includes(WEBCAM_IP_PLACEHOLDER)) {
      setError(
        isVietnamese
          ? `Vui lòng thay ${WEBCAM_IP_PLACEHOLDER} bằng IP LAN của máy chạy MediaMTX (vd 192.168.1.193).`
          : `Please replace ${WEBCAM_IP_PLACEHOLDER} with the LAN IP of the machine running MediaMTX (e.g. 192.168.1.193).`,
      );
      return;
    }

    const finalSiteId = siteId || defaultSiteId || (sites.length > 0 ? sites[0].id : "");
    if (!finalSiteId) {
      setError(
        isVietnamese
          ? "Vui lòng tạo hoặc chọn công trường hợp lệ trước khi thêm camera."
          : "Please select or create a valid site before adding a camera.",
      );
      return;
    }

    try {
      await onSubmit({
        name: name.trim(),
        code: formattedCode,
        siteId: finalSiteId,
        zoneId: zoneId.trim() ? zoneId.trim() : null,
        sourceType,
        streamUrl: streamUrl.trim(),
        status: "ONLINE",
        location: location.trim() || undefined,
        description: description.trim() || undefined,
      });

      setName("");
      setCode("");
      setIsCodeManual(false);
      setStreamUrl("");
      setLocation("");
      setDescription("");
      onOpenChange(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : (isVietnamese ? "Đã có lỗi xảy ra khi tạo camera" : "An error occurred while creating the camera");
      setError(msg);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={t("cameras.modals.createTitle")}
      description={t("cameras.modals.createDesc")}
      icon={<Camera className="h-5 w-5 text-primary" />}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs text-danger">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* Camera Name */}
          <div className="space-y-1.5">
            <label
              htmlFor={`${formId}-name`}
              className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              {isVietnamese ? "Tên Camera" : "Camera Name"} <span className="text-danger">*</span>
            </label>
            <input
              id={`${formId}-name`}
              name="name"
              type="text"
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder={isVietnamese ? "VD: Camera Giàn Giáo Tầng 5" : "e.g., 5th Floor Scaffolding Camera"}
              className="w-full rounded-xl border border-border/50 bg-background/50 px-3.5 py-2.5 text-xs shadow-nm-inset focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              disabled={loading}
              required
            />
          </div>

          {/* Camera Code */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor={`${formId}-code`}
                className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
              >
                {isVietnamese ? "Mã Camera" : "Camera Code"}
              </label>
              <button
                type="button"
                onClick={() => handleRandomizeCode()}
                disabled={loading}
                className="inline-flex items-center gap-1 rounded-lg border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary hover:bg-primary/20 transition disabled:opacity-50"
                title={
                  isVietnamese
                    ? "Tự động tạo mã camera ngẫu nhiên không trùng"
                    : "Generate a unique random camera code"
                }
              >
                <RefreshCw className="h-3 w-3" />
                <span>{isVietnamese ? "Random mã" : "Randomize"}</span>
              </button>
            </div>
            <input
              id={`${formId}-code`}
              name="code"
              type="text"
              value={code}
              onChange={(e) => {
                const nextVal = e.target.value;
                setCode(nextVal);
                setIsCodeManual(Boolean(nextVal.trim()));
                if (error) setError(null);
              }}
              placeholder={
                isVietnamese
                  ? "Tự động sinh nếu bỏ trống (VD: CAM-7K2M)"
                  : "Auto-generated if left blank (e.g., CAM-7K2M)"
              }
              className={`w-full rounded-xl border bg-background/50 px-3.5 py-2.5 font-mono text-xs uppercase shadow-nm-inset focus:outline-none focus:ring-1 ${
                isDuplicateCode
                  ? "border-danger text-danger focus:border-danger focus:ring-danger"
                  : "border-border/50 focus:border-primary focus:ring-primary"
              }`}
              disabled={loading}
            />
            {isDuplicateCode && (
              <p className="text-[11px] font-medium text-danger">
                {isVietnamese
                  ? "Mã này đã tồn tại trong danh sách camera. Bấm 'Random mã' để đổi mã mới."
                  : "This camera code already exists. Click 'Randomize' to generate a unique code."}
              </p>
            )}
          </div>
        </div>

        {/* Site and Zone Selection */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* Site Selection */}
          <div className="space-y-1.5">
            <label
              htmlFor={`${formId}-site`}
              className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              {isVietnamese ? "Công trường" : "Site"} <span className="text-danger">*</span>
            </label>
            <select
              id={`${formId}-site`}
              name="siteId"
              value={siteId}
              onChange={(e) => {
                setSiteId(e.target.value);
                setZoneId("");
              }}
              className="w-full rounded-xl border border-border/50 bg-background/50 px-3.5 py-2.5 text-xs shadow-nm-inset focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-60"
              disabled={
                loading ||
                sitesLoading ||
                (sites.length === 0 && !defaultSiteId)
              }
              required
            >
              {sites.length === 0 ? (
                defaultSiteId ? (
                  <option value={defaultSiteId}>{defaultSiteId}</option>
                ) : !canReadSites ? (
                  <option value="">
                    {isVietnamese
                      ? "-- Không có quyền đọc danh sách công trường --"
                      : "-- No permission to read sites --"}
                  </option>
                ) : sitesLoading ? (
                  <option value="">
                    {isVietnamese
                      ? "Đang tải danh sách công trường..."
                      : "Loading sites..."}
                  </option>
                ) : (
                  <option value="">
                    {isVietnamese
                      ? "-- Chưa có công trường khả dụng --"
                      : "-- No sites available --"}
                  </option>
                )
              ) : (
                <>
                  {!siteId && (
                    <option value="" disabled>
                      {isVietnamese ? "-- Chọn công trường --" : "-- Select a site --"}
                    </option>
                  )}
                  {sites.map((site) => (
                    <option key={site.id} value={site.id}>
                      {site.name} ({site.code})
                    </option>
                  ))}
                </>
              )}
            </select>
          </div>

          {/* Zone Selection */}
          <div className="space-y-1.5">
            <label
              htmlFor={`${formId}-zone`}
              className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              {isVietnamese ? "Phân khu" : "Zone"}
            </label>
            <select
              id={`${formId}-zone`}
              name="zoneId"
              value={zoneId}
              onChange={(e) => setZoneId(e.target.value)}
              className="w-full rounded-xl border border-border/50 bg-background/50 px-3.5 py-2.5 text-xs shadow-nm-inset focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              disabled={loading || zones.length === 0}
            >
              <option value="">{isVietnamese ? "-- Toàn công trường --" : "-- Entire Site --"}</option>
              {zones.map((zone) => (
                <option key={zone.id} value={zone.id}>
                  {zone.name} ({zone.code})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* Source Type */}
          <div className="space-y-1.5">
            <label
              htmlFor={`${formId}-source-type`}
              className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              {isVietnamese ? "Giao thức luồng" : "Stream Protocol"}
            </label>
            <select
              id={`${formId}-source-type`}
              name="sourceType"
              value={sourceType}
              onChange={(e) => setSourceType(e.target.value as CameraSourceType)}
              className="w-full rounded-xl border border-border/50 bg-background/50 px-3.5 py-2.5 text-xs shadow-nm-inset focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              disabled={loading}
            >
              <option value="RTSP">RTSP</option>
              <option value="HLS">HLS</option>
              <option value="HTTP">HTTP</option>
              <option value="FILE">{isVietnamese ? "Tệp video MP4" : "FILE (Video MP4)"}</option>
            </select>
          </div>

          {/* Location */}
          <div className="space-y-1.5">
            <label
              htmlFor={`${formId}-location`}
              className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              {isVietnamese ? "Vị trí lắp đặt" : "Physical Location / Floor"}
            </label>
            <input
              id={`${formId}-location`}
              name="location"
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder={isVietnamese ? "VD: Cổng vào khu vực giàn giáo phía Bắc" : "e.g., North scaffolding entrance gate"}
              className="w-full rounded-xl border border-border/50 bg-background/50 px-3.5 py-2.5 text-xs shadow-nm-inset focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              disabled={loading}
            />
          </div>
        </div>

        {/* Stream URL */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <label
              htmlFor={`${formId}-stream-url`}
              className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              {isVietnamese ? "Địa chỉ URL luồng video" : "Stream URL Endpoint"} <span className="text-danger">*</span>
            </label>
            <span className="text-[11px] text-muted-foreground/80">
              {isVietnamese ? "Hỗ trợ RTSP, HLS, HTTP, Tệp video" : "Supports RTSP, HLS, HTTP, Video File"}
            </span>
          </div>
          <input
            id={`${formId}-stream-url`}
            name="streamUrl"
            ref={streamUrlInputRef}
            type="text"
            value={streamUrl}
            onChange={(e) => setStreamUrl(e.target.value)}
            placeholder={isVietnamese ? "rtsp://admin:pass@192.168.1.100:554/stream1 hoặc https://..." : "rtsp://admin:pass@192.168.1.100:554/stream1 or https://..."}
            className="w-full rounded-xl border border-border/50 bg-background/50 px-3.5 py-2.5 font-mono text-xs shadow-nm-inset focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            disabled={loading}
            required
          />

          {/* Admin-only Demo / Test mode toggle + Quick presets */}
          {isAdmin && (
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between rounded-xl border border-border/40 bg-background/40 px-3 py-1.5">
                <span className="text-[11px] font-medium text-muted-foreground">
                  {isVietnamese ? "Chế độ Trình diễn / Kiểm thử" : "Demo / Test Mode"}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={demoMode}
                  aria-label={isVietnamese ? "Chế độ Trình diễn / Kiểm thử" : "Demo / Test Mode"}
                  onClick={() => setDemoMode((prev) => !prev)}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                    demoMode ? "bg-primary" : "bg-foreground/20"
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-background shadow transition-transform ${
                      demoMode ? "translate-x-4" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              {demoMode && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] text-muted-foreground">
                    {isVietnamese ? "Nguồn mẫu nhanh:" : "Quick test presets:"}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setStreamUrl("https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4");
                      setSourceType("FILE");
                      const nextName = name.trim() || (isVietnamese ? "Camera Giàn Giáo Thử nghiệm" : "Scaffolding Test Camera");
                      if (!name.trim()) setName(nextName);
                      if (!isCodeManual || !code.trim() || isCodeTaken(code, existingCameraCodes)) {
                        handleRandomizeCode("TEST-MP4");
                      }
                    }}
                    className="rounded-lg border border-border/50 bg-surface px-2 py-0.5 text-[10px] text-foreground/80 hover:bg-surface-elevated transition"
                  >
                    {isVietnamese ? "Mẫu HTTPS MP4" : "Sample HTTPS MP4"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStreamUrl("https://www.youtube.com/watch?v=1-iS7LArMPA");
                      setSourceType("HTTP");
                      const nextName = name.trim() || (isVietnamese ? "Camera Công Trường YouTube" : "Construction Site YouTube Live");
                      if (!name.trim()) setName(nextName);
                      if (!isCodeManual || !code.trim() || isCodeTaken(code, existingCameraCodes)) {
                        handleRandomizeCode("YOUTUBE");
                      }
                    }}
                    className="rounded-lg border border-border/50 bg-surface px-2 py-0.5 text-[10px] text-foreground/80 hover:bg-surface-elevated transition"
                  >
                    YouTube Live
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStreamUrl("rtsp://admin:Pass1234@192.168.1.100:554/stream1");
                      setSourceType("RTSP");
                      const nextName = name.trim() || (isVietnamese ? "Camera Cổng Chính RTSP" : "Main Gate RTSP Camera");
                      if (!name.trim()) setName(nextName);
                      if (!isCodeManual || !code.trim() || isCodeTaken(code, existingCameraCodes)) {
                        handleRandomizeCode("RTSP");
                      }
                    }}
                    className="rounded-lg border border-border/50 bg-surface px-2 py-0.5 text-[10px] text-foreground/80 hover:bg-surface-elevated transition"
                  >
                    {isVietnamese ? "Luồng RTSP mẫu" : "Sample RTSP Stream"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStreamUrl(WEBCAM_RTSP_TEMPLATE);
                      setSourceType("RTSP");
                      const nextName = name.trim() || (isVietnamese ? "Webcam máy tính" : "Laptop webcam");
                      if (!name.trim()) setName(nextName);
                      if (!isCodeManual || !code.trim() || isCodeTaken(code, existingCameraCodes)) {
                        handleRandomizeCode("WEBCAM");
                      }
                      // Bôi đen sẵn <IP-LAN> để gõ đè IP ngay
                      requestAnimationFrame(() => {
                        const input = streamUrlInputRef.current;
                        if (!input) return;
                        const start = WEBCAM_RTSP_TEMPLATE.indexOf(WEBCAM_IP_PLACEHOLDER);
                        input.focus();
                        input.setSelectionRange(start, start + WEBCAM_IP_PLACEHOLDER.length);
                      });
                    }}
                    className="rounded-lg border border-border/50 bg-surface px-2 py-0.5 text-[10px] text-foreground/80 hover:bg-surface-elevated transition"
                  >
                    {isVietnamese ? "Thử bằng webcam" : "Test with webcam"}
                  </button>
                </div>
              )}
            </div>
          )}
          <CameraVideoUploadField
            siteId={siteId || defaultSiteId}
            isVietnamese={isVietnamese}
            disabled={loading}
            currentStreamUrl={streamUrl}
            onBusyChange={setVideoUploading}
            onUploaded={(url) => {
              setStreamUrl(url);
              setSourceType("FILE");
              setError(null);
              if (!name.trim()) setName(isVietnamese ? "Camera video tải lên" : "Uploaded video camera");
              if (!isCodeManual || !code.trim() || isCodeTaken(code, existingCameraCodes)) {
                handleRandomizeCode("VIDEO");
              }
            }}
            onSelectExistingUrl={(url) => {
              setStreamUrl(url);
              setSourceType("FILE");
              setError(null);
            }}
            onDeletedMatchingUrl={() => {
              setStreamUrl("");
            }}
          />
          {streamUrl.includes(":8554/webcam") && (
            <p className="text-[10px] leading-relaxed text-muted-foreground">
              {isVietnamese
                ? "Cần chạy MediaMTX + ffmpeg trên máy có webcam. Thay <IP-LAN> bằng IP LAN (lệnh: ipconfig getifaddr en0). Không dùng localhost."
                : "Run MediaMTX + ffmpeg on the machine with the webcam. Replace <IP-LAN> with its LAN IP (ipconfig getifaddr en0). Do not use localhost."}
            </p>
          )}
        </div>

        {/* Description */}
        <div className="space-y-1.5">
          <label
            htmlFor={`${formId}-description`}
            className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
          >
            {isVietnamese ? "Mô tả / Ghi chú kỹ thuật" : "Technical Notes & Description"}
          </label>
          <textarea
            id={`${formId}-description`}
            name="description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={isVietnamese ? "Ghi chú về góc quay camera, phần cứng, thông số kết nối..." : "Notes on camera angle, hardware, connectivity..."}
            rows={2}
            className="w-full resize-none rounded-xl border border-border/50 bg-background/50 px-3.5 py-2.5 text-xs shadow-nm-inset focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            disabled={loading}
          />
        </div>

        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 sm:gap-3 pt-4">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={loading}
          >
            {t("common.cancel")}
          </Button>

          <Button
            type="submit"
            variant="primary"
            disabled={
              loading ||
              videoUploading ||
              sitesLoading ||
              (!siteId && !defaultSiteId && sites.length === 0)
            }
            className="flex items-center gap-2"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            <span>{isVietnamese ? "Thêm Camera" : "Add Camera"}</span>
          </Button>
        </div>
      </form>
    </Modal>
  );
}

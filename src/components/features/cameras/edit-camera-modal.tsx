"use client";

import { useEffect, useId, useState } from "react";
import { Camera, Edit2, Loader2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useCan } from "@/hooks/use-can";
import { useSitesCatalog, useSiteZones } from "@/hooks/sites";
import { isAdminRole } from "@/lib/roles";
import { useLocale } from "@/providers/locale-provider";
import {
  hasMaskedCredentials,
  resolveEditedStreamUrl,
} from "./camera-live-helpers";
import { CameraVideoUploadField } from "./camera-video-upload-field";
import type { CameraItem, CameraSourceType, CameraStatus, UpdateCameraPayload } from "@/types";

export interface EditCameraModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  camera: CameraItem | null;
  onSubmit: (id: string, payload: UpdateCameraPayload) => Promise<void>;
  loading?: boolean;
}

export function EditCameraModal({
  open,
  onOpenChange,
  camera,
  onSubmit,
  loading = false,
}: EditCameraModalProps) {
  const { t, locale } = useLocale();
  const isVietnamese = locale === "vi-VN";
  const formId = useId();
  const { user } = useAuth();
  const isAdmin = isAdminRole(user?.role);
  const can = useCan();
  const canReadSites = can("PPE_SITE_READ");
  const canReadZones = can("PPE_ZONE_READ");

  const { data: sitesData } = useSitesCatalog({
    enabled: open && canReadSites,
  });
  const sites = sitesData ?? [];

  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [siteId, setSiteId] = useState("");
  const [zoneId, setZoneId] = useState("");
  const [sourceType, setSourceType] = useState<CameraSourceType>("RTSP");
  const [status, setStatus] = useState<CameraStatus>("ONLINE");
  const [streamUrl, setStreamUrl] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [videoUploading, setVideoUploading] = useState(false);
  const [demoMode, setDemoMode] = useState(false);

  const { data: zones = [] } = useSiteZones(
    siteId,
    open && Boolean(siteId) && canReadZones,
  );

  useEffect(() => {
    if (!open) {
      setDemoMode(false);
      return;
    }
    if (camera) {
      setName(camera.name);
      setCode(camera.code);
      setSiteId(camera.siteId || "");
      setZoneId(camera.zoneId || "");
      const validSources: CameraSourceType[] = ["RTSP", "HLS", "HTTP", "FILE"];
      setSourceType(
        validSources.includes(camera.sourceType as CameraSourceType)
          ? (camera.sourceType as CameraSourceType)
          : "RTSP",
      );
      setStatus(camera.status);
      setStreamUrl(camera.streamUrl || "");
      setLocation(camera.location || "");
      setDescription(camera.description || "");
      setError(null);
    }
  }, [open, camera]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!camera) return;
    setError(null);
    if (videoUploading) {
      setError(isVietnamese ? "Vui lòng chờ tải video xong." : "Please wait for the video upload to finish.");
      return;
    }

    if (!name.trim()) {
      setError(isVietnamese ? "Vui lòng nhập tên camera." : "Please enter camera name.");
      return;
    }

    const streamResolution = resolveEditedStreamUrl(streamUrl, camera.streamUrl);
    if (!streamResolution.ok) {
      if (streamResolution.errorCode === "MASKED_PASSWORD_CHANGED") {
        setError(
          isVietnamese
            ? "Địa chỉ URL vẫn đang chứa mật khẩu che giấu (***). Vui lòng nhập mật khẩu thực tế khi thay đổi URL stream."
            : "Stream URL still contains masked credentials (***). Please enter the actual password when changing the stream URL.",
        );
      } else {
        setError(
          isVietnamese
            ? "Vui lòng nhập địa chỉ URL luồng video (hoặc giữ nguyên URL hiện tại)."
            : "Please enter a valid video stream URL (or keep the current URL).",
        );
      }
      return;
    }

    try {
      await onSubmit(camera.id, {
        name: name.trim(),
        code: code.trim().toUpperCase() || undefined,
        zoneId: zoneId.trim() ? zoneId.trim() : null,
        sourceType,
        status,
        ...(streamResolution.streamUrl !== undefined
          ? { streamUrl: streamResolution.streamUrl }
          : {}),
        location: location.trim() || null,
        description: description.trim() || null,
      });

      onOpenChange(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : (isVietnamese ? "Đã có lỗi xảy ra khi cập nhật camera" : "An error occurred while updating the camera");
      setError(msg);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={t("cameras.modals.editTitle")}
      description={t("cameras.modals.editDesc")}
      icon={<Edit2 className="h-5 w-5 text-primary" />}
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
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-border/50 bg-background/50 px-3.5 py-2.5 text-xs shadow-nm-inset focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              disabled={loading}
              required
            />
          </div>

          {/* Camera Code */}
          <div className="space-y-1.5">
            <label
              htmlFor={`${formId}-code`}
              className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              {isVietnamese ? "Mã Camera" : "Camera Code"}
            </label>
            <input
              id={`${formId}-code`}
              name="code"
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="w-full rounded-xl border border-border/50 bg-background/50 px-3.5 py-2.5 font-mono text-xs uppercase shadow-nm-inset focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              disabled={loading}
            />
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
              disabled
              required
            >
              {sites.length === 0 || !sites.some((s) => s.id === siteId) ? (
                <option value={camera?.siteId || ""}>
                  {camera?.siteName ||
                    camera?.siteId ||
                    (isVietnamese ? "-- Chưa gán công trường --" : "-- Unassigned site --")}
                </option>
              ) : (
                sites.map((site) => (
                  <option key={site.id} value={site.id}>
                    {site.name} ({site.code})
                  </option>
                ))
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
              {zoneId && !zones.some((zone) => zone.id === zoneId) && (
                <option value={zoneId}>
                  {camera?.zoneName || zoneId}
                </option>
              )}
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

          {/* Status */}
          <div className="space-y-1.5">
            <label
              htmlFor={`${formId}-status`}
              className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              {isVietnamese ? "Trạng thái vận hành" : "Operational Status"}
            </label>
            <select
              id={`${formId}-status`}
              name="status"
              value={status}
              onChange={(e) => setStatus(e.target.value as CameraStatus)}
              className="w-full rounded-xl border border-border/50 bg-background/50 px-3.5 py-2.5 text-xs shadow-nm-inset focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              disabled={loading}
            >
              <option value="ONLINE">{isVietnamese ? "Trực tuyến" : "Online"}</option>
              <option value="OFFLINE">{isVietnamese ? "Ngoại tuyến" : "Offline"}</option>
              <option value="CONNECTING">{isVietnamese ? "Đang kết nối" : "Connecting"}</option>
              <option value="DEGRADED">{isVietnamese ? "Suy giảm" : "Degraded"}</option>
              <option value="MAINTENANCE">{isVietnamese ? "Bảo trì" : "Maintenance"}</option>
              <option value="ERROR">{isVietnamese ? "Lỗi tín hiệu" : "Signal Error"}</option>
            </select>
          </div>
        </div>

        {/* Stream URL */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor={`${formId}-stream-url`}
              className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              {isVietnamese ? "Địa chỉ URL luồng video" : "Stream URL Endpoint"}
            </label>
            <span className="text-[11px] text-muted-foreground/80">
              {isVietnamese ? "Hỗ trợ RTSP, HLS, HTTP, Tệp video" : "Supports RTSP, HLS, HTTP, Video File"}
            </span>
          </div>
          <input
            id={`${formId}-stream-url`}
            name="streamUrl"
            type="text"
            value={streamUrl}
            onChange={(e) => {
              setStreamUrl(e.target.value);
              if (error) setError(null);
            }}
            className="w-full rounded-xl border border-border/50 bg-background/50 px-3.5 py-2.5 font-mono text-xs shadow-nm-inset focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            disabled={loading}
          />
          {hasMaskedCredentials(streamUrl) &&
            streamUrl.trim() === (camera?.streamUrl ?? "").trim() && (
              <p className="text-[11px] text-muted-foreground">
                {isVietnamese
                  ? "Mật khẩu RTSP đang được ẩn bảo mật. Giữ nguyên ô này nếu bạn chỉ đổi thông tin mô tả."
                  : "RTSP password is masked. Leave unchanged if only updating camera metadata."}
              </p>
            )}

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
                      if (error) setError(null);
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
                      if (error) setError(null);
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
                      if (error) setError(null);
                    }}
                    className="rounded-lg border border-border/50 bg-surface px-2 py-0.5 text-[10px] text-foreground/80 hover:bg-surface-elevated transition"
                  >
                    {isVietnamese ? "Luồng RTSP mẫu" : "Sample RTSP Stream"}
                  </button>
                </div>
              )}
            </div>
          )}
          <CameraVideoUploadField
            siteId={siteId || camera?.siteId}
            isVietnamese={isVietnamese}
            disabled={loading}
            currentStreamUrl={streamUrl}
            onBusyChange={setVideoUploading}
            onUploaded={(url) => {
              setStreamUrl(url);
              setSourceType("FILE");
              setError(null);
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
            className="w-full rounded-xl border border-border/50 bg-background/50 px-3.5 py-2.5 text-xs shadow-nm-inset focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            disabled={loading}
          />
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
            rows={2}
            className="w-full resize-none rounded-xl border border-border/50 bg-background/50 px-3.5 py-2.5 text-xs shadow-nm-inset focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            disabled={loading}
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-4">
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
            disabled={loading || videoUploading}
            className="flex items-center gap-2"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Camera className="h-4 w-4" />
            )}
            <span>{isVietnamese ? "Lưu thay đổi" : "Save Changes"}</span>
          </Button>
        </div>
      </form>
    </Modal>
  );
}

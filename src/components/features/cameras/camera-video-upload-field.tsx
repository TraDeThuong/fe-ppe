"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Film,
  Loader2,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useCan } from "@/hooks/use-can";
import { toast } from "@/lib/toast";
import type { MediaFileItemDto } from "@/types";
import {
  canDeleteCameraVideos,
  canListCameraVideos,
  deleteCameraVideo,
  doesDeletedVideoMatchUrl,
  listCameraVideos,
  uploadCameraVideo,
} from "./camera-video-upload";

type UploadState =
  | { kind: "idle" }
  | { kind: "uploading"; percent: number; fileName: string }
  | { kind: "verifying"; fileName: string }
  | { kind: "ready"; fileName: string }
  | { kind: "not_public"; fileName: string }
  | { kind: "error"; message: string };

interface CameraVideoUploadFieldProps {
  siteId?: string;
  isVietnamese: boolean;
  disabled?: boolean;
  currentStreamUrl?: string;
  /** Link HTTPS công khai đã kiểm tra mở được → điền vào ô URL của camera. */
  onUploaded: (url: string) => void;
  onSelectExistingUrl?: (url: string) => void;
  onDeletedMatchingUrl?: (deletedUrl: string) => void;
  onBusyChange?: (busy: boolean) => void;
}

/**
 * Nút "Tải video .mp4" trong modal Tạo/Sửa camera: upload lên kho file, lấy link công khai
 * và chỉ điền vào ô URL khi link mở được không cần đăng nhập (AI Engine mới đọc được).
 * Hỗ trợ liệt kê và xóa video `.mp4` đã tải lên trong thư mục `camera-videos`.
 */
export function CameraVideoUploadField({
  siteId,
  isVietnamese,
  disabled = false,
  currentStreamUrl,
  onUploaded,
  onSelectExistingUrl,
  onDeletedMatchingUrl,
  onBusyChange,
}: CameraVideoUploadFieldProps) {
  const can = useCan();
  const canListVideos = canListCameraVideos(can);
  const canDeleteVideos = canDeleteCameraVideos(can);

  const inputRef = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<UploadState>({ kind: "idle" });
  const busy = state.kind === "uploading" || state.kind === "verifying";

  const [listOpen, setListOpen] = useState(false);
  const [videos, setVideos] = useState<MediaFileItemDto[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MediaFileItemDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchVideos = useCallback(async () => {
    if (!canListVideos) return;
    setLoadingList(true);
    setListError(null);
    try {
      const items = await listCameraVideos();
      setVideos(items);
    } catch (err) {
      setListError(
        err instanceof Error && err.message
          ? err.message
          : isVietnamese
            ? "Không tải được danh sách video."
            : "Unable to load uploaded videos.",
      );
    } finally {
      setLoadingList(false);
    }
  }, [canListVideos, isVietnamese]);

  useEffect(() => {
    if (listOpen && canListVideos) {
      void fetchVideos();
    }
  }, [listOpen, canListVideos, fetchVideos]);

  const handleFile = async (file: File) => {
    onBusyChange?.(true);
    setState({ kind: "uploading", percent: 0, fileName: file.name });
    try {
      const result = await uploadCameraVideo(file, {
        siteId,
        isVietnamese,
        onProgress: (percent) => {
          setState(
            percent >= 100
              ? { kind: "verifying", fileName: file.name }
              : { kind: "uploading", percent, fileName: file.name },
          );
        },
      });
      if (result.status === "ready") {
        onUploaded(result.url);
        setState({ kind: "ready", fileName: file.name });
      } else {
        setState({ kind: "not_public", fileName: file.name });
      }
      if (canListVideos && listOpen) {
        void fetchVideos();
      }
    } catch (error) {
      setState({
        kind: "error",
        message:
          error instanceof Error && error.message
            ? error.message
            : isVietnamese
              ? "Tải video thất bại. Vui lòng thử lại."
              : "Video upload failed. Please try again.",
      });
    } finally {
      onBusyChange?.(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await deleteCameraVideo(deleteTarget.id);
      setVideos((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      if (doesDeletedVideoMatchUrl(currentStreamUrl, deleteTarget)) {
        onDeletedMatchingUrl?.(deleteTarget.url || "");
      }
      toast.success(
        isVietnamese
          ? `Đã xóa video "${deleteTarget.originalName || deleteTarget.fileName}".`
          : `Deleted video "${deleteTarget.originalName || deleteTarget.fileName}".`,
      );
      setDeleteTarget(null);
    } catch (err) {
      toast.error(
        err instanceof Error && err.message
          ? err.message
          : isVietnamese
            ? "Không thể xóa video."
            : "Unable to delete video.",
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-1.5 pt-1">
      <input
        ref={inputRef}
        type="file"
        accept="video/mp4,.mp4"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void handleFile(file);
        }}
      />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={disabled || busy}
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-primary/40 bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary transition hover:bg-primary/15 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />}
          {isVietnamese ? "Tải video .mp4 làm nguồn camera" : "Upload .mp4 as camera source"}
        </button>

        {canListVideos && (
          <button
            type="button"
            disabled={disabled}
            aria-expanded={listOpen}
            onClick={() => setListOpen((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-lg border border-border/50 bg-surface px-2.5 py-1 text-[11px] font-semibold text-foreground/80 transition hover:bg-surface-elevated disabled:opacity-50"
          >
            <Film className="size-3.5 text-primary" />
            <span>
              {isVietnamese ? "Video .mp4 đã tải lên" : "Uploaded .mp4 videos"}
            </span>
            {listOpen ? (
              <ChevronUp className="size-3" />
            ) : (
              <ChevronDown className="size-3" />
            )}
          </button>
        )}

        <span className="text-[10px] text-muted-foreground">
          {isVietnamese
            ? "Tối đa 100 MB · AI chạy lặp lại video như một camera"
            : "Up to 100 MB · AI loops the video like a camera"}
        </span>
      </div>

      {state.kind === "uploading" && (
        <p className="text-[11px] text-muted-foreground" aria-live="polite">
          {isVietnamese ? "Đang tải lên" : "Uploading"} {state.fileName}… {state.percent}%
        </p>
      )}
      {state.kind === "verifying" && (
        <p className="text-[11px] text-muted-foreground" aria-live="polite">
          {isVietnamese
            ? "Đang xác nhận và kiểm tra link video…"
            : "Confirming and checking the video link…"}
        </p>
      )}
      {state.kind === "ready" && (
        <p className="flex items-center gap-1 text-[11px] text-success" aria-live="polite">
          <CheckCircle2 className="size-3.5 shrink-0" />
          {isVietnamese
            ? `Đã tải ${state.fileName} và điền link vào ô URL. Lưu camera để AI bắt đầu chạy.`
            : `Uploaded ${state.fileName} and filled the URL. Save the camera to start AI.`}
        </p>
      )}
      {state.kind === "not_public" && (
        <p className="flex items-start gap-1 text-[11px] text-warning" aria-live="polite">
          <AlertTriangle className="mt-px size-3.5 shrink-0" />
          {isVietnamese
            ? `Đã tải ${state.fileName} lên nhưng link chưa mở công khai được nên AI không đọc được. Cần BE bật quyền đọc công khai cho thư mục camera-videos.`
            : `Uploaded ${state.fileName}, but the link is not publicly readable, so AI cannot open it. The backend must allow public read for the camera-videos folder.`}
        </p>
      )}
      {state.kind === "error" && (
        <p className="flex items-start gap-1 text-[11px] text-danger" aria-live="polite">
          <AlertTriangle className="mt-px size-3.5 shrink-0" />
          {state.message}
        </p>
      )}

      {canListVideos && listOpen && (
        <div
          data-testid="camera-videos-list"
          className="space-y-2 rounded-xl border border-border/40 bg-background/60 p-2.5 text-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-muted-foreground">
              {isVietnamese
                ? `Thư mục camera-videos (${videos.length})`
                : `camera-videos folder (${videos.length})`}
            </span>
            <button
              type="button"
              onClick={() => void fetchVideos()}
              disabled={loadingList}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold text-primary hover:bg-primary/10 disabled:opacity-50"
            >
              <RefreshCw
                className={`size-3 ${loadingList ? "animate-spin" : ""}`}
              />
              <span>{isVietnamese ? "Làm mới" : "Refresh"}</span>
            </button>
          </div>

          {loadingList && videos.length === 0 ? (
            <p className="flex items-center gap-1.5 py-1 text-[11px] text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin text-primary" />
              <span>{isVietnamese ? "Đang tải..." : "Loading..."}</span>
            </p>
          ) : listError ? (
            <p className="text-[11px] text-danger">{listError}</p>
          ) : videos.length === 0 ? (
            <p className="text-[11px] text-muted-foreground">
              {isVietnamese
                ? "Chưa có video .mp4 nào được tải lên."
                : "No uploaded .mp4 videos found."}
            </p>
          ) : (
            <ul className="max-h-40 space-y-1.5 overflow-y-auto pr-0.5">
              {videos.map((file) => {
                const isSelected = doesDeletedVideoMatchUrl(currentStreamUrl, file);
                const sizeMb =
                  typeof file.size === "number" && file.size > 0
                    ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
                    : "";
                return (
                  <li
                    key={file.id}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-[11px] ${
                      isSelected
                        ? "border-primary/40 bg-primary/10"
                        : "border-border/35 bg-surface/80"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-foreground">
                        {file.originalName || file.fileName}
                      </p>
                      <p className="truncate font-mono text-[10px] text-muted-foreground">
                        {[sizeMb, new Date(file.createdAt).toLocaleDateString(isVietnamese ? "vi-VN" : "en-US")]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {file.url && (
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => {
                            if (onSelectExistingUrl) {
                              onSelectExistingUrl(file.url!);
                            } else {
                              onUploaded(file.url!);
                            }
                          }}
                          className="rounded-md border border-primary/35 bg-primary/10 px-2 py-0.5 text-[10.5px] font-semibold text-primary hover:bg-primary/20 disabled:opacity-50"
                        >
                          {isSelected
                            ? isVietnamese
                              ? "Đang chọn"
                              : "Selected"
                            : isVietnamese
                              ? "Dùng link"
                              : "Use"}
                        </button>
                      )}

                      {canDeleteVideos && (
                        <button
                          type="button"
                          disabled={disabled || deleting}
                          onClick={() => setDeleteTarget(file)}
                          aria-label={
                            isVietnamese
                              ? `Xóa video ${file.originalName || file.fileName}`
                              : `Delete video ${file.originalName || file.fileName}`
                          }
                          title={isVietnamese ? "Xóa video" : "Delete video"}
                          className="flex size-6 items-center justify-center rounded-md border border-border/40 bg-background text-muted-foreground transition hover:border-danger/40 hover:text-danger disabled:opacity-50"
                        >
                          <Trash2 className="size-3" />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        variant="danger"
        loading={deleting}
        title={isVietnamese ? "Xóa video camera?" : "Delete camera video?"}
        description={
          isVietnamese
            ? "Video này sẽ bị xóa khỏi kho lưu trữ Media Service. Nếu camera đang sử dụng link này, ô URL luồng sẽ được xóa trắng."
            : "This video will be deleted from Media Service storage. If the camera currently uses this URL, the stream URL field will be cleared."
        }
        itemName={deleteTarget?.originalName || deleteTarget?.fileName}
        confirmText={isVietnamese ? "Xóa video" : "Delete video"}
      />
    </div>
  );
}

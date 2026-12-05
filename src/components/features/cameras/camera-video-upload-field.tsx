"use client";

import { useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, Upload } from "lucide-react";
import { uploadCameraVideo } from "./camera-video-upload";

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
  /** Link HTTPS công khai đã kiểm tra mở được → điền vào ô URL của camera. */
  onUploaded: (url: string) => void;
  onBusyChange?: (busy: boolean) => void;
}

/**
 * Nút "Tải video .mp4" trong modal Tạo/Sửa camera: upload lên kho file, lấy link công khai
 * và chỉ điền vào ô URL khi link mở được không cần đăng nhập (AI Engine mới đọc được).
 */
export function CameraVideoUploadField({
  siteId,
  isVietnamese,
  disabled = false,
  onUploaded,
  onBusyChange,
}: CameraVideoUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<UploadState>({ kind: "idle" });
  const busy = state.kind === "uploading" || state.kind === "verifying";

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

  return (
    <div className="space-y-1 pt-1">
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
    </div>
  );
}

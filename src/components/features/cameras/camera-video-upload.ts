import { mediaService } from "@/services/media.service";
import type {
  ConfirmMediaUploadPayload,
  MediaFileItemDto,
  MediaUploadUrlResponse,
  RequestMediaUploadUrlPayload,
} from "@/types";

/**
 * Biến một file .mp4 thành nguồn camera: upload lên kho file (media-service, `isPublic=true`)
 * để lấy link HTTPS công khai, rồi lưu link đó vào `streamUrl` như camera YouTube/HTTPS.
 * AI Live đọc link này và tự phát lại khi hết video (`loop_on_eof`).
 */

/** Giới hạn của media-service cho `POST /files/upload-url` (`file.validation.ts`: 104857600). */
export const CAMERA_VIDEO_MAX_BYTES = 100 * 1024 * 1024;
export const CAMERA_VIDEO_MIME = "video/mp4";
export const CAMERA_VIDEO_FOLDER = "camera-videos";
const PUBLIC_PROBE_TIMEOUT_MS = 15_000;

export type CameraVideoFileIssue = "empty" | "type" | "size";

/** Chỉ nhận .mp4 (BE chỉ cho `video/mp4`), không rỗng, tối đa 100 MB. */
export function validateCameraVideoFile(
  file: Pick<File, "name" | "type" | "size">,
): CameraVideoFileIssue | null {
  if (!file.size) return "empty";
  const isMp4Name = /\.mp4$/i.test(file.name);
  const type = (file.type || "").toLowerCase();
  if (!isMp4Name || (type !== "" && type !== CAMERA_VIDEO_MIME)) return "type";
  if (file.size > CAMERA_VIDEO_MAX_BYTES) return "size";
  return null;
}

export function describeCameraVideoFileIssue(
  issue: CameraVideoFileIssue,
  isVietnamese: boolean,
): string {
  switch (issue) {
    case "empty":
      return isVietnamese ? "File video rỗng." : "The video file is empty.";
    case "type":
      return isVietnamese
        ? "Chỉ hỗ trợ file .mp4."
        : "Only .mp4 files are supported.";
    case "size":
      return isVietnamese
        ? "Video vượt quá 100 MB."
        : "The video exceeds 100 MB.";
  }
}

export type CameraVideoUploadResult =
  | { status: "ready"; url: string; fileId: string }
  /** Upload xong nhưng link chưa mở được khi chưa đăng nhập (bucket chưa cho đọc ẩn danh). */
  | { status: "not_public"; url: string; fileId: string };

export interface CameraVideoUploadDeps {
  requestUploadUrl: (payload: RequestMediaUploadUrlPayload) => Promise<MediaUploadUrlResponse>;
  uploadToPresignedUrl: (
    uploadUrl: string,
    file: File,
    onProgress?: (percent: number) => void,
    contentType?: string,
  ) => Promise<void>;
  confirmUpload: (fileId: string, payload?: ConfirmMediaUploadPayload) => Promise<MediaFileItemDto>;
  probePublicVideo: (url: string) => Promise<boolean>;
}

export class CameraVideoUploadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CameraVideoUploadError";
  }
}

/**
 * Upload → xác nhận → kiểm tra link mở được công khai.
 * Ném `CameraVideoUploadError` khi file không hợp lệ hoặc BE không trả link công khai.
 */
export async function uploadCameraVideo(
  file: File,
  options: {
    siteId?: string;
    isVietnamese: boolean;
    onProgress?: (percent: number) => void;
    deps?: Partial<CameraVideoUploadDeps>;
  },
): Promise<CameraVideoUploadResult> {
  const deps: CameraVideoUploadDeps = {
    requestUploadUrl: mediaService.requestUploadUrl,
    uploadToPresignedUrl: mediaService.uploadToPresignedUrl,
    confirmUpload: mediaService.confirmUpload,
    probePublicVideo: probePublicVideoUrl,
    ...options.deps,
  };

  const issue = validateCameraVideoFile(file);
  if (issue) {
    throw new CameraVideoUploadError(describeCameraVideoFileIssue(issue, options.isVietnamese));
  }

  const siteId = options.siteId?.trim();
  const ticket = await deps.requestUploadUrl({
    fileName: file.name,
    mimeType: CAMERA_VIDEO_MIME,
    size: file.size,
    folder: CAMERA_VIDEO_FOLDER,
    isPublic: true,
    ...(siteId ? { siteId } : {}),
  });

  // Luôn PUT với `video/mp4`: BE so Content-Type thực tế với MIME đã khai báo khi xác nhận.
  await deps.uploadToPresignedUrl(ticket.uploadUrl, file, options.onProgress, CAMERA_VIDEO_MIME);
  const confirmed = await deps.confirmUpload(ticket.fileId, { size: file.size });

  const url = (confirmed.url ?? "").trim();
  if (!/^https?:\/\//i.test(url)) {
    throw new CameraVideoUploadError(
      options.isVietnamese
        ? "Video đã tải lên nhưng hệ thống không trả về link công khai, nên chưa dùng làm nguồn camera được."
        : "The video was uploaded but no public link was returned, so it cannot be used as a camera source.",
    );
  }

  const readable = await deps.probePublicVideo(url);
  return { status: readable ? "ready" : "not_public", url, fileId: ticket.fileId };
}

/**
 * Mở link bằng thẻ `<video>` không gửi cookie domain khác (giống AI Engine mở link ẩn danh).
 * Không dùng fetch để không phụ thuộc CORS. Trả `false` nếu lỗi hoặc quá thời gian chờ.
 */
export function probePublicVideoUrl(
  url: string,
  timeoutMs: number = PUBLIC_PROBE_TIMEOUT_MS,
): Promise<boolean> {
  if (typeof document === "undefined") return Promise.resolve(false);
  return new Promise((resolve) => {
    const video = document.createElement("video");
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      video.removeAttribute("src");
      video.load();
      resolve(ok);
    };
    const timer = window.setTimeout(() => finish(false), timeoutMs);
    video.preload = "metadata";
    video.muted = true;
    video.onloadedmetadata = () => finish(true);
    video.onerror = () => finish(false);
    video.src = url;
  });
}

export function canListCameraVideos(can: (permission: string) => boolean): boolean {
  return can("FILE_READ") || can("FILE_MANAGE") || can("PPE_CAMERA_MANAGE");
}

export function canDeleteCameraVideos(can: (permission: string) => boolean): boolean {
  return can("FILE_DELETE") || can("FILE_MANAGE") || can("PPE_CAMERA_MANAGE");
}

export async function listCameraVideos(
  deps?: {
    getFiles?: typeof mediaService.getFiles;
  },
): Promise<MediaFileItemDto[]> {
  const getFiles = deps?.getFiles ?? mediaService.getFiles;
  const res = await getFiles({
    folder: CAMERA_VIDEO_FOLDER,
    mimeType: CAMERA_VIDEO_MIME,
    sortBy: "createdAt",
    order: "desc",
    page: 1,
    limit: 20,
  });
  return res.items ?? [];
}

export async function deleteCameraVideo(
  fileId: string,
  deps?: {
    deleteFile?: typeof mediaService.deleteFile;
  },
): Promise<{ message: string }> {
  const deleteFile = deps?.deleteFile ?? mediaService.deleteFile;
  return deleteFile(fileId);
}

export function doesDeletedVideoMatchUrl(
  currentStreamUrl: string | undefined,
  deletedFile: Pick<MediaFileItemDto, "url" | "bucketKey">,
): boolean {
  const current = (currentStreamUrl ?? "").trim();
  if (!current) return false;
  const fileUrl = (deletedFile.url ?? "").trim();
  if (fileUrl && current === fileUrl) return true;
  const bucketKey = (deletedFile.bucketKey ?? "").trim();
  if (bucketKey && current.endsWith(`/${bucketKey}`)) return true;
  return false;
}

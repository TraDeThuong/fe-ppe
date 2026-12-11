import { mediaService } from "@/services/media.service";
import type {
  ConfirmMediaUploadPayload,
  MediaFileItemDto,
  MediaUploadUrlResponse,
  RequestMediaUploadUrlPayload,
} from "@/types";

/**
 * Biến một file .mp4 thành nguồn camera riêng tư: upload lên kho file (media-service, `isPublic=false`)
 * và lưu URI chuẩn `media://<fileId>` vào `cameras.streamUrl`.
 * Khi phát hoặc chạy AI, BE/AI Engine cấp presigned URL ngắn hạn (900s) theo quyền công trường.
 */

/** Giới hạn của media-service cho `POST /files/upload-url` (`file.validation.ts`: 104857600). */
export const CAMERA_VIDEO_MAX_BYTES = 100 * 1024 * 1024;
export const CAMERA_VIDEO_MIME = "video/mp4";
export const CAMERA_VIDEO_FOLDER = "camera-videos";
const CAMERA_MEDIA_URI_REGEX =
  /^media:\/\/(?:camera-videos\/)?([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}|[A-Za-z0-9_-]{3,128})\/?$/i;

export function parseCameraMediaFileId(raw?: string | null): string | null {
  const value = (raw ?? "").trim();
  if (!value) return null;
  const match = value.match(CAMERA_MEDIA_URI_REGEX);
  return match ? match[1] : null;
}

export function toCameraMediaUri(fileId: string): string {
  return `media://${fileId.trim()}`;
}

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

export type CameraVideoUploadResult = {
  status: "ready";
  url: string;
  fileId: string;
  presignedUrl?: string;
};

export interface CameraVideoUploadDeps {
  requestUploadUrl: (payload: RequestMediaUploadUrlPayload) => Promise<MediaUploadUrlResponse>;
  uploadToPresignedUrl: (
    uploadUrl: string,
    file: File,
    onProgress?: (percent: number) => void,
    contentType?: string,
  ) => Promise<void>;
  confirmUpload: (fileId: string, payload?: ConfirmMediaUploadPayload) => Promise<MediaFileItemDto>;
}

export class CameraVideoUploadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CameraVideoUploadError";
  }
}

/**
 * Upload riêng tư -> xác nhận -> trả URI `media://<fileId>` để lưu vào `cameras.streamUrl`.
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
    isPublic: false,
    ...(siteId ? { siteId } : {}),
  });

  // Luôn PUT với `video/mp4`: BE so Content-Type thực tế với MIME đã khai báo khi xác nhận.
  await deps.uploadToPresignedUrl(ticket.uploadUrl, file, options.onProgress, CAMERA_VIDEO_MIME);
  const confirmed = await deps.confirmUpload(ticket.fileId, { size: file.size });
  const fileId = (confirmed?.id || ticket.fileId || "").trim();
  if (!fileId) {
    throw new CameraVideoUploadError(
      options.isVietnamese
        ? "Video đã tải lên nhưng không nhận được mã tệp để gắn cho camera."
        : "Video uploaded, but no file identifier was returned.",
    );
  }

  const presignedUrl =
    typeof confirmed?.presignedUrl === "string" && /^https?:\/\//i.test(confirmed.presignedUrl)
      ? confirmed.presignedUrl
      : undefined;

  return {
    status: "ready",
    url: toCameraMediaUri(fileId),
    fileId,
    ...(presignedUrl ? { presignedUrl } : {}),
  };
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
  deletedFile: Pick<MediaFileItemDto, "url" | "bucketKey"> & { id?: string },
): boolean {
  const current = (currentStreamUrl ?? "").trim();
  if (!current) return false;
  const parsedId = parseCameraMediaFileId(current);
  if (parsedId && deletedFile.id && parsedId.toLowerCase() === deletedFile.id.toLowerCase()) {
    return true;
  }
  const fileUrl = (deletedFile.url ?? "").trim();
  if (fileUrl && current === fileUrl) return true;
  const bucketKey = (deletedFile.bucketKey ?? "").trim();
  if (bucketKey && current.endsWith(`/${bucketKey}`)) return true;
  return false;
}

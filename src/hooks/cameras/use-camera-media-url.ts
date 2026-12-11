"use client";

import { useQuery } from "@tanstack/react-query";
import { parseCameraMediaFileId } from "@/components/features/cameras/camera-video-upload";
import { isHtml5VideoUrl } from "@/components/features/cameras/camera-live-helpers";
import { mediaService } from "@/services/media.service";

export interface ResolvedCameraMediaResult {
  playbackUrl: string | null;
  isResolving: boolean;
  isPrivateMedia: boolean;
  error: Error | null;
  refreshUrl: () => Promise<unknown>;
}

/**
 * Resolves a camera standby streamUrl for browser HTML5 preview:
 * - `media://<fileId>` -> short-lived presigned URL via `GET /api/v1/files/:id/download-url`
 * - legacy direct `.mp4`/`.webm` HTTP(S) URL -> passed through unchanged
 */
export function useResolvedCameraMediaUrl(
  streamUrl?: string | null,
  enabled = true,
): ResolvedCameraMediaResult {
  const mediaFileId = parseCameraMediaFileId(streamUrl);
  const directHtml5Url =
    !mediaFileId && isHtml5VideoUrl(streamUrl) ? streamUrl!.trim() : null;

  const query = useQuery({
    queryKey: ["camera-media-url", mediaFileId],
    queryFn: () => mediaService.getDownloadUrl(mediaFileId!),
    enabled: Boolean(mediaFileId) && enabled,
    staleTime: 10 * 60 * 1000,
    gcTime: 14 * 60 * 1000,
    retry: 1,
    meta: { suppressErrorToast: true },
  });

  if (mediaFileId) {
    return {
      playbackUrl: query.data?.downloadUrl ?? null,
      isResolving: query.isLoading,
      isPrivateMedia: true,
      error: query.error instanceof Error ? query.error : null,
      refreshUrl: query.refetch,
    };
  }

  return {
    playbackUrl: directHtml5Url,
    isResolving: false,
    isPrivateMedia: false,
    error: null,
    refreshUrl: async () => undefined,
  };
}

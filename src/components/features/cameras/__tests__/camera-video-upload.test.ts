import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CAMERA_VIDEO_FOLDER,
  CAMERA_VIDEO_MAX_BYTES,
  CameraVideoUploadError,
  uploadCameraVideo,
  validateCameraVideoFile,
  type CameraVideoUploadDeps,
} from "../camera-video-upload";
import type { MediaFileItemDto } from "@/types";

function makeFile(name: string, type: string, size: number): File {
  const file = new File([new Uint8Array(1)], name, { type });
  Object.defineProperty(file, "size", { value: size });
  return file;
}

function makeDeps(overrides: Partial<CameraVideoUploadDeps> = {}) {
  const calls: string[] = [];
  const deps: CameraVideoUploadDeps = {
    requestUploadUrl: async (payload) => {
      calls.push(`request ${JSON.stringify(payload)}`);
      return {
        fileId: "file-1",
        uploadUrl: "https://storage.example/put?sig=1",
        bucketKey: "camera-videos/u/clip.mp4",
        isPublic: true,
        expiresIn: 900,
      };
    },
    uploadToPresignedUrl: async (url, _file, onProgress, contentType) => {
      calls.push(`put ${url} ${contentType}`);
      onProgress?.(100);
    },
    confirmUpload: async (fileId, payload) => {
      calls.push(`confirm ${fileId} ${payload?.size}`);
      return { url: "https://storage.example/bucket/camera-videos/u/clip.mp4" } as MediaFileItemDto;
    },
    probePublicVideo: async (url) => {
      calls.push(`probe ${url}`);
      return true;
    },
    ...overrides,
  };
  return { deps, calls };
}

describe("validateCameraVideoFile", () => {
  it("accepts .mp4 up to 100 MB, including files with an empty MIME type", () => {
    assert.equal(validateCameraVideoFile(makeFile("clip.mp4", "video/mp4", 10)), null);
    assert.equal(validateCameraVideoFile(makeFile("CLIP.MP4", "", CAMERA_VIDEO_MAX_BYTES)), null);
  });

  it("rejects empty, non-mp4 and oversized files", () => {
    assert.equal(validateCameraVideoFile(makeFile("clip.mp4", "video/mp4", 0)), "empty");
    assert.equal(validateCameraVideoFile(makeFile("clip.mov", "video/quicktime", 10)), "type");
    assert.equal(validateCameraVideoFile(makeFile("clip.mp4", "video/quicktime", 10)), "type");
    assert.equal(
      validateCameraVideoFile(makeFile("clip.mp4", "video/mp4", CAMERA_VIDEO_MAX_BYTES + 1)),
      "size",
    );
  });
});

describe("uploadCameraVideo", () => {
  it("requests a public upload, PUTs as video/mp4, confirms and returns a readable link", async () => {
    const { deps, calls } = makeDeps();
    const progress: number[] = [];
    const result = await uploadCameraVideo(makeFile("clip.mp4", "", 2048), {
      siteId: "site-1",
      isVietnamese: true,
      onProgress: (p) => progress.push(p),
      deps,
    });

    assert.deepEqual(result, {
      status: "ready",
      url: "https://storage.example/bucket/camera-videos/u/clip.mp4",
      fileId: "file-1",
    });
    assert.deepEqual(progress, [100]);
    const request = JSON.parse(calls[0].slice("request ".length));
    assert.deepEqual(request, {
      fileName: "clip.mp4",
      mimeType: "video/mp4",
      size: 2048,
      folder: CAMERA_VIDEO_FOLDER,
      isPublic: true,
      siteId: "site-1",
    });
    assert.deepEqual(calls.slice(1), [
      "put https://storage.example/put?sig=1 video/mp4",
      "confirm file-1 2048",
      "probe https://storage.example/bucket/camera-videos/u/clip.mp4",
    ]);
  });

  it("reports not_public when the link cannot be opened anonymously", async () => {
    const { deps } = makeDeps({ probePublicVideo: async () => false });
    const result = await uploadCameraVideo(makeFile("clip.mp4", "video/mp4", 10), {
      isVietnamese: true,
      deps,
    });
    assert.equal(result.status, "not_public");
  });

  it("omits siteId when none is selected", async () => {
    const { deps, calls } = makeDeps();
    await uploadCameraVideo(makeFile("clip.mp4", "video/mp4", 10), { siteId: " ", isVietnamese: false, deps });
    assert.equal("siteId" in JSON.parse(calls[0].slice("request ".length)), false);
  });

  it("fails clearly when the file is invalid or no public URL comes back", async () => {
    const { deps, calls } = makeDeps();
    await assert.rejects(
      uploadCameraVideo(makeFile("clip.avi", "video/x-msvideo", 10), { isVietnamese: true, deps }),
      (error: unknown) => error instanceof CameraVideoUploadError && /\.mp4/.test(error.message),
    );
    assert.equal(calls.length, 0);

    const noUrl = makeDeps({ confirmUpload: async () => ({}) as MediaFileItemDto });
    await assert.rejects(
      uploadCameraVideo(makeFile("clip.mp4", "video/mp4", 10), { isVietnamese: true, deps: noUrl.deps }),
      (error: unknown) => error instanceof CameraVideoUploadError && /link công khai/.test(error.message),
    );
    assert.equal(noUrl.calls.some((c) => c.startsWith("probe")), false);
  });
});

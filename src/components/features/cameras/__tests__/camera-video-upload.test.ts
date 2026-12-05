import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CAMERA_VIDEO_FOLDER,
  CAMERA_VIDEO_MAX_BYTES,
  CAMERA_VIDEO_MIME,
  CameraVideoUploadError,
  canDeleteCameraVideos,
  canListCameraVideos,
  deleteCameraVideo,
  doesDeletedVideoMatchUrl,
  listCameraVideos,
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

describe("camera-videos list, delete & permission helpers", () => {
  it("enforces FILE_READ/FILE_MANAGE/PPE_CAMERA_MANAGE for listing and FILE_DELETE/FILE_MANAGE/PPE_CAMERA_MANAGE for deleting", () => {
    assert.equal(canListCameraVideos((p) => p === "PPE_CAMERA_MANAGE"), true);
    assert.equal(canListCameraVideos((p) => p === "FILE_READ"), true);
    assert.equal(canListCameraVideos((p) => p === "PPE_CAMERA_READ"), false);

    assert.equal(canDeleteCameraVideos((p) => p === "PPE_CAMERA_MANAGE"), true);
    assert.equal(canDeleteCameraVideos((p) => p === "FILE_DELETE"), true);
    assert.equal(canDeleteCameraVideos((p) => p === "FILE_READ"), false);
  });

  it("lists camera-videos with video/mp4 filter, deletes file by id, and matches deleted streamUrl", async () => {
    const listedQueries: unknown[] = [];
    const items = await listCameraVideos({
      getFiles: async (params) => {
        listedQueries.push(params);
        return {
          items: [
            {
              id: "file-mp4-1",
              userId: "u-1",
              originalName: "gate.mp4",
              fileName: "gate.mp4",
              mimeType: CAMERA_VIDEO_MIME,
              size: 1024,
              bucketKey: "camera-videos/site-1/gate.mp4",
              folder: CAMERA_VIDEO_FOLDER,
              isPublic: true,
              isConfirmed: true,
              url: "http://localhost:9000/ppe-evidences/camera-videos/site-1/gate.mp4",
              createdAt: "2026-12-01T00:00:00.000Z",
              updatedAt: "2026-12-01T00:00:00.000Z",
            },
          ],
        };
      },
    });
    assert.equal(items.length, 1);
    assert.deepEqual(listedQueries[0], {
      folder: CAMERA_VIDEO_FOLDER,
      mimeType: CAMERA_VIDEO_MIME,
      sortBy: "createdAt",
      order: "desc",
      page: 1,
      limit: 20,
    });

    const deletedIds: string[] = [];
    const delRes = await deleteCameraVideo("file-mp4-1", {
      deleteFile: async (id) => {
        deletedIds.push(id);
        return { message: "Deleted" };
      },
    });
    assert.deepEqual(deletedIds, ["file-mp4-1"]);
    assert.equal(delRes.message, "Deleted");

    assert.equal(
      doesDeletedVideoMatchUrl(
        "http://localhost:9000/ppe-evidences/camera-videos/site-1/gate.mp4",
        items[0],
      ),
      true,
    );
    assert.equal(
      doesDeletedVideoMatchUrl(
        "https://cdn.example.com/camera-videos/site-1/gate.mp4",
        { url: undefined, bucketKey: "camera-videos/site-1/gate.mp4" },
      ),
      true,
    );
    assert.equal(
      doesDeletedVideoMatchUrl("rtsp://192.168.1.10/stream", items[0]),
      false,
    );
  });
});

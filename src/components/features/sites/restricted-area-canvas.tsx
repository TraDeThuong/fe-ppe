"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { AlertOctagon, BoxSelect, Check, Loader2, Pause, Play, Plus, RefreshCw, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { parseCameraMediaFileId } from "@/components/features/cameras/camera-video-upload";
import { isHtml5VideoUrl } from "@/components/features/cameras/camera-live-helpers";
import { useLocale } from "@/providers/locale-provider";
import { mediaService } from "@/services/media.service";
import type { RestrictedAreaPoint } from "@/types";

export interface RestrictedAreaCanvasProps {
  points: RestrictedAreaPoint[];
  onChange: (points: RestrictedAreaPoint[]) => void;
  imageUrl?: string;
  streamUrl?: string;
  snapshotUrl?: string;
  cameraName?: string;
  disabled?: boolean;
}

function getYouTubeEmbedUrl(url?: string): string | null {
  if (!url) return null;
  const regExp = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=|live\/|shorts\/)|youtu\.be\/)([^"&?\/\s]{11})/;
  const match = url.match(regExp);
  return match && match[1]
    ? `https://www.youtube.com/embed/${match[1]}?autoplay=1&mute=1&controls=0&loop=1&playlist=${match[1]}&enablejsapi=1`
    : null;
}

function appendCacheBust(url: string, nonce: number): string {
  if (!nonce) return url;
  const separator = url.includes("?") ? "&" : "?";
  return `${url}${separator}t=${nonce}`;
}

const MAX_POINTS = 50;
const ARROW_OFFSETS: Partial<Record<string, [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

function clampCoordinate(value: number) {
  return Math.max(0, Math.min(1, Math.round(value * 10000) / 10000));
}

export function RestrictedAreaCanvas({
  points,
  onChange,
  imageUrl,
  streamUrl,
  snapshotUrl,
  cameraName,
  disabled = false,
}: RestrictedAreaCanvasProps) {
  const { locale } = useLocale();
  const isVietnamese = locale === "vi-VN";
  const outerRef = useRef<HTMLDivElement>(null);
  const drawingRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const retriedMediaRef = useRef(false);
  const dragRef = useRef<{
    index: number;
    pointerId: number;
    startX: number;
    startY: number;
    original: RestrictedAreaPoint;
  } | null>(null);
  const [outerWidth, setOuterWidth] = useState(0);
  const [dimensions, setDimensions] = useState({ width: 640, height: 360 });
  const isShortsUrl = Boolean(streamUrl && /youtube\.com\/shorts\//i.test(streamUrl));
  const [mediaRatio, setMediaRatio] = useState<number>(isShortsUrl ? 9 / 16 : 16 / 9);
  const [isPaused, setIsPaused] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [snapshotError, setSnapshotError] = useState(false);
  const [snapshotNonce, setSnapshotNonce] = useState(0);
  const [loadedSnapshotKey, setLoadedSnapshotKey] = useState<string | null>(null);
  const [addingPoints, setAddingPoints] = useState(false);

  const mediaFileId = parseCameraMediaFileId(streamUrl);
  const [resolvedMediaUrl, setResolvedMediaUrl] = useState<string | null>(null);
  const [isResolvingMedia, setIsResolvingMedia] = useState(Boolean(mediaFileId));
  const [mediaResolveError, setMediaResolveError] = useState(false);
  const [mediaRefreshTick, setMediaRefreshTick] = useState(0);

  useEffect(() => {
    setMediaRatio(isShortsUrl ? 9 / 16 : 16 / 9);
    setVideoError(false);
    setSnapshotError(false);
    setSnapshotNonce(0);
    setLoadedSnapshotKey(null);
    retriedMediaRef.current = false;
  }, [isShortsUrl, snapshotUrl, streamUrl]);

  useEffect(() => {
    if (!mediaFileId) {
      setResolvedMediaUrl(null);
      setIsResolvingMedia(false);
      setMediaResolveError(false);
      return;
    }
    let cancelled = false;
    setIsResolvingMedia(true);
    setMediaResolveError(false);
    mediaService
      .getDownloadUrl(mediaFileId)
      .then((res) => {
        if (cancelled) return;
        setResolvedMediaUrl(res.downloadUrl || null);
        setMediaResolveError(!res.downloadUrl);
      })
      .catch(() => {
        if (cancelled) return;
        setResolvedMediaUrl(null);
        setMediaResolveError(true);
      })
      .finally(() => {
        if (!cancelled) setIsResolvingMedia(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mediaFileId, mediaRefreshTick]);

  const directHtml5Url = !mediaFileId && isHtml5VideoUrl(streamUrl) ? streamUrl!.trim() : null;
  const playbackUrl = mediaFileId ? resolvedMediaUrl : directHtml5Url;
  const isDrawing = points.length === 0 || addingPoints;

  const youtubeUrl = getYouTubeEmbedUrl(streamUrl);
  const snapshotWithNonce = useMemo(
    () => (snapshotUrl ? appendCacheBust(snapshotUrl, snapshotNonce) : null),
    [snapshotNonce, snapshotUrl],
  );
  const showMediaLoading = Boolean(mediaFileId && isResolvingMedia && !playbackUrl && !mediaResolveError);
  const showNativeVideo = Boolean(playbackUrl && !videoError);
  const showSnapshotImg = Boolean(!showMediaLoading && !showNativeVideo && snapshotWithNonce && !snapshotError);
  const isSnapshotLoading = Boolean(showSnapshotImg && loadedSnapshotKey !== snapshotWithNonce);
  const showYouTubeIframe = Boolean(!showMediaLoading && !showNativeVideo && !showSnapshotImg && youtubeUrl);
  const fallbackConstructionImage = "/images/camera-live-evidence.jpg";

  useEffect(() => {
    const outer = outerRef.current;
    if (!outer) return;
    const updateOuter = () => {
      const { width } = outer.getBoundingClientRect();
      if (width > 0) setOuterWidth(width);
    };
    updateOuter();
    const observer = new ResizeObserver(updateOuter);
    observer.observe(outer);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const drawing = drawingRef.current;
    if (!drawing) return;
    const updateSize = () => {
      const { width, height } = drawing.getBoundingClientRect();
      setDimensions({ width, height });
    };
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(drawing);
    return () => observer.disconnect();
  }, []);

  const handleVideoLoadedMetadata = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    const v = e.currentTarget;
    if (v.videoWidth && v.videoHeight) {
      setMediaRatio(v.videoWidth / v.videoHeight);
    }
  };

  const togglePause = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (videoRef.current) {
      if (videoRef.current.paused) {
        videoRef.current.play().catch(() => {});
        setIsPaused(false);
      } else {
        videoRef.current.pause();
        setIsPaused(true);
      }
    }
  };

  const handleClick = (e: MouseEvent<HTMLDivElement>) => {
    if (disabled || !isDrawing || points.length >= MAX_POINTS) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    setAddingPoints(true);
    onChange([
      ...points,
      {
        x: clampCoordinate((e.clientX - rect.left) / rect.width),
        y: clampCoordinate((e.clientY - rect.top) / rect.height),
      },
    ]);
  };

  const handleVertexPointerDown = (e: PointerEvent<HTMLButtonElement>, index: number) => {
    if (disabled || e.button !== 0 || dragRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      index,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      original: points[index],
    };
  };

  const handleVertexPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    const rect = drawingRef.current?.getBoundingClientRect();
    if (disabled || drag?.pointerId !== e.pointerId || !rect?.width || !rect.height) return;

    moveVertex(
      drag.index,
      drag.original.x + (e.clientX - drag.startX) / rect.width,
      drag.original.y + (e.clientY - drag.startY) / rect.height,
    );
  };

  const moveVertex = (index: number, nextX: number, nextY: number) => {
    const x = clampCoordinate(nextX);
    const y = clampCoordinate(nextY);
    const point = points[index];
    if (point && (point.x !== x || point.y !== y)) {
      onChange(points.map((existing, currentIndex) => currentIndex === index ? { x, y } : existing));
    }
  };

  const handleVertexKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const direction = ARROW_OFFSETS[e.key];
    if (disabled || !direction) return;
    e.preventDefault();
    const step = e.shiftKey ? 0.05 : 0.01;
    moveVertex(index, points[index].x + direction[0] * step, points[index].y + direction[1] * step);
  };

  const finishVertexDrag = (e: PointerEvent<HTMLButtonElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) dragRef.current = null;
  };

  const handleUndo = () => {
    if (points.length > 0) {
      onChange(points.slice(0, -1));
    }
  };

  const handleClear = () => {
    setAddingPoints(false);
    onChange([]);
  };

  const handleQuickBox = () => {
    setAddingPoints(false);
    onChange([
      { x: 0.25, y: 0.25 },
      { x: 0.75, y: 0.25 },
      { x: 0.75, y: 0.75 },
      { x: 0.25, y: 0.75 },
    ]);
  };

  const maxViewportH =
    typeof window !== "undefined" ? Math.min(window.innerHeight * 0.56, 520) : 460;
  const maxBoxH = Math.max(240, maxViewportH);
  const clampedRatio =
    Number.isFinite(mediaRatio) && mediaRatio > 0.2 && mediaRatio < 5
      ? mediaRatio
      : 16 / 9;
  const computedBoxW =
    outerWidth > 0 ? Math.min(outerWidth, maxBoxH * clampedRatio) : 0;
  const computedBoxH = computedBoxW > 0 ? computedBoxW / clampedRatio : 0;
  const hasExactBox = computedBoxW > 0 && computedBoxH > 0;

  const svgPoints = points
    .map((p) => `${p.x * dimensions.width},${p.y * dimensions.height}`)
    .join(" ");

  return (
    <div className="space-y-3">
      {/* Interactive Danger Canvas Container (khớp chính xác tỷ lệ khung hình thực tế) */}
      <div ref={outerRef} className="w-full flex justify-center">
        <div
          style={
            hasExactBox
              ? {
                  width: `${Math.round(computedBoxW)}px`,
                  height: `${Math.round(computedBoxH)}px`,
                }
              : {
                  aspectRatio: String(clampedRatio),
                  maxHeight: "56vh",
                  margin: "0 auto",
                }
          }
          className={`relative ${hasExactBox ? "" : "w-full"} overflow-hidden rounded-2xl border-2 border-dashed border-danger/60 bg-neutral-950 shadow-nm-inset select-none flex items-center justify-center`}
        >
          {/* Background Visual Layer */}
          {showMediaLoading ? (
            <div className="flex flex-col items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
              <span>
                {isVietnamese
                  ? "Đang tải video camera..."
                  : "Loading camera video..."}
              </span>
            </div>
          ) : showNativeVideo ? (
            <video
              ref={videoRef}
              src={playbackUrl!}
              autoPlay
              playsInline
              muted
              loop
              preload="auto"
              poster={imageUrl}
              onLoadedMetadata={handleVideoLoadedMetadata}
              onCanPlay={(e) => {
                if (!isPaused) {
                  e.currentTarget.play().catch(() => {});
                }
              }}
              onError={() => {
                if (mediaFileId && !retriedMediaRef.current) {
                  retriedMediaRef.current = true;
                  setMediaRefreshTick((n) => n + 1);
                  return;
                }
                setVideoError(true);
              }}
              className="absolute inset-0 h-full w-full object-fill pointer-events-none"
            />
          ) : showSnapshotImg ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={snapshotWithNonce!}
                alt={cameraName || "Camera Live Frame"}
                onLoad={(e) => {
                  const img = e.currentTarget;
                  if (img.naturalWidth && img.naturalHeight) {
                    setMediaRatio(img.naturalWidth / img.naturalHeight);
                  }
                  setSnapshotError(false);
                  setLoadedSnapshotKey(snapshotWithNonce);
                }}
                onError={() => {
                  setSnapshotError(true);
                  setLoadedSnapshotKey(snapshotWithNonce);
                }}
                className="absolute inset-0 h-full w-full object-fill pointer-events-none"
              />
              {isSnapshotLoading && (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-neutral-950/80 text-xs text-white/80">
                  <Loader2 className="h-5 w-5 animate-spin text-primary" />
                  <span>
                    {isVietnamese
                      ? "Đang trích khung hình từ camera..."
                      : "Capturing camera frame..."}
                  </span>
                </div>
              )}
            </>
          ) : showYouTubeIframe ? (
            <iframe
              src={youtubeUrl!}
              title={cameraName || "Camera Stream"}
              className="absolute inset-0 h-full w-full object-cover pointer-events-none border-0"
            />
          ) : (
            <img
              src={imageUrl || fallbackConstructionImage}
              alt={cameraName || "Camera Frame"}
              className="absolute inset-0 h-full w-full object-contain pointer-events-none opacity-90"
            />
          )}

          {/* Danger Header Overlay */}
          <div className="absolute top-2.5 left-2.5 z-10 pointer-events-none flex flex-wrap items-center gap-2">
            <span className="rounded-lg bg-red-950/85 backdrop-blur-md px-2.5 py-1 font-mono text-[10px] font-bold text-red-200 border border-red-500/30 shadow-sm flex items-center gap-1.5">
              <AlertOctagon className="h-3 w-3 text-danger animate-pulse" />
              <span>
                {cameraName
                  ? `${isVietnamese ? "CAMERA THAM CHIẾU" : "REF CAM"}: ${cameraName}`
                  : isVietnamese
                  ? "ẢNH MẪU HIỆN TRƯỜNG CÔNG TRƯỜNG"
                  : "CONSTRUCTION SITE REFERENCE"}
              </span>
            </span>
            {showNativeVideo && (
              <button
                type="button"
                onClick={togglePause}
                className="pointer-events-auto rounded-lg bg-red-950/85 hover:bg-red-900/90 px-2 py-1 font-mono text-[10px] text-white border border-red-500/40 transition flex items-center gap-1 cursor-pointer"
              >
                {isPaused ? (
                  <>
                    <Play className="h-2.5 w-2.5 text-emerald-400" />
                    <span>{isVietnamese ? "Tiếp tục phát" : "Play"}</span>
                  </>
                ) : (
                  <>
                    <Pause className="h-2.5 w-2.5 text-amber-400" />
                    <span>{isVietnamese ? "Tạm dừng" : "Pause"}</span>
                  </>
                )}
              </button>
            )}
            {showSnapshotImg && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSnapshotError(false);
                  setSnapshotNonce(Date.now());
                }}
                className="pointer-events-auto rounded-lg bg-red-950/85 hover:bg-red-900/90 px-2 py-1 font-mono text-[10px] text-white border border-red-500/40 transition flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className={`h-2.5 w-2.5 text-sky-400 ${isSnapshotLoading ? "animate-spin" : ""}`} />
                <span>{isVietnamese ? "Chụp lại khung hình" : "Refresh frame"}</span>
              </button>
            )}
          </div>

        <div
          ref={drawingRef}
          onClick={handleClick}
          className={`absolute inset-0 ${!disabled && isDrawing ? "cursor-crosshair" : ""}`}
        >
          {/* SVG Danger Boundary Layer */}
          <svg aria-hidden="true" className="absolute inset-0 h-full w-full pointer-events-none">
            {/* Danger Stripe Pattern Def */}
            <defs>
              <pattern
                id="dangerStripes"
                width="16"
                height="16"
                patternTransform="rotate(45 0 0)"
                patternUnits="userSpaceOnUse"
              >
                <line x1="0" y1="0" x2="0" y2="16" stroke="rgba(239, 68, 68, 0.45)" strokeWidth="6" />
              </pattern>
            </defs>

            {/* Filled Danger Polygon with stripes */}
            {points.length >= 3 && (
              <>
                <polygon
                  points={svgPoints}
                  fill="rgba(239, 68, 68, 0.22)"
                  stroke="#ef4444"
                  strokeWidth="2.5"
                  strokeDasharray="5 3"
                />
                <polygon points={svgPoints} fill="url(#dangerStripes)" opacity="0.35" />
              </>
            )}

            {/* Polyline for < 3 points */}
            {points.length > 0 && points.length < 3 && (
              <polyline
                points={svgPoints}
                fill="none"
                stroke="#ef4444"
                strokeWidth="2.5"
                strokeDasharray="4 2"
              />
            )}
          </svg>
          {points.map((point, index) => (
            <button
              key={index}
              type="button"
              aria-label={isVietnamese ? `Kéo điểm ${index + 1}` : `Drag vertex ${index + 1}`}
              disabled={disabled}
              style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }}
              onPointerDown={(e) => handleVertexPointerDown(e, index)}
              onPointerMove={handleVertexPointerMove}
              onPointerUp={finishVertexDrag}
              onPointerCancel={finishVertexDrag}
              onLostPointerCapture={finishVertexDrag}
              onKeyDown={(e) => handleVertexKeyDown(e, index)}
              onClick={(e) => e.stopPropagation()}
              className="group absolute flex size-10 -translate-x-1/2 -translate-y-1/2 touch-none cursor-grab items-center justify-center rounded-full focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-white active:cursor-grabbing disabled:cursor-default"
            >
              <span aria-hidden="true" className="size-3.5 rounded-full border-2 border-white bg-red-500 group-hover:ring-4 group-hover:ring-white/40" />
              <span aria-hidden="true" className="absolute left-[calc(50%+9px)] top-0 font-mono text-[11px] font-bold text-white drop-shadow-md">
                P{index + 1}
              </span>
            </button>
          ))}
        </div>

        {/* Coordinates Overlay Badge */}
        <div className="absolute bottom-2 left-2 rounded-lg bg-black/75 backdrop-blur-sm px-2.5 py-1 font-mono text-[11px] text-white/90 border border-white/10 pointer-events-none flex items-center gap-2">
          <span className="font-bold text-danger">{points.length}</span>
          <span>{isVietnamese ? "điểm đỉnh" : "vertices"}</span>
          <span>•</span>
          <span className={points.length >= 3 ? "text-emerald-400 font-semibold" : "text-amber-400 font-semibold"}>
            {points.length >= 3
              ? isVietnamese
                ? "Đa giác hợp lệ"
                : "Valid polygon"
              : isVietnamese
              ? "Cần tối thiểu 3 điểm"
              : "Requires ≥ 3 points"}
          </span>
        </div>
        </div>
      </div>

      {/* Action Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <p className="text-xs text-muted-foreground">
          {isDrawing
            ? isVietnamese
              ? "Chấm điểm theo thứ tự quanh ranh giới. Kéo các điểm để chỉnh vị trí."
              : "Click around the boundary in order. Drag vertices to adjust them."
            : isVietnamese
              ? "Kéo các điểm để chỉnh ranh giới. Bấm Thêm điểm để tiếp tục vẽ."
              : "Drag vertices to adjust the boundary. Select Add points to continue drawing."}
        </p>

        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setAddingPoints(!isDrawing)}
            disabled={disabled || (isDrawing ? points.length < 3 : points.length >= MAX_POINTS)}
            className="flex items-center gap-1.5 text-xs text-primary hover:text-primary"
          >
            {isDrawing ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            {isDrawing
              ? isVietnamese ? "Xong" : "Done"
              : isVietnamese ? "Thêm điểm" : "Add points"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleQuickBox}
            disabled={disabled}
            className="flex items-center gap-1.5 text-xs text-primary hover:text-primary"
            title={isVietnamese ? "Tạo nhanh khung chữ nhật mặc định" : "Preset center box"}
          >
            <BoxSelect className="h-3.5 w-3.5" />
            <span>{isVietnamese ? "Khung nhanh" : "Box Preset"}</span>
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleUndo}
            disabled={disabled || points.length === 0}
            className="flex items-center gap-1.5 text-xs"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{isVietnamese ? "Bỏ điểm cuối" : "Remove last"}</span>
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleClear}
            disabled={disabled || points.length === 0}
            className="flex items-center gap-1.5 text-xs text-danger hover:text-danger"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{isVietnamese ? "Xóa vùng" : "Clear"}</span>
          </Button>
        </div>
      </div>
    </div>
  );
}


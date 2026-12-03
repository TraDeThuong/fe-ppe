import type {
  AiModelDto,
  AiModelVersionDto,
  AiPerformanceDto,
  AiPerformanceFilter,
  AiPerformanceResponse,
  AiPerformanceStatDto,
  CameraItem,
  CameraStatDto,
  LatencyDataPoint,
  StatisticsSummaryDto,
} from "@/types";

function metricNumber(value: unknown): number | null {
  const number = typeof value === "string" && value.trim() ? Number(value) : value;
  return typeof number === "number" && Number.isFinite(number) ? number : null;
}

function roundAverage(sum: number, weight: number) {
  return weight > 0 ? Number((sum / weight).toFixed(2)) : null;
}

function selectPerformanceContext(
  rows: AiPerformanceStatDto[],
  filter: Pick<AiPerformanceFilter, "modelId" | "versionId">,
  models: AiModelDto[],
  activeVersion?: AiModelVersionDto | null,
) {
  const model = filter.modelId
    ? models.find((item) => item.id === filter.modelId)
    : (models.find((item) => item.id === activeVersion?.modelId) ?? models[0]);
  const versions = model?.versions ?? [];
  const matchingActive = activeVersion && (!filter.modelId || activeVersion.modelId === filter.modelId)
    ? activeVersion
    : undefined;
  const version = filter.versionId
    ? (versions.find((item) => item.id === filter.versionId) ??
      (matchingActive?.id === filter.versionId ? matchingActive : undefined))
    : (matchingActive ??
      versions.find((item) => item.status === "DEPLOYED" || item.status === "ACTIVE") ??
      versions[0]);
  const versionIds = new Set(versions.map((item) => item.id));
  if (version) versionIds.add(version.id);

  const selectedRows = filter.versionId
    ? rows.filter((row) => row.modelVersionId === filter.versionId)
    : filter.modelId
      ? rows.filter((row) => row.modelVersionId && versionIds.has(row.modelVersionId))
      : version && rows.some((row) => row.modelVersionId === version.id)
        ? rows.filter((row) => row.modelVersionId === version.id)
        : rows;

  return { model, version, selectedRows };
}

export function resolveAiPerformance(
  response: AiPerformanceResponse | undefined,
  filter: Pick<AiPerformanceFilter, "modelId" | "versionId">,
  models: AiModelDto[],
  activeVersion?: AiModelVersionDto | null,
): AiPerformanceDto | null {
  if (response?.kind === "summary") return response.summary;

  const { model, version, selectedRows } = selectPerformanceContext(
    response?.rows ?? [],
    filter,
    models,
    activeVersion,
  );

  if (!model && !version && selectedRows.length === 0) return null;

  let frames: number | null = null;
  let totalWeight = 0;
  let latencySum = 0;
  let fpsSum = 0;
  let p95Sum = 0;
  let p95Weight = 0;
  let e2eSum = 0;
  let e2eWeight = 0;
  const days = new Map<
    string,
    {
      weight: number;
      latency: number;
      fps: number;
      p95Sum: number;
      p95Weight: number;
      e2eSum: number;
      e2eWeight: number;
    }
  >();

  for (const row of selectedRows) {
    const count = metricNumber(row.totalFrames);
    const latency = metricNumber(row.avgLatencyMs);
    const fps = metricNumber(row.avgFps);
    const p95 = metricNumber(row.p95LatencyMs);
    const e2e = metricNumber(row.e2eAlertLatencyMs);
    if (count !== null) frames = (frames ?? 0) + count;

    const weight = count !== null && count > 0 ? count : 1;
    if (p95 !== null) {
      p95Sum += p95 * weight;
      p95Weight += weight;
    }
    if (e2e !== null) {
      e2eSum += e2e * weight;
      e2eWeight += weight;
    }

    if (latency === null || fps === null) continue;

    totalWeight += weight;
    latencySum += latency * weight;
    fpsSum += fps * weight;

    const date = String(row.statDate).slice(0, 10);
    const daily = days.get(date) ?? {
      weight: 0,
      latency: 0,
      fps: 0,
      p95Sum: 0,
      p95Weight: 0,
      e2eSum: 0,
      e2eWeight: 0,
    };
    daily.weight += weight;
    daily.latency += latency * weight;
    daily.fps += fps * weight;
    if (p95 !== null) {
      daily.p95Sum += p95 * weight;
      daily.p95Weight += weight;
    }
    if (e2e !== null) {
      daily.e2eSum += e2e * weight;
      daily.e2eWeight += weight;
    }
    days.set(date, daily);
  }

  const latencyHistory: LatencyDataPoint[] = Array.from(days.entries())
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([date, daily]) => ({
      timestamp: date.slice(5),
      latencyMs: Number((daily.latency / daily.weight).toFixed(2)),
      fps: Number((daily.fps / daily.weight).toFixed(2)),
      ...(daily.p95Weight > 0
        ? { p95LatencyMs: Number((daily.p95Sum / daily.p95Weight).toFixed(2)) }
        : {}),
      ...(daily.e2eWeight > 0
        ? { e2eAlertLatencyMs: Number((daily.e2eSum / daily.e2eWeight).toFixed(2)) }
        : {}),
    }));

  const metrics = version?.metrics;
  const matrix = metrics?.confusionMatrix;
  const precision = metricNumber(metrics?.precision);
  const recall = metricNumber(metrics?.recall);
  const derivedF1 = precision !== null && recall !== null
    ? precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0
    : null;

  return {
    modelName: model?.name || version?.modelName || metrics?.modelName || version?.version || "",
    version: version?.version || "",
    mAP50: metricNumber(metrics?.mAP50),
    mAP50_95: metricNumber(metrics?.mAP50_95 ?? metrics?.mAP95),
    precision,
    recall,
    f1Score: metricNumber(metrics?.f1Score ?? metrics?.f1) ?? derivedF1,
    averageLatencyMs: roundAverage(latencySum, totalWeight),
    p95LatencyMs: roundAverage(p95Sum, p95Weight),
    e2eAlertLatencyMs: roundAverage(e2eSum, e2eWeight),
    averageFps: roundAverage(fpsSum, totalWeight),
    totalFramesProcessed: frames,
    perClassMetrics: Array.isArray(metrics?.perClassMetrics) ? metrics.perClassMetrics : [],
    confusionMatrix: matrix && Array.isArray(matrix.classes) && Array.isArray(matrix.matrix)
      ? matrix
      : { classes: [], matrix: [] },
    latencyHistory,
  };
}

export interface AlertQualitySummary {
  totalAlerts: number;
  confirmedCount: number;
  falseAlarmCount: number;
  resolvedCount: number;
  openCount: number;
  reviewedCount: number;
  accuracyRate: number | null;
  falseAlarmRate: number | null;
  scope: "global" | "camera";
}

export function computeAlertQualitySummary(
  summary?: StatisticsSummaryDto | null,
  cameraRankings?: CameraStatDto[] | null,
  selectedCameraId?: string | null,
): AlertQualitySummary | null {
  if (selectedCameraId) {
    const camStat = cameraRankings?.find((item) => item.cameraId === selectedCameraId);
    if (!camStat && !summary) return null;
    const confirmedCount = camStat?.confirmedCount ?? 0;
    const falseAlarmCount = camStat?.falseAlarmCount ?? 0;
    const resolvedCount = camStat?.resolvedCount ?? 0;
    const totalAlerts = camStat?.totalViolations ?? 0;
    const reviewedCount = confirmedCount + falseAlarmCount;
    const falseAlarmRate =
      reviewedCount > 0 ? Number(((falseAlarmCount / reviewedCount) * 100).toFixed(1)) : null;
    const accuracyRate =
      reviewedCount > 0 ? Number((100 - (falseAlarmCount / reviewedCount) * 100).toFixed(1)) : null;

    return {
      totalAlerts,
      confirmedCount,
      falseAlarmCount,
      resolvedCount,
      openCount: Math.max(0, totalAlerts - confirmedCount - falseAlarmCount - resolvedCount),
      reviewedCount,
      accuracyRate,
      falseAlarmRate,
      scope: "camera",
    };
  }

  if (!summary) return null;
  const confirmedCount = summary.trueViolations ?? 0;
  const falseAlarmCount = summary.falseAlarms ?? 0;
  const resolvedCount = summary.resolvedIncidents ?? 0;
  const openCount = summary.openIncidents ?? 0;
  const totalAlerts = summary.totalIncidents ?? 0;
  const reviewedCount = confirmedCount + falseAlarmCount;
  const falseAlarmRate =
    reviewedCount > 0
      ? Number(
          (typeof summary.falseAlarmRate === "number" && Number.isFinite(summary.falseAlarmRate)
            ? summary.falseAlarmRate
            : (falseAlarmCount / reviewedCount) * 100
          ).toFixed(1),
        )
      : null;
  const accuracyRate =
    falseAlarmRate !== null ? Number(Math.max(0, 100 - falseAlarmRate).toFixed(1)) : null;

  return {
    totalAlerts,
    confirmedCount,
    falseAlarmCount,
    resolvedCount,
    openCount,
    reviewedCount,
    accuracyRate,
    falseAlarmRate,
    scope: "global",
  };
}

export type CameraAiHealthStatus = "healthy" | "warning" | "critical" | "no_telemetry";

export interface CameraAiHealthItem {
  cameraId: string;
  cameraName: string;
  cameraCode: string;
  cameraStatus?: string;
  avgFps: number | null;
  avgLatencyMs: number | null;
  maxLatencyMs: number | null;
  p95LatencyMs: number | null;
  e2eAlertLatencyMs: number | null;
  totalFrames: number | null;
  lastStatDate: string | null;
  totalViolations: number;
  confirmedCount: number;
  falseAlarmCount: number;
  falseAlarmRate: number | null;
  healthStatus: CameraAiHealthStatus;
}

export function resolveCameraAiHealth(
  response: AiPerformanceResponse | undefined,
  cameras: CameraItem[],
  cameraRankings: CameraStatDto[],
  filter: Pick<AiPerformanceFilter, "modelId" | "versionId">,
  models: AiModelDto[],
  activeVersion?: AiModelVersionDto | null,
): CameraAiHealthItem[] {
  const rows = response?.kind === "rows" ? response.rows : [];
  const { selectedRows } = selectPerformanceContext(rows, filter, models, activeVersion);

  const cameraMap = new Map(cameras.map((cam) => [cam.id, cam]));
  const rankingMap = new Map(cameraRankings.map((stat) => [stat.cameraId, stat]));

  interface CameraTelemetryAcc {
    totalFrames: number | null;
    totalWeight: number;
    latencySum: number;
    fpsSum: number;
    maxLatencyMs: number | null;
    p95Sum: number;
    p95Weight: number;
    e2eSum: number;
    e2eWeight: number;
    lastStatDate: string | null;
  }

  const telemetryMap = new Map<string, CameraTelemetryAcc>();
  for (const row of selectedRows) {
    if (!row.cameraId) continue;
    const acc = telemetryMap.get(row.cameraId) ?? {
      totalFrames: null,
      totalWeight: 0,
      latencySum: 0,
      fpsSum: 0,
      maxLatencyMs: null,
      p95Sum: 0,
      p95Weight: 0,
      e2eSum: 0,
      e2eWeight: 0,
      lastStatDate: null,
    };

    const count = metricNumber(row.totalFrames);
    const latency = metricNumber(row.avgLatencyMs);
    const fps = metricNumber(row.avgFps);
    const maxLat = metricNumber(row.maxLatencyMs);
    const p95 = metricNumber(row.p95LatencyMs);
    const e2e = metricNumber(row.e2eAlertLatencyMs);
    const dateStr = row.statDate ? String(row.statDate).slice(0, 10) : null;

    if (count !== null) acc.totalFrames = (acc.totalFrames ?? 0) + count;
    if (maxLat !== null) {
      acc.maxLatencyMs = acc.maxLatencyMs !== null ? Math.max(acc.maxLatencyMs, maxLat) : maxLat;
    }
    if (dateStr && (!acc.lastStatDate || dateStr > acc.lastStatDate)) {
      acc.lastStatDate = dateStr;
    }

    const weight = count !== null && count > 0 ? count : 1;
    if (p95 !== null) {
      acc.p95Sum += p95 * weight;
      acc.p95Weight += weight;
    }
    if (e2e !== null) {
      acc.e2eSum += e2e * weight;
      acc.e2eWeight += weight;
    }
    if (latency !== null && fps !== null) {
      acc.totalWeight += weight;
      acc.latencySum += latency * weight;
      acc.fpsSum += fps * weight;
    }

    telemetryMap.set(row.cameraId, acc);
  }

  const allIds = new Set<string>([
    ...telemetryMap.keys(),
    ...rankingMap.keys(),
    ...cameras.map((cam) => cam.id),
  ]);

  const items: CameraAiHealthItem[] = [];
  for (const cameraId of allIds) {
    const cam = cameraMap.get(cameraId);
    const tele = telemetryMap.get(cameraId);
    const rank = rankingMap.get(cameraId);

    const avgLatencyMs = tele ? roundAverage(tele.latencySum, tele.totalWeight) : null;
    const avgFps = tele ? roundAverage(tele.fpsSum, tele.totalWeight) : null;
    const p95LatencyMs = tele ? roundAverage(tele.p95Sum, tele.p95Weight) : null;
    const e2eAlertLatencyMs = tele ? roundAverage(tele.e2eSum, tele.e2eWeight) : null;

    const totalViolations = rank?.totalViolations ?? 0;
    const confirmedCount = rank?.confirmedCount ?? 0;
    const falseAlarmCount = rank?.falseAlarmCount ?? 0;
    const reviewed = confirmedCount + falseAlarmCount;
    const falseAlarmRate =
      reviewed > 0 ? Number(((falseAlarmCount / reviewed) * 100).toFixed(1)) : null;

    let healthStatus: CameraAiHealthStatus = "no_telemetry";
    if (avgLatencyMs !== null || avgFps !== null) {
      if (
        (avgLatencyMs !== null && avgLatencyMs >= 100) ||
        (avgFps !== null && avgFps > 0 && avgFps < 15) ||
        (falseAlarmRate !== null && falseAlarmRate >= 30)
      ) {
        healthStatus = "critical";
      } else if (
        (avgLatencyMs !== null && avgLatencyMs > 40) ||
        (avgFps !== null && avgFps < 25) ||
        (falseAlarmRate !== null && falseAlarmRate >= 15)
      ) {
        healthStatus = "warning";
      } else {
        healthStatus = "healthy";
      }
    }

    items.push({
      cameraId,
      cameraName: cam?.name || `Camera ${cameraId.slice(0, 8)}`,
      cameraCode: cam?.code || cameraId.slice(0, 8),
      cameraStatus: cam?.status,
      avgFps,
      avgLatencyMs,
      maxLatencyMs: tele?.maxLatencyMs ?? null,
      p95LatencyMs,
      e2eAlertLatencyMs,
      totalFrames: tele?.totalFrames ?? null,
      lastStatDate: tele?.lastStatDate ?? null,
      totalViolations,
      confirmedCount,
      falseAlarmCount,
      falseAlarmRate,
      healthStatus,
    });
  }

  return items.sort((a, b) => {
    const aScore = (a.avgLatencyMs !== null ? 2 : 0) + (a.totalViolations > 0 ? 1 : 0);
    const bScore = (b.avgLatencyMs !== null ? 2 : 0) + (b.totalViolations > 0 ? 1 : 0);
    if (aScore !== bScore) return bScore - aScore;
    if ((b.totalViolations ?? 0) !== (a.totalViolations ?? 0)) {
      return (b.totalViolations ?? 0) - (a.totalViolations ?? 0);
    }
    return a.cameraCode.localeCompare(b.cameraCode);
  });
}

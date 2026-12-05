"use client";

import { useState, useMemo, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  ExternalLink,
  History,
  Layers,
  RefreshCw,
} from "lucide-react";
import { NM } from "@/components/features/ai-test/nm-styles";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocale } from "@/providers/locale-provider";
import { useEntityLookup } from "@/hooks/use-entity-lookup";
import { useIsDesktop } from "@/hooks/use-media-query";
import { IncidentMobileDetail } from "@/components/features/incidents/mobile";
import { useCan } from "@/hooks/use-can";
import { useAuth } from "@/contexts/AuthContext";
import { useRealtime } from "@/contexts/RealtimeContext";
import { incidentKeys } from "@/hooks/incidents/incident.query-keys";
import { reportingKeys } from "@/hooks/reporting/reporting.query-keys";
import { toast } from "@/lib/toast";
import { resolveEvidenceDownloadTarget } from "@/lib/evidence-url";
import {
  dispatchIncidentsWithSignal,
  getTrustedEvidenceDownloadPath,
  resolveIncidentsWithReport,
} from "@/lib/incident-actions";
import { isIncidentAssignedToUser } from "@/lib/incident-workflow";
import { clusterIncidentsByPerson } from "@/lib/incident-cluster-engine";
import { canResolveGroupIncident, nextGroupIncident } from "@/lib/incident-group";
import { IncidentGroupWorkspace, useIncidentGroupWorkspace } from "@/components/features/incidents/incident-group-workspace";
import { resolveIncidentSnapshot } from "@/components/features/incidents/viewer/evidence-media-utils";
import { incidentService, notificationService } from "@/services";
import {
  EVIDENCE_TYPE,
  type EvidenceItem,
  type IncidentItem,
  type IncidentCommentItem,
  type IncidentAssignmentItem,
  type NotificationSeverity,
  type ReviewIncidentPayload,
} from "@/types";
import {
  IncidentDetailHeader,
  IncidentLifecycleStepper,
  IncidentEvidenceViewer,
  IncidentMetaCard,
  IncidentAssignmentCard,
  IncidentCommentsTimeline,
  IncidentChecksumVerifier,
  IncidentStatusBadge,
  ReviewIncidentModal,
  AssignIncidentModal,
  ResolveIncidentModal,
  CloseIncidentDialog,
  EditIncidentModal,
  AttachEvidenceModal,
} from "@/components/features/incidents";
import {
  useIncidentDetail,
  useIncidents,
  useIncidentComments,
  useAddIncidentComment,
  useUpdateIncident,
  useReviewIncident,
  useCloseIncident,
  useEvidenceMutations,
} from "@/hooks";

interface IncidentDetailContentProps {
  id: string;
}

export function buildTriggerAlertPayload(incident: IncidentItem) {
  return {
    incidentId: incident.id,
    siteId: incident.siteId,
    cameraId: incident.cameraId,
    violationType: incident.violationType,
    severity: (incident.severity || "HIGH") as NotificationSeverity,
    // Ảnh vi phạm chính (ưu tiên SNAPSHOT, bỏ video và ảnh mẫu) gửi dưới dạng đường dẫn nội bộ
    // `/api/v1/incidents/evidences/:id/download`: notification-service chỉ nhận dạng này hoặc URL MinIO
    // tin cậy và tự tải ảnh qua kênh M2M, nên không lộ link thô localhost:9000 và không hết hạn.
    evidenceUrl: getTrustedEvidenceDownloadPath(incident),
  };
}

export default function IncidentDetailContent({ id }: IncidentDetailContentProps) {
  const { user } = useAuth();
  return <IncidentGroupWorkspace id={id}><IncidentDetailBody key={`${user?.id}:${id}`} id={id} /></IncidentGroupWorkspace>;
}

function IncidentDetailBody({ id }: IncidentDetailContentProps) {
  const { t, locale } = useLocale();
  const isVietnamese = locale === "vi-VN";
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const can = useCan();
  // Chỉ render một bản theo khổ màn hình: nội dung hiện sau khi tải dữ liệu ở client nên không bị nháy.
  const isDesktop = useIsDesktop();
  const canRead = can("PPE_INCIDENT_READ");
  const groupWorkspace = useIncidentGroupWorkspace();
  const markSingleDirty = useCallback((dirty: boolean) => groupWorkspace?.markDirty("single", dirty), [groupWorkspace?.markDirty]);
  // GET /incidents/:id đã trả tên người bình luận / người được giao, nên không tải thêm danh sách user.
  const { getCamera, sites } = useEntityLookup();

  const [isHighlightCompare, setIsHighlightCompare] = useState(false);
  const [isHighlightComments, setIsHighlightComments] = useState(false);

  useEffect(() => {
    const focus = searchParams.get("focus");
    if (focus === "compare") {
      setIsHighlightCompare(true);
      const timer = setTimeout(() => {
        const viewerEl = document.getElementById("incident-evidence-viewer");
        if (viewerEl) {
          viewerEl.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }, 350);
      const pulseTimer = setTimeout(() => setIsHighlightCompare(false), 4500);
      return () => {
        clearTimeout(timer);
        clearTimeout(pulseTimer);
      };
    }

    if (focus === "comments") {
      setIsHighlightComments(true);
      const timer = setTimeout(() => {
        const commentsEl = document.getElementById("incident-comments-section");
        if (commentsEl) {
          commentsEl.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }, 350);
      const pulseTimer = setTimeout(() => setIsHighlightComments(false), 4500);
      return () => {
        clearTimeout(timer);
        clearTimeout(pulseTimer);
      };
    }
  }, [searchParams]);

  // Realtime updates từ SSE
  const { lastAlert, isConnected } = useRealtime();

  // Queries lấy dữ liệu thực tế từ Backend
  // Group mode shares the verified group snapshot with the detail view. Do not issue a
  // fifth member-detail request alongside the four group readers, or display a stale assignee.
  // Khi mất SSE thì tự làm mới mỗi 30s (khớp chip "Polling (30s)" ở header); SSE online thì không poll.
  const detailQuery = useIncidentDetail(id, canRead && !groupWorkspace, user?.id, isConnected ? false : 30_000);
  const groupRow = groupWorkspace?.snapshot?.rows.find((row) => row.id === id);
  const incident = groupWorkspace ? (!groupRow?.error ? groupRow?.incident : undefined) : detailQuery.data;
  const isLoading = groupWorkspace ? !groupWorkspace.snapshot && !groupWorkspace.query.error && groupWorkspace.readable : detailQuery.isLoading;
  const isError = groupWorkspace ? !!groupRow?.error || groupWorkspace.query.isError : detailQuery.isError;
  const error = groupWorkspace ? (groupRow?.error ? new Error(groupRow.error) : groupWorkspace.query.error) : detailQuery.error;
  const isRefetching = groupWorkspace ? groupWorkspace.query.isFetching : detailQuery.isRefetching;
  const groupRefresh = groupWorkspace?.refresh;
  const refetch = useCallback(() => groupRefresh ? groupRefresh() : detailQuery.refetch(), [groupRefresh, detailQuery.refetch]);

  // Bình luận lấy từ `incident.comments` (BE đã enrich tên). Chỉ gọi GET /:id/comments sau khi có
  // sự kiện SSE bình luận mới; bình luận mình vừa gửi được ghi thẳng vào cache bởi mutation.
  const [commentsLive, setCommentsLive] = useState(false);
  const commentsQuery = useIncidentComments(id, canRead && commentsLive);

  // Truy vấn nhẹ các sự cố cùng camera trong cửa sổ ±2 phút để phát hiện cụm đa vi phạm cùng 1 đối tượng
  const nearbyWindow = useMemo(() => {
    if (!incident?.detectedAt || !incident.cameraId || groupWorkspace) return null;
    const centerMs = Date.parse(incident.detectedAt);
    if (!Number.isFinite(centerMs)) return null;
    return {
      cameraId: incident.cameraId,
      siteId: incident.siteId,
      fromDate: new Date(centerMs - 120_000).toISOString(),
      toDate: new Date(centerMs + 120_000).toISOString(),
    };
  }, [incident?.detectedAt, incident?.cameraId, incident?.siteId, groupWorkspace]);

  const { data: nearbyIncidentsData } = useIncidents(
    {
      cameraId: nearbyWindow?.cameraId,
      siteId: nearbyWindow?.siteId,
      fromDate: nearbyWindow?.fromDate,
      toDate: nearbyWindow?.toDate,
      page: 1,
      limit: 20,
      sortBy: "detectedAt",
      sortOrder: "desc",
    },
    { enabled: canRead && Boolean(nearbyWindow) },
  );

  const relatedPersonCluster = useMemo(() => {
    if (!incident) return null;
    const pool = new Map<string, IncidentItem>();
    pool.set(incident.id, incident);
    for (const item of nearbyIncidentsData?.items ?? []) {
      if (!pool.has(item.id)) pool.set(item.id, item);
    }
    const clusters = clusterIncidentsByPerson(Array.from(pool.values()));
    const match = clusters.find((cl) => cl.incidentIds.includes(incident.id));
    return match && match.rawCount > 1 ? match : null;
  }, [incident, nearbyIncidentsData?.items]);

  // Tự động làm mới dữ liệu khi có cảnh báo/sự kiện liên quan đến sự cố hiện tại
  useEffect(() => {
    if (!lastAlert || !canRead) return;
    const alertData = lastAlert.data as Record<string, unknown> | undefined;
    const alertIncidentId = (alertData?.incidentId as string) || (alertData?.id as string);
    if (alertIncidentId !== id) return;

    if (lastAlert.type === "notification:incident_comment") {
      setCommentsLive(true);
      void queryClient.invalidateQueries({ queryKey: incidentKeys.comments(id) });
      return;
    }

    if (!groupRefresh) {
      void refetch();
    }
  }, [lastAlert, id, refetch, canRead, groupRefresh, queryClient]);

  // Map fallback tra cứu tên & vai trò người dùng cho bình luận và phân công
  const usersById = useMemo(() => {
    const map = new Map<string, { name: string; email?: string; role?: string }>();
    for (const site of sites) {
      for (const off of site.contactOfficers || []) {
        if (off.userId && off.name) {
          map.set(off.userId, {
            name: off.name,
            role: off.roleTitle || "SAFETY_OFFICER",
          });
        }
      }
    }
    if (user?.id) {
      map.set(user.id, {
        name: user.fullName || user.email || `#${user.id.slice(0, 8)}`,
        email: user.email || undefined,
        role: (user.role || "").toUpperCase() || undefined,
      });
    }
    return map;
  }, [sites, user]);

  const hydratedComments = useMemo<IncidentCommentItem[]>(() => {
    // Gộp bình luận từ hồ sơ với bình luận trong cache (SSE hoặc vừa gửi), bỏ trùng theo id.
    const merged = new Map<string, IncidentCommentItem>();
    for (const c of incident?.comments || []) merged.set(c.id, c);
    for (const c of commentsQuery.data || []) merged.set(c.id, { ...merged.get(c.id), ...c });
    const rawComments = [...merged.values()].sort(
      (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt),
    );
    return rawComments.map((c) => {
      const resolved = c.userId ? usersById.get(c.userId) : undefined;
      return {
        ...c,
        userName: c.userName || resolved?.name,
        userRole: c.userRole || resolved?.role,
      };
    });
  }, [commentsQuery.data, incident?.comments, usersById]);

  const hydratedAssignments = useMemo<IncidentAssignmentItem[]>(() => {
    return (incident?.assignments || []).map((a) => {
      const resolved = a.assignedTo ? usersById.get(a.assignedTo) : undefined;
      return {
        ...a,
        assignedToName: a.assignedToName || resolved?.name,
        assignedToEmail: a.assignedToEmail || resolved?.email,
      };
    });
  }, [incident?.assignments, usersById]);

  const incidentCamera = incident?.cameraId ? getCamera(incident.cameraId) : undefined;

  // Xác định ảnh bằng chứng AI chuẩn xác theo từng camera (tuyệt đối không hardcode camera tĩnh)
  const cameraDesignatedEvidence = useMemo(() => {
    const cid = (incident?.cameraId || "").toLowerCase();

    // 1. Kiểm tra cache phiên làm việc thực tế từ camera nếu có
    if (typeof window !== "undefined" && cid) {
      const liveCamEvidence = sessionStorage.getItem(`ppe_camera_evidence_${cid}`);
      const cachedCameraSnapshot = resolveIncidentSnapshot(liveCamEvidence);
      if (cachedCameraSnapshot) return cachedCameraSnapshot;
    }

    return resolveIncidentSnapshot(incidentCamera?.snapshotUrl);
  }, [incident?.cameraId, incidentCamera]);

  // Mutations & Permissions
  const isOfficerRole = (user?.role || "").toUpperCase() === "SAFETY_OFFICER";
  const canReview = can("PPE_INCIDENT_REVIEW");
  const canAssign = !isOfficerRole && can("PPE_INCIDENT_MANAGE");
  const canResolve = can("PPE_INCIDENT_UPDATE");
  const canClose = !isOfficerRole && can("PPE_INCIDENT_MANAGE");
  const canUpdate = can("PPE_INCIDENT_UPDATE");
  const canDeleteEvidence = can("PPE_INCIDENT_DELETE");
  const canTriggerAlert =
    !isOfficerRole &&
    (can("PPE_INCIDENT_UPDATE") || can("PPE_INCIDENT_MANAGE") || can("NOTIFICATION_CREATE"));

  const addCommentMutation = useAddIncidentComment();
  const updateMutation = useUpdateIncident();
  const reviewMutation = useReviewIncident();
  const closeMutation = useCloseIncident();
  const evidenceMutations = useEvidenceMutations();

  // Modals
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isAttachOpen, setIsAttachOpen] = useState(false);
  const [deleteEvidenceTarget, setDeleteEvidenceTarget] = useState<EvidenceItem | null>(null);
  const [isNotifying, setIsNotifying] = useState(false);
  const [isReviewOpen, setIsReviewOpen] = useState(false);
  const [reviewDecision, setReviewDecision] = useState<"CONFIRMED" | "DISMISSED">("CONFIRMED");
  const openReview = (decision: "CONFIRMED" | "DISMISSED" = "CONFIRMED") => {
    setReviewDecision(decision);
    setIsReviewOpen(true);
  };
  const [isAssignOpen, setIsAssignOpen] = useState(false);
  const [isResolveOpen, setIsResolveOpen] = useState(false);
  const [isCloseOpen, setIsCloseOpen] = useState(false);
  const [isActionPending, setIsActionPending] = useState(false);

  const isOfficerAssigned = incident ? isIncidentAssignedToUser(incident, user?.id) : false;
  const awaitingDispatch = isOfficerRole && !isOfficerAssigned;
  const canSelfOrAssignedResolve = canResolve && (groupWorkspace
    ? groupWorkspace.canAct && !!incident && canResolveGroupIncident(incident, user?.id || "")
    : (!isOfficerRole || isOfficerAssigned));

  const refreshDetailAndLists = () => {
    void refetch();
    void queryClient.invalidateQueries({ queryKey: incidentKeys.lists() });
    void queryClient.invalidateQueries({ queryKey: incidentKeys.statusCountsRoot() });
    void queryClient.invalidateQueries({ queryKey: reportingKeys.all });
  };

  // Handlers gọi trực tiếp API Backend qua React Query mutations
  const handleSendComment = async (comment: string) => {
    if (!incident) return;
    await addCommentMutation.mutateAsync({ incidentId: incident.id, comment });
  };

  const handleReview = async (reviewId: string, payload: ReviewIncidentPayload) => {
    await reviewMutation.mutateAsync({ id: reviewId, payload });
  };

  const handleAssign = async (_incidentId: string, payload: any) => {
    if (!incident) return;
    const targetId = payload.assignedTo || payload.assignedToUserId || "";
    setIsActionPending(true);
    try {
      const res = await dispatchIncidentsWithSignal({
        incidents: [incident],
        assignedTo: targetId,
        note: payload.note,
        managerName: user?.fullName || user?.email || undefined,
      });
      refreshDetailAndLists();
      if (res.failedCount > 0 || res.assignedCount === 0) {
        // Ném lỗi để AssignIncidentModal hiện lý do và giữ modal mở cho người dùng chọn lại.
        throw new Error(
          res.failedItems[0]?.message ||
            (isVietnamese
              ? "Không thể phân công sự cố cho cán bộ đã chọn."
              : "Unable to assign the incident to the selected officer."),
        );
      }
      toast.success(
        isVietnamese
          ? `Đã giao cán bộ xử lý${res.signalSent ? " và phát tín hiệu thông báo" : ""}.`
          : `Assigned officer${res.signalSent ? " and sent dispatch signal" : ""}.`,
      );
      setIsAssignOpen(false);
    } catch (err) {
      console.error("Failed to assign incident:", err);
      throw err;
    } finally {
      setIsActionPending(false);
    }
  };

  const handleResolve = async (_resolveId: string, payload: any) => {
    if (!incident) return;
    if (groupWorkspace?.group) {
      const result = await groupWorkspace.resolveMembers([incident.id], payload);
      if (!result.succeeded.some((record) => record.id === incident.id)) {
        throw new Error(result.failed[0]?.message || (isVietnamese ? "Chưa xác minh được báo cáo khắc phục." : "Unable to verify the remediation report."));
      }
      groupWorkspace.markDirty("single", false);
      setIsResolveOpen(false);
      toast.success(isVietnamese ? "Đã lưu báo cáo khắc phục." : "Remediation report saved.");
      if (payload.advance) {
        const next = nextGroupIncident(groupWorkspace.group, incident.id, result.snapshot.rows, user?.id || "");
        if (next) groupWorkspace.navigate(next);
      }
      return;
    }
    setIsActionPending(true);
    try {
      const res = await resolveIncidentsWithReport({
        incidents: [incident],
        resolutionNote: payload.resolutionNote,
        resolutionAction: payload.resolutionAction,
        afterFixFile: payload.afterFixFile,
        closeImmediately: payload.closeImmediately,
        officerName: user?.fullName || user?.email || undefined,
      });
      refreshDetailAndLists();
      if (res.closeFailedCount > 0) {
        toast.error(
          isVietnamese
            ? "Đã khắc phục nhưng chưa đóng được hồ sơ (kiểm tra quyền hoặc trạng thái)."
            : "Resolved, but the record could not be closed.",
        );
      }
      if (res.resolvedCount > 0) {
        toast.success(
          res.closedCount > 0
            ? isVietnamese
              ? "Đã xác nhận khắc phục và đóng hồ sơ sự cố."
              : "Incident resolved and closed."
            : isVietnamese
              ? `Đã báo cáo khắc phục${res.reportSignalSent ? " và gửi tín hiệu tới Quản lý" : ""}.`
              : "Remediation report sent.",
        );
        setIsResolveOpen(false);
      } else if (res.failedCount > 0) {
        throw new Error(
          res.firstError ||
            (isVietnamese
              ? "Không thể xác nhận khắc phục sự cố."
              : "Unable to resolve incident."),
        );
      }
    } catch (err) {
      console.error("Failed to resolve incident:", err);
      throw err;
    } finally {
      setIsActionPending(false);
    }
  };

  const handleClose = async (closeId: string, payload?: any) => {
    try {
      await closeMutation.mutateAsync({ id: closeId, payload });
      refreshDetailAndLists();
      setIsCloseOpen(false);
    } catch (err) {
      console.error("Failed to close incident:", err);
    }
  };

  const handleTriggerAlert = async () => {
    if (!incident) return;
    setIsNotifying(true);
    try {
      await notificationService.triggerIncidentNotification(
        buildTriggerAlertPayload(incident),
      );
      toast.success(
        isVietnamese
          ? "Đã gửi lại thông báo cảnh báo tới cán bộ phụ trách."
          : "Re-dispatched incident alert to safety officers.",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to dispatch alert");
    } finally {
      setIsNotifying(false);
    }
  };

  const handleDownloadEvidence = async (ev: EvidenceItem) => {
    try {
      // Dùng presigned URL do BE ký (có ghi EvidenceAccessLog). Chỉ khi BE ký theo host nội bộ Docker
      // (thiếu PPE_MINIO_PUBLIC_ENDPOINT, trình duyệt không mở được) mới tạm ghép từ bucket công khai
      // nếu môi trường có cấu hình NEXT_PUBLIC_EVIDENCE_PUBLIC_BASE_URL.
      const res = await incidentService.getEvidenceDownloadUrl(ev.id, {
        action: "DOWNLOAD",
      });
      void queryClient.invalidateQueries({
        queryKey: incidentKeys.evidenceAccessLogs(ev.id),
      });
      const targetUrl = resolveEvidenceDownloadTarget(res.downloadUrl, ev.storageKey);
      if (!targetUrl) {
        throw new Error(
          isVietnamese ? "BE chưa trả đường dẫn tải tệp." : "No download URL was returned.",
        );
      }
      window.open(targetUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Download failed");
    }
  };

  if (!canRead) return <div role="alert" className="rounded-2xl border border-border/40 bg-surface p-6 text-sm text-muted-foreground">
    {isVietnamese ? "Bạn không có quyền xem hồ sơ sự cố này." : "You do not have permission to view this incident."}
  </div>;

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div
          className={`flex flex-col gap-5 rounded-[24px] p-4 sm:rounded-[30px] sm:p-6 lg:p-7 xl:flex-row xl:items-center xl:justify-between ${NM.chassis}`}
        >
          <div className="flex items-start gap-4">
            <Skeleton className="h-12 w-12 rounded-2xl shrink-0" />
            <Skeleton className="hidden sm:block h-14 w-14 rounded-2xl shrink-0" />
            <div className="space-y-2.5">
              <div className="flex items-center gap-2">
                <Skeleton className="h-5 w-20 rounded-lg" />
                <Skeleton className="h-6 w-48 rounded-lg" />
              </div>
              <div className="flex items-center gap-2">
                <Skeleton className="h-6 w-32 rounded-xl" />
                <Skeleton className="h-6 w-24 rounded-xl" />
                <Skeleton className="h-6 w-28 rounded-xl" />
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Skeleton className="h-11 w-32 rounded-2xl" />
            <Skeleton className="h-11 w-36 rounded-2xl" />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column Skeleton */}
          <div className="space-y-6 lg:col-span-7 xl:col-span-8">
            <div className="rounded-3xl border border-border/40 bg-surface p-5 space-y-4 shadow-nm">
              <div className="flex items-center justify-between">
                <Skeleton className="h-5 w-36 rounded-md" />
                <Skeleton className="h-6 w-20 rounded-full" />
              </div>
              <Skeleton className="aspect-video w-full rounded-2xl" />
            </div>
            <div className="rounded-3xl border border-border/40 bg-surface p-5 space-y-3 shadow-nm">
              <Skeleton className="h-5 w-40 rounded-md" />
              <Skeleton className="h-20 w-full rounded-xl" />
            </div>
          </div>

          {/* Right Column Skeleton */}
          <div className="space-y-6 lg:col-span-5 xl:col-span-4">
            <div className="rounded-3xl border border-border/40 bg-surface p-5 space-y-4 shadow-nm">
              <Skeleton className="h-6 w-32 rounded-md" />
              <div className="space-y-3 pt-2">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="flex justify-between items-center py-1.5 border-b border-border/20 last:border-0">
                    <Skeleton className="h-3.5 w-24 rounded" />
                    <Skeleton className="h-4 w-32 rounded" />
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-3xl border border-border/40 bg-surface p-5 space-y-4 shadow-nm">
              <Skeleton className="h-5 w-36 rounded-md" />
              <Skeleton className="h-28 w-full rounded-xl" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (isError || !incident) {
    const errorMsg =
      error instanceof Error
        ? error.message
        : isVietnamese
        ? "Sự cố có thể đã bị xóa hoặc đường dẫn không hợp lệ."
        : "This incident may have been deleted or the URL is invalid.";

    return (
      <div className="flex min-h-[400px] flex-col items-center justify-center gap-4 rounded-2xl border border-border/40 bg-surface p-8 text-center">
        <AlertTriangle className="h-12 w-12 text-warning" />
        <h3 className="text-lg font-bold text-foreground">
          {isVietnamese ? `Không thể tải hồ sơ sự cố #${id.slice(0, 8)}` : `Incident #${id.slice(0, 8)} not found`}
        </h3>
        <p className="text-sm text-muted-foreground max-w-md">
          {errorMsg}
        </p>
        <div className="flex flex-wrap items-center gap-2 mt-2">
          <Button variant="outline" onClick={() => refetch()} className="gap-2">
            <RefreshCw className="h-4 w-4" />
            <span>{isVietnamese ? "Thử lại" : "Retry"}</span>
          </Button>
          <Button variant="ghost" onClick={() => router.push("/incidents")} className="gap-2">
            <ArrowLeft className="h-4 w-4" />
            <span>{isVietnamese ? "Quay lại danh sách sự cố" : "Back to incidents list"}</span>
          </Button>
        </div>
      </div>
    );
  }

  // Luôn tìm chính xác ảnh vi phạm SNAPSHOT làm bằng chứng chính để giám định mã băm
  const primaryEvidence =
    incident.evidences?.find((e) => e.evidenceType === EVIDENCE_TYPE.SNAPSHOT) ||
    incident.evidences?.[0];

  // Khôi phục ảnh snapshot từ Client-side cache (nếu vừa tạo từ phiên camera)
  const cachedEvidence =
    typeof window !== "undefined" ? sessionStorage.getItem(`ppe_incident_evidence_${id}`) : null;
  const effectiveSnapshotUrl =
    resolveIncidentSnapshot(cachedEvidence) ||
    resolveIncidentSnapshot(incident.snapshotUrl?.includes("hqdefault.jpg") ? null : incident.snapshotUrl) ||
    cameraDesignatedEvidence;

  const hasAssignments = Boolean(hydratedAssignments.length > 0);
  const activeAssignment =
    hydratedAssignments.find((a) => a.status === "ACTIVE") || hydratedAssignments[0];
  const assignedOfficerName = activeAssignment?.assignedToName;

  const commentsTimeline = (
    <IncidentCommentsTimeline
      comments={hydratedComments}
      onSendComment={handleSendComment}
      loading={addCommentMutation.isPending}
      currentUserId={user?.id}
      canComment={canUpdate}
      isClosed={incident.status === "CLOSED"}
      isLoadingComments={commentsLive && commentsQuery.isLoading && !incident.comments}
      isErrorComments={commentsLive && commentsQuery.isError}
      onRetryComments={() => void commentsQuery.refetch()}
      highlighted={isHighlightComments}
    />
  );

  return (
    <div className="space-y-6">
      {/* Mobile (< 768px): ảnh trước · thông tin chính · nút quyết định cố định ở đáy */}
      {!isDesktop && (
        <IncidentMobileDetail
          incident={incident}
          primaryEvidence={primaryEvidence}
          snapshotUrl={effectiveSnapshotUrl || undefined}
          assignedOfficerName={assignedOfficerName}
          awaitingDispatch={awaitingDispatch && incident.status === "CONFIRMED"}
          actions={{
            hasAssignments,
            canReview,
            canAssign,
            canSelfOrAssignedResolve,
            canClose,
            canUpdate,
            canTriggerAlert,
            isNotifying,
            onReview: openReview,
            onAssign: () => setIsAssignOpen(true),
            onResolve: () => setIsResolveOpen(true),
            onClose: () => setIsCloseOpen(true),
            onEdit: () => setIsEditOpen(true),
            onAttach: () => setIsAttachOpen(true),
            onTriggerAlert: handleTriggerAlert,
          }}
          onDownloadEvidence={handleDownloadEvidence}
          comments={commentsTimeline}
          commentCount={hydratedComments.length}
          commentsDefaultOpen={searchParams.get("focus") === "comments"}
        />
      )}

      {/* Desktop (≥ 768px): giữ nguyên */}
      {isDesktop && (
      <div className="space-y-6">
      {/* Console Detail Header (đồng bộ IncidentConsoleHeader ở /incidents) */}
      <IncidentDetailHeader
        incident={incident}
        isConnected={isConnected}
        isRefreshing={isRefetching || (commentsLive && commentsQuery.isFetching)}
        isNotifying={isNotifying}
        hasAssignments={hasAssignments}
        canUpdate={canUpdate}
        canTriggerAlert={canTriggerAlert}
        canReview={canReview}
        canAssign={canAssign}
        canSelfOrAssignedResolve={canSelfOrAssignedResolve}
        canClose={canClose}
        onRefresh={() => {
          // GET /:id đã kèm bình luận; chỉ gọi lại /comments khi đang theo dõi bình luận realtime.
          void Promise.all([refetch(), commentsLive ? commentsQuery.refetch() : null]);
        }}
        onEdit={() => setIsEditOpen(true)}
        onTriggerAlert={handleTriggerAlert}
        onReview={() => openReview("CONFIRMED")}
        onAssign={() => setIsAssignOpen(true)}
        onResolve={() => setIsResolveOpen(true)}
        onClose={() => setIsCloseOpen(true)}
      />

      {/* Unified Lifecycle Progress Stepper & Smart Next Action Strip */}
      <IncidentLifecycleStepper
        status={incident.status}
        hasAssignments={hasAssignments}
        assignedOfficerName={assignedOfficerName}
        awaitingDispatch={awaitingDispatch}
        onReview={canReview ? () => openReview("CONFIRMED") : undefined}
        onAssign={canAssign ? () => setIsAssignOpen(true) : undefined}
        onResolve={canSelfOrAssignedResolve ? () => setIsResolveOpen(true) : undefined}
        onClose={canClose ? () => setIsCloseOpen(true) : undefined}
      />

      {/* Related Multi-Violation Cluster Banner (cùng đối tượng / track_id trên cùng camera) */}
      {relatedPersonCluster && (
        <section
          aria-label={
            isVietnamese
              ? "Cụm đa vi phạm cùng đối tượng"
              : "Related multi-violation cluster"
          }
          className="rounded-2xl border border-warning/35 bg-warning/[0.06] p-4 shadow-[4px_4px_12px_var(--shadow-dark),-3px_-3px_10px_var(--shadow-light)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-warning/15 text-warning">
                <Layers className="size-4" />
              </div>
              <div>
                <h3 className="text-xs font-extrabold text-foreground sm:text-sm">
                  {isVietnamese
                    ? `Phát hiện cụm đa vi phạm cùng đối tượng (${relatedPersonCluster.rawCount} lỗi PPE)`
                    : `Related Multi-Violation Cluster (${relatedPersonCluster.rawCount} PPE alerts)`}
                  {relatedPersonCluster.personTrackId !== null && (
                    <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 font-mono text-[10px] font-bold text-primary">
                      Track #{relatedPersonCluster.personTrackId}
                    </span>
                  )}
                </h3>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {isVietnamese
                    ? "Các bản ghi vi phạm sau được phát hiện trên cùng công nhân trong cùng khung thời gian:"
                    : "The following violation records were detected on the same worker within the same time window:"}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {relatedPersonCluster.items.map((sibling) => {
                const isCurrent = sibling.id === incident.id;
                return (
                  <Link
                    key={sibling.id}
                    href={`/incidents/${sibling.id}`}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition ${
                      isCurrent
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "bg-surface text-foreground hover:text-primary shadow-[2px_2px_5px_var(--shadow-dark),-2px_-2px_5px_var(--shadow-light)]"
                    }`}
                  >
                    <span className="font-mono">#{sibling.id.slice(0, 6)}</span>
                    <span>•</span>
                    <span>{sibling.violationType}</span>
                    {!isCurrent && <ExternalLink className="size-3" />}
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Main Content Layout: 2 Columns */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column (Evidence & Integrity): 7 Cols */}
        <div
          id="incident-evidence-viewer"
          className={`space-y-6 lg:col-span-7 rounded-2xl transition-all duration-500 ${
            isHighlightCompare
              ? "ring-4 ring-rose-500/80 shadow-[0_0_28px_rgba(244,63,94,0.4)] animate-pulse"
              : ""
          }`}
        >
          <IncidentEvidenceViewer
            evidence={primaryEvidence}
            evidences={incident.evidences}
            snapshotUrl={effectiveSnapshotUrl || undefined}
            violationType={incident.violationType}
            confidence={incident.confidence}
            trackId={incident.trackId}
            cameraId={incident.cameraId}
            incidentId={incident.id}
            defaultViewMode={searchParams.get("focus") === "compare" ? "split" : "single"}
            onDownloadOriginal={handleDownloadEvidence}
            onDeleteEvidence={
              canDeleteEvidence && incident.status !== "CLOSED"
                ? (ev) => setDeleteEvidenceTarget(ev)
                : undefined
            }
            onAttach={
              canUpdate && incident.status !== "CLOSED"
                ? () => setIsAttachOpen(true)
                : undefined
            }
          />

          <IncidentChecksumVerifier
            evidenceId={primaryEvidence?.id}
            expectedChecksum={primaryEvidence?.metadata?.checksum}
          />
        </div>

        {/* Right Column (Metadata, Assignment & Comments): 5 Cols */}
        <div className="space-y-6 lg:col-span-5">
          <IncidentMetaCard incident={incident} />

          <IncidentAssignmentCard
            assignments={hydratedAssignments}
            onAssign={canAssign ? () => setIsAssignOpen(true) : undefined}
            canManage={
              canAssign &&
              incident.status !== "CLOSED" &&
              incident.status !== "DISMISSED"
            }
            isNextAction={incident.status === "CONFIRMED" && !hasAssignments}
          />

          {commentsTimeline}

          <IncidentAuditTrailCard
            statusHistory={incident.statusHistory}
            usersById={usersById}
            locale={locale}
            isVietnamese={isVietnamese}
          />
        </div>
      </div>
      </div>
      )}

      {/* Modals & Dialogs */}
      <ReviewIncidentModal
        open={isReviewOpen}
        onOpenChange={setIsReviewOpen}
        incident={incident}
        loading={reviewMutation.isPending}
        onSubmit={handleReview}
        initialDecision={reviewDecision}
      />

      <AssignIncidentModal
        open={isAssignOpen}
        onOpenChange={setIsAssignOpen}
        incident={incident}
        loading={isActionPending}
        onSubmit={handleAssign}
      />

      <ResolveIncidentModal
        key={id}
        open={isResolveOpen}
        onOpenChange={(open) => {
          if (!open && groupWorkspace && !groupWorkspace.confirmDiscard("single", () => setIsResolveOpen(false))) return;
          setIsResolveOpen(open);
        }}
        incident={incident}
        loading={isActionPending || !!groupWorkspace?.busy}
        canClose={!groupWorkspace && canClose}
        groupMode={!!groupWorkspace}
        onDirtyChange={markSingleDirty}
        onSubmit={handleResolve}
      />

      <CloseIncidentDialog
        open={isCloseOpen}
        onOpenChange={setIsCloseOpen}
        incident={incident}
        loading={closeMutation.isPending}
        onConfirm={handleClose}
      />

      <EditIncidentModal
        open={isEditOpen}
        onOpenChange={setIsEditOpen}
        incident={incident}
        loading={updateMutation.isPending}
        onSubmit={async (targetId, payload) => {
          await updateMutation.mutateAsync({ id: targetId, payload });
          refreshDetailAndLists();
        }}
      />

      <AttachEvidenceModal
        open={isAttachOpen}
        onOpenChange={setIsAttachOpen}
        incidentId={incident.id}
        cameraId={incident.cameraId}
        siteId={incident.siteId}
        loading={
          evidenceMutations.uploadDirect.isPending ||
          evidenceMutations.uploadViaPresigned.isPending
        }
        onUploadDirect={async (args) => {
          const res = await evidenceMutations.uploadDirect.mutateAsync(args);
          void groupWorkspace?.refresh();
          return res;
        }}
        onUploadPresigned={async (args) => {
          const res = await evidenceMutations.uploadViaPresigned.mutateAsync(args);
          void groupWorkspace?.refresh();
          return res;
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteEvidenceTarget)}
        onClose={() => setDeleteEvidenceTarget(null)}
        onConfirm={async () => {
          if (!deleteEvidenceTarget) return;
          await evidenceMutations.deleteEvidence.mutateAsync({
            evidenceId: deleteEvidenceTarget.id,
            incidentId: incident.id,
          });
          setDeleteEvidenceTarget(null);
          void groupWorkspace?.refresh();
        }}
        variant="danger"
        loading={evidenceMutations.deleteEvidence.isPending}
        title={isVietnamese ? "Xóa tệp minh chứng?" : "Delete evidence file?"}
        description={deleteEvidenceTarget?.fileName || ""}
        confirmText={t("common.delete")}
      />
    </div>
  );
}

const SYSTEM_ACTOR_UUID = "00000000-0000-0000-0000-000000000000";

export function IncidentAuditTrailCard({
  statusHistory,
  usersById,
  locale,
  isVietnamese,
}: {
  statusHistory?: IncidentItem["statusHistory"];
  usersById: Map<string, { name: string; email?: string; role?: string }>;
  locale: string;
  isVietnamese: boolean;
}) {
  const entries = useMemo(() => {
    if (!statusHistory || statusHistory.length === 0) return [];
    return [...statusHistory].sort(
      (a, b) => Date.parse(a.changedAt) - Date.parse(b.changedAt),
    );
  }, [statusHistory]);

  return (
    <section
      data-testid="incident-audit-trail-card"
      className="space-y-3.5 rounded-2xl border border-border/40 bg-surface p-5 shadow-[4px_4px_10px_rgba(0,0,0,0.06),-4px_-4px_10px_rgba(255,255,255,0.7)] dark:shadow-[4px_4px_10px_rgba(0,0,0,0.3)]"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border/30 pb-3">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-primary" />
          <h4 className="font-bold text-sm text-foreground">
            {isVietnamese ? "Nhật ký Tác động Sự cố" : "Incident Audit Trail"}
          </h4>
        </div>
        <span className="rounded-full bg-background/80 px-2 py-0.5 font-mono text-[11px] font-semibold text-muted-foreground">
          {entries.length}
        </span>
      </div>

      {entries.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border/40 p-3 text-center text-xs text-muted-foreground">
          {isVietnamese
            ? "Chưa có lịch sử chuyển trạng thái cho sự cố này."
            : "No status transition history recorded for this incident."}
        </p>
      ) : (
        <ol className="space-y-2.5">
          {entries.map((entry) => {
            const isSystemActor = entry.changedBy === SYSTEM_ACTOR_UUID;
            const lookup = !isSystemActor ? usersById.get(entry.changedBy) : undefined;
            const actorName =
              entry.changedByName ||
              (isSystemActor
                ? "Hệ thống AI"
                : lookup?.name || entry.changedBy);
            const actorRole =
              entry.changedByRole ||
              (isSystemActor ? "SYSTEM" : lookup?.role);

            return (
              <li
                key={entry.id}
                className="space-y-1.5 rounded-xl border border-border/35 bg-background/70 p-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {entry.oldStatus ? (
                      <IncidentStatusBadge status={entry.oldStatus} />
                    ) : (
                      <span className="inline-flex items-center rounded-full border border-border/50 bg-muted/40 px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                        {isVietnamese ? "Khởi tạo" : "Initial"}
                      </span>
                    )}
                    <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                    <IncidentStatusBadge status={entry.newStatus} />
                  </div>

                  <time
                    dateTime={entry.changedAt}
                    className="font-mono text-[10.5px] text-muted-foreground"
                  >
                    {new Date(entry.changedAt).toLocaleString(locale)}
                  </time>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="font-semibold text-foreground">{actorName}</span>
                  {actorRole && (
                    <span className="rounded bg-muted/60 px-1.5 py-px font-mono text-[10px] font-medium text-muted-foreground">
                      {actorRole}
                    </span>
                  )}
                </div>

                {entry.reason && (
                  <p className="rounded-lg bg-surface/80 px-2.5 py-1.5 text-[11px] leading-relaxed text-muted-foreground">
                    {entry.reason}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

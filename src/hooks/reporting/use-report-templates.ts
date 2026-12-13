"use client";

import { useContext } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AuthContext } from "@/contexts/AuthContext";
import { pickLocaleText } from "@/lib/i18n-runtime";
import { hasAssignedSiteScope, isAdminRole } from "@/lib/roles";
import { toast } from "@/lib/toast";
import { reportingService } from "@/services/reporting.service";
import { reportingKeys } from "./reporting.query-keys";
import type {
  AggregateDailyPayload,
  CreateReportTemplateDto,
  ReportTemplateDto,
  ReportTemplateListResponse,
  ReportTemplateQueryDto,
  UpdateReportTemplateDto,
} from "@/types";

function useCanReadTemplates(enabled = true): boolean {
  const authUser = useContext(AuthContext)?.user;
  const hasReadPerm =
    !authUser ||
    isAdminRole(authUser.role) ||
    Boolean(authUser.permissions?.includes("PPE_REPORTING_READ"));
  const hasScope = !authUser || hasAssignedSiteScope(authUser);
  return enabled && hasReadPerm && hasScope;
}

export function useReportTemplates(options?: { enabled?: boolean }) {
  const enabled = useCanReadTemplates(options?.enabled ?? true);
  return useQuery<ReportTemplateDto[]>({
    queryKey: reportingKeys.templates(),
    queryFn: ({ signal }) => reportingService.getTemplates({ signal }),
    staleTime: 60 * 1000,
    ...options,
    enabled,
  });
}

export function useReportTemplatesPage(
  params?: ReportTemplateQueryDto,
  options?: { enabled?: boolean },
) {
  const enabled = useCanReadTemplates(options?.enabled ?? true);
  return useQuery<ReportTemplateListResponse>({
    queryKey: reportingKeys.templatesPage(params),
    queryFn: ({ signal }) => reportingService.getTemplatesPage(params, { signal }),
    staleTime: 60 * 1000,
    ...options,
    enabled,
  });
}

export function useReportTemplateDetail(id: string, enabled = true) {
  return useQuery<ReportTemplateDto>({
    queryKey: reportingKeys.template(id),
    queryFn: () => reportingService.getTemplateById(id),
    enabled: Boolean(id) && enabled,
    staleTime: 60 * 1000,
  });
}

export function useCreateReportTemplate() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (dto: CreateReportTemplateDto) =>
      reportingService.createTemplate(dto),
    onSuccess: (tpl) => {
      void queryClient.invalidateQueries({ queryKey: reportingKeys.templates() });
      toast.success(
        pickLocaleText(
          `Đã tạo mẫu báo cáo "${tpl.name}" thành công.`,
          `Report template "${tpl.name}" created.`,
        ),
      );
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Failed to create template");
    },
  });
}

export function useUpdateReportTemplate() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: UpdateReportTemplateDto }) =>
      reportingService.updateTemplate(id, dto),
    onSuccess: (tpl) => {
      void queryClient.invalidateQueries({ queryKey: reportingKeys.templates() });
      toast.success(
        pickLocaleText(
          `Đã cập nhật mẫu báo cáo "${tpl.name}".`,
          `Report template "${tpl.name}" updated.`,
        ),
      );
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Failed to update template");
    },
  });
}

export function useDeleteReportTemplate() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => reportingService.deleteTemplate(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: reportingKeys.templates() });
      toast.success(
        pickLocaleText(
          "Đã xóa mẫu báo cáo thành công.",
          "Report template deleted.",
        ),
      );
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Failed to delete template");
    },
  });
}

export function useAggregateDaily() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: AggregateDailyPayload) =>
      reportingService.aggregateDaily(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: reportingKeys.all });
      toast.success(
        pickLocaleText(
          "Đã tổng hợp lại dữ liệu thống kê ngày thành công.",
          "Daily statistics aggregated successfully.",
        ),
      );
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Failed to aggregate daily stats");
    },
  });
}

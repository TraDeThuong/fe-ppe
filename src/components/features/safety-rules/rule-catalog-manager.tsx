"use client";

import { useMemo, useState } from "react";
import { Archive, Pencil, Plus, RotateCcw, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/form";
import {
  useArchiveRuleCatalogMutation,
  useCreateRuleCatalogMutation,
  useRuleCatalogQuery,
  useUpdateRuleCatalogMutation,
} from "@/hooks/sites/use-rule-catalog";
import { useLocale } from "@/providers/locale-provider";
import { toast } from "@/lib/toast";
import { AVAILABLE_RULE_ICONS, RuleIcon } from "./rule-icon";
import type {
  AiStrategyType,
  CreateRuleCatalogPayload,
  RuleCategory,
  SafetyRuleCatalogItem,
} from "@/types/rule-catalog.types";

const CATEGORIES: RuleCategory[] = ["PPE", "ZONE", "HAZARD", "BEHAVIOR"];
const SEVERITIES: Array<"LOW" | "MEDIUM" | "HIGH" | "CRITICAL"> = [
  "LOW",
  "MEDIUM",
  "HIGH",
  "CRITICAL",
];
const STRATEGIES: AiStrategyType[] = [
  "PPE_BODY_REGION",
  "POLYGON_ROI",
  "STANDALONE_EVENT",
  "POSE_BEHAVIOR",
];

function getCategoryLabel(category: RuleCategory, isVi: boolean): string {
  switch (category) {
    case "PPE":
      return isVi ? "Trang bị bảo hộ" : "PPE";
    case "ZONE":
      return isVi ? "Vùng giám sát" : "Zone";
    case "HAZARD":
      return isVi ? "Mối nguy hiểm" : "Hazard";
    case "BEHAVIOR":
      return isVi ? "Hành vi" : "Behavior";
  }
}

interface RuleFormState {
  code: string;
  category: RuleCategory;
  displayNameVi: string;
  displayNameEn: string;
  icon: string;
  colorHex: string;
  defaultSeverity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  alertTemplateVi: string;
  aiStrategyType: AiStrategyType;
  targetClass: string;
  bodyRegion: "head" | "face" | "torso" | "hands" | "feet" | "full_body" | "none";
  confirmationSeconds: number;
  cooldownSeconds: number;
  minConfidence: number;
  defaultEnabled: boolean;
  sortOrder: number;
}

const EMPTY_FORM: RuleFormState = {
  code: "",
  category: "PPE",
  displayNameVi: "",
  displayNameEn: "",
  icon: "ShieldAlert",
  colorHex: "#f59e0b",
  defaultSeverity: "HIGH",
  alertTemplateVi: "Phát hiện {displayName} tại camera {cameraName} ({zoneName})",
  aiStrategyType: "PPE_BODY_REGION",
  targetClass: "",
  bodyRegion: "hands",
  confirmationSeconds: 2,
  cooldownSeconds: 30,
  minConfidence: 0.65,
  defaultEnabled: false,
  sortOrder: 100,
};

export function RuleCatalogManager() {
  const { locale, t } = useLocale();
  const isVi = locale === "vi-VN";
  const [showArchived, setShowArchived] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<RuleCategory | "ALL">("ALL");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<SafetyRuleCatalogItem | null>(null);
  const [form, setForm] = useState<RuleFormState>(EMPTY_FORM);

  const { data: catalog = [], isLoading } = useRuleCatalogQuery(
    { includeArchived: showArchived },
    true,
  );
  const createMutation = useCreateRuleCatalogMutation();
  const updateMutation = useUpdateRuleCatalogMutation();
  const archiveMutation = useArchiveRuleCatalogMutation();

  const filtered = useMemo(() => {
    return catalog
      .filter((item) => categoryFilter === "ALL" || item.category === categoryFilter)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.code.localeCompare(b.code));
  }, [catalog, categoryFilter]);

  const openCreate = () => {
    setEditingRule(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (rule: SafetyRuleCatalogItem) => {
    setEditingRule(rule);
    setForm({
      code: rule.code,
      category: rule.category,
      displayNameVi: rule.displayNameVi,
      displayNameEn: rule.displayNameEn,
      icon: rule.icon || "ShieldAlert",
      colorHex: rule.colorHex || "#f59e0b",
      defaultSeverity: rule.defaultSeverity,
      alertTemplateVi: rule.alertTemplateVi,
      aiStrategyType: rule.aiStrategyType,
      targetClass: String(rule.aiRuleMetadata?.targetClass ?? ""),
      bodyRegion: rule.aiRuleMetadata?.bodyRegion ?? "none",
      confirmationSeconds: rule.defaultParams?.confirmationSeconds ?? 2,
      cooldownSeconds: rule.defaultParams?.cooldownSeconds ?? 30,
      minConfidence: rule.defaultParams?.minConfidence ?? 0.65,
      defaultEnabled: Boolean(rule.defaultParams?.enabled),
      sortOrder: rule.sortOrder ?? 100,
    });
    setModalOpen(true);
  };

  const handleSubmit = async () => {
    if (!form.displayNameVi.trim() || !form.displayNameEn.trim()) {
      toast.error(isVi ? "Vui lòng nhập đủ tên hiển thị VI và EN" : "Please enter both VI and EN names");
      return;
    }

    const aiRuleMetadata = {
      ...(form.targetClass.trim() ? { targetClass: form.targetClass.trim() } : {}),
      bodyRegion: form.bodyRegion,
      presenceMode: (form.category === "ZONE" ? "PRESENCE" : "ABSENCE") as
        | "ABSENCE"
        | "PRESENCE",
    };

    const defaultParams = {
      enabled: form.defaultEnabled,
      confirmationSeconds: Number(form.confirmationSeconds) || 2,
      cooldownSeconds: Math.round(Number(form.cooldownSeconds) || 30),
      minConfidence: Number(form.minConfidence) || 0.65,
    };

    try {
      if (editingRule?.id) {
        await updateMutation.mutateAsync({
          id: editingRule.id,
          payload: {
            category: form.category,
            displayNameVi: form.displayNameVi.trim(),
            displayNameEn: form.displayNameEn.trim(),
            icon: form.icon,
            colorHex: form.colorHex,
            defaultSeverity: form.defaultSeverity,
            alertTemplateVi: form.alertTemplateVi.trim(),
            aiStrategyType: form.aiStrategyType,
            aiRuleMetadata,
            defaultParams,
            sortOrder: Number(form.sortOrder) || 100,
          },
        });
        toast.success(isVi ? "Đã cập nhật quy tắc trong danh mục" : "Rule catalog updated");
      } else {
        const cleanCode = form.code.trim().toUpperCase();
        if (!/^[A-Z][A-Z0-9_]{1,63}$/.test(cleanCode)) {
          toast.error(
            isVi
              ? "Mã quy tắc chỉ gồm chữ in hoa, số và gạch dưới"
              : "Code must contain only uppercase letters, digits, and underscores",
          );
          return;
        }
        const payload: CreateRuleCatalogPayload = {
          code: cleanCode,
          category: form.category,
          displayNameVi: form.displayNameVi.trim(),
          displayNameEn: form.displayNameEn.trim(),
          icon: form.icon,
          colorHex: form.colorHex,
          defaultSeverity: form.defaultSeverity,
          alertTemplateVi: form.alertTemplateVi.trim(),
          aiStrategyType: form.aiStrategyType,
          aiRuleMetadata,
          defaultParams,
          sortOrder: Number(form.sortOrder) || 100,
        };
        await createMutation.mutateAsync(payload);
        toast.success(isVi ? "Đã thêm quy tắc mới vào danh mục" : "Rule added to catalog");
      }
      setModalOpen(false);
    } catch (err: any) {
      toast.error(
        err?.message || (isVi ? "Không thể lưu quy tắc" : "Failed to save rule"),
      );
    }
  };

  const handleToggleArchive = async (rule: SafetyRuleCatalogItem) => {
    if (!rule.id) return;
    try {
      await archiveMutation.mutateAsync({
        id: rule.id,
        isArchived: !rule.isArchived,
      });
      toast.success(
        rule.isArchived
          ? isVi
            ? "Đã khôi phục quy tắc"
            : "Rule restored"
          : isVi
            ? "Đã lưu trữ quy tắc (bảo toàn dữ liệu lịch sử)"
            : "Rule archived (history preserved)",
      );
    } catch (err: any) {
      toast.error(err?.message || (isVi ? "Thao tác thất bại" : "Action failed"));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/40 bg-surface p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 mr-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">
              {t("ruleCatalog.title")}
            </h3>
          </div>
          {(["ALL", ...CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                categoryFilter === cat
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted/40 text-muted-foreground hover:text-foreground"
              }`}
            >
              {cat === "ALL" ? (isVi ? "Tất cả" : "All") : getCategoryLabel(cat, isVi)}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="rounded border-border"
            />
            {isVi ? "Hiện mục đã lưu trữ" : "Show archived"}
          </label>
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-3.5 w-3.5 mr-1" />
            {isVi ? "Thêm quy tắc" : "Add rule"}
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="rounded-2xl border border-border/40 bg-surface p-8 text-center text-sm text-muted-foreground">
          {isVi ? "Đang tải danh mục quy tắc..." : "Loading rule catalog..."}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border/40 bg-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border/40 text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-semibold">{isVi ? "Quy tắc" : "Rule"}</th>
                <th className="px-3 py-3 font-semibold">{isVi ? "Nhóm" : "Category"}</th>
                <th className="px-3 py-3 font-semibold">{isVi ? "Mức độ" : "Severity"}</th>
                <th className="px-3 py-3 font-semibold">{isVi ? "Thông số mặc định" : "Defaults"}</th>
                <th className="px-3 py-3 font-semibold">{isVi ? "Trạng thái" : "Status"}</th>
                <th className="px-4 py-3 text-right font-semibold">{isVi ? "Thao tác" : "Actions"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/30">
              {filtered.map((rule) => (
                <tr key={rule.code} className={rule.isArchived ? "opacity-60" : ""}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/40"
                        style={{
                          backgroundColor: `${rule.colorHex}18`,
                          color: rule.colorHex,
                        }}
                      >
                        <RuleIcon name={rule.icon} className="h-4 w-4" />
                      </span>
                      <div>
                        <div className="font-semibold text-foreground">
                          {isVi ? rule.displayNameVi : rule.displayNameEn}
                        </div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {rule.code}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <Badge variant="outline">{getCategoryLabel(rule.category, isVi)}</Badge>
                  </td>
                  <td className="px-3 py-3">
                    <Badge variant="secondary">{rule.defaultSeverity}</Badge>
                  </td>
                  <td className="px-3 py-3 font-mono text-[11px] text-muted-foreground">
                    {rule.defaultParams.confirmationSeconds}s · {rule.defaultParams.cooldownSeconds}s ·{" "}
                    {Number(rule.defaultParams.minConfidence).toFixed(2)}
                  </td>
                  <td className="px-3 py-3">
                    {rule.isArchived ? (
                      <Badge variant="outline">{isVi ? "Đã lưu trữ" : "Archived"}</Badge>
                    ) : rule.defaultParams.enabled ? (
                      <Badge variant="default">{isVi ? "Bật mặc định" : "Default on"}</Badge>
                    ) : (
                      <Badge variant="secondary">{isVi ? "Tắt mặc định" : "Default off"}</Badge>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={!rule.id}
                        onClick={() => openEdit(rule)}
                        title={isVi ? "Chỉnh sửa" : "Edit"}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={!rule.id}
                        onClick={() => void handleToggleArchive(rule)}
                        title={
                          rule.isArchived
                            ? isVi
                              ? "Khôi phục"
                              : "Restore"
                            : isVi
                              ? "Lưu trữ"
                              : "Archive"
                        }
                      >
                        {rule.isArchived ? (
                          <RotateCcw className="h-3.5 w-3.5" />
                        ) : (
                          <Archive className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={modalOpen}
        onOpenChange={setModalOpen}
        title={
          editingRule
            ? isVi
              ? `Chỉnh sửa quy tắc ${editingRule.code}`
              : `Edit rule ${editingRule.code}`
            : isVi
              ? "Thêm quy tắc an toàn mới"
              : "Create safety rule"
        }
        size="lg"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              {isVi ? "Hủy" : "Cancel"}
            </Button>
            <Button
              onClick={() => void handleSubmit()}
              disabled={createMutation.isPending || updateMutation.isPending}
            >
              {isVi ? "Lưu quy tắc" : "Save rule"}
            </Button>
          </div>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="mb-1 block font-medium">{isVi ? "Mã quy tắc" : "Rule code"}</label>
            <Input
              value={form.code}
              disabled={Boolean(editingRule)}
              onChange={(e) => setForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
              placeholder="NO_GLOVES"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium">{isVi ? "Nhóm" : "Category"}</label>
            <select
              value={form.category}
              onChange={(e) => setForm((p) => ({ ...p, category: e.target.value as RuleCategory }))}
              className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {getCategoryLabel(c, isVi)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block font-medium">{isVi ? "Tên tiếng Việt" : "Vietnamese name"}</label>
            <Input
              value={form.displayNameVi}
              onChange={(e) => setForm((p) => ({ ...p, displayNameVi: e.target.value }))}
              placeholder="Thiếu khẩu trang"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium">{isVi ? "Tên tiếng Anh" : "English name"}</label>
            <Input
              value={form.displayNameEn}
              onChange={(e) => setForm((p) => ({ ...p, displayNameEn: e.target.value }))}
              placeholder="No Mask"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium">{isVi ? "Biểu tượng" : "Icon"}</label>
            <select
              value={form.icon}
              onChange={(e) => setForm((p) => ({ ...p, icon: e.target.value }))}
              className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs"
            >
              {AVAILABLE_RULE_ICONS.map((icon) => (
                <option key={icon} value={icon}>
                  {icon}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block font-medium">{isVi ? "Màu sắc" : "Color"}</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={form.colorHex}
                onChange={(e) => setForm((p) => ({ ...p, colorHex: e.target.value }))}
                className="h-9 w-12 rounded border border-border"
              />
              <Input
                value={form.colorHex}
                onChange={(e) => setForm((p) => ({ ...p, colorHex: e.target.value }))}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-medium">{isVi ? "Mức độ mặc định" : "Default severity"}</label>
            <select
              value={form.defaultSeverity}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  defaultSeverity: e.target.value as RuleFormState["defaultSeverity"],
                }))
              }
              className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs"
            >
              {SEVERITIES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block font-medium">{isVi ? "Chiến lược AI" : "AI strategy"}</label>
            <select
              value={form.aiStrategyType}
              onChange={(e) =>
                setForm((p) => ({ ...p, aiStrategyType: e.target.value as AiStrategyType }))
              }
              className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs"
            >
              {STRATEGIES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block font-medium">{isVi ? "Lớp AI mục tiêu" : "Target AI class"}</label>
            <Input
              value={form.targetClass}
              onChange={(e) => setForm((p) => ({ ...p, targetClass: e.target.value }))}
              placeholder="safety_mask"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium">{isVi ? "Thời gian xác nhận (giây)" : "Confirm (s)"}</label>
            <Input
              type="number"
              min={0.5}
              max={60}
              step={0.5}
              value={form.confirmationSeconds}
              onChange={(e) =>
                setForm((p) => ({ ...p, confirmationSeconds: Number(e.target.value) }))
              }
            />
          </div>
          <div>
            <label className="mb-1 block font-medium">{isVi ? "Chống lặp (giây)" : "Cooldown (s)"}</label>
            <Input
              type="number"
              min={1}
              max={3600}
              step={1}
              value={form.cooldownSeconds}
              onChange={(e) =>
                setForm((p) => ({ ...p, cooldownSeconds: Number(e.target.value) }))
              }
            />
          </div>
          <div>
            <label className="mb-1 block font-medium">{isVi ? "Độ tin cậy tối thiểu" : "Min confidence"}</label>
            <Input
              type="number"
              min={0.05}
              max={0.99}
              step={0.05}
              value={form.minConfidence}
              onChange={(e) =>
                setForm((p) => ({ ...p, minConfidence: Number(e.target.value) }))
              }
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block font-medium">{isVi ? "Mẫu câu cảnh báo" : "Alert template"}</label>
            <Input
              value={form.alertTemplateVi}
              onChange={(e) => setForm((p) => ({ ...p, alertTemplateVi: e.target.value }))}
            />
          </div>
          <label className="sm:col-span-2 flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.defaultEnabled}
              onChange={(e) => setForm((p) => ({ ...p, defaultEnabled: e.target.checked }))}
              className="rounded border-border"
            />
            {isVi ? "Bật mặc định khi tạo công trường mới" : "Enabled by default for new sites"}
          </label>
        </div>
      </Modal>
    </div>
  );
}

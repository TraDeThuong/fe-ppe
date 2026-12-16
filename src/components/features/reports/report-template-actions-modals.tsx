"use client";

import { useEffect, useMemo, useState } from "react";
import { FilePlus2, Pencil, RefreshCw, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/form";
import {
  Select,
  type SelectOption,
} from "@/components/ui/form/selection-controls/select";
import { useReportTemplates } from "@/hooks/reporting";
import {
  generateUniqueEntityCode,
  isCodeTaken,
  sanitizeManualCode,
} from "@/lib/code-generator";
import { useLocale } from "@/providers/locale-provider";
import type {
  CreateReportTemplateDto,
  ReportTemplateDto,
  UpdateReportTemplateDto,
} from "@/types";

export interface CreateReportTemplateModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  loading?: boolean;
  onSubmit: (dto: CreateReportTemplateDto) => Promise<unknown>;
}

const FILE_TYPE_OPTIONS: SelectOption[] = [
  { value: "PDF", label: "PDF" },
  { value: "EXCEL", label: "EXCEL (.xlsx)" },
  { value: "CSV", label: "CSV" },
  { value: "JSON", label: "JSON" },
];

export function CreateReportTemplateModal({
  open,
  onOpenChange,
  loading = false,
  onSubmit,
}: CreateReportTemplateModalProps) {
  const { t, locale } = useLocale();
  const isVi = locale === "vi-VN";
  const { data: existingTemplates = [] } = useReportTemplates({ enabled: open });
  const existingTemplateCodes = useMemo(
    () => existingTemplates.map((tpl) => tpl.code),
    [existingTemplates],
  );

  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [isCodeManual, setIsCodeManual] = useState(false);
  const [fileType, setFileType] = useState("PDF");
  const [version, setVersion] = useState("1.0.0");
  const [description, setDescription] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setName("");
      setCode("");
      setIsCodeManual(false);
      setFileType("PDF");
      setVersion("1.0.0");
      setDescription("");
      setFormError(null);
      return;
    }
    setCode((prev) => {
      if (prev.trim() && !isCodeTaken(prev, existingTemplateCodes)) return prev;
      return generateUniqueEntityCode({
        prefix: "RPT",
        extraHint: fileType,
        nameHint: name,
        existingCodes: existingTemplateCodes,
        lowercase: true,
      });
    });
  }, [open, existingTemplateCodes]);

  const handleRandomizeCode = () => {
    const nextCode = generateUniqueEntityCode({
      prefix: "RPT",
      extraHint: fileType,
      nameHint: name,
      existingCodes: [...existingTemplateCodes, code],
      lowercase: true,
    });
    setCode(nextCode);
    setIsCodeManual(false);
    setFormError(null);
  };

  const isDuplicateCode = useMemo(
    () => Boolean(code.trim()) && isCodeTaken(code, existingTemplateCodes),
    [code, existingTemplateCodes],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const sanitizedManual = sanitizeManualCode(code, "dotted");
    const finalCode =
      sanitizedManual.length >= 2
        ? sanitizedManual
        : generateUniqueEntityCode({
            prefix: "RPT",
            extraHint: fileType,
            nameHint: name,
            existingCodes: existingTemplateCodes,
            lowercase: true,
          });

    if (isCodeTaken(finalCode, existingTemplateCodes)) {
      setFormError(
        isVi
          ? `Mã mẫu báo cáo "${finalCode}" đã tồn tại. Vui lòng nhập mã khác hoặc bấm Random mã.`
          : `Template code "${finalCode}" already exists. Please enter another code or click Randomize.`,
      );
      return;
    }

    setFormError(null);
    try {
      await onSubmit({
        name: name.trim(),
        code: finalCode,
        fileType,
        version: version.trim() || "1.0.0",
        description: description.trim() || undefined,
      });
      onOpenChange(false);
    } catch {
      // Lỗi đã được xử lý và hiển thị bởi mutation toast
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={isVi ? "Tạo Mẫu Báo cáo mới" : "Create Report Template"}
      description={
        isVi
          ? "Thiết lập cấu hình tên, mã định danh, định dạng tệp và phiên bản cho mẫu báo cáo chuẩn."
          : "Configure name, identifier code, output format, and version for this report template."
      }
      size="md"
      footer={
        <div className="flex w-full justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            disabled={loading}
            onClick={() => onOpenChange(false)}
          >
            {t("common.cancel")}
          </Button>
          <Button
            form="create-report-template-form"
            type="submit"
            variant="primary"
            disabled={loading || isDuplicateCode}
            className="gap-1.5"
          >
            <FilePlus2 className="h-4 w-4" />
            <span>{isVi ? "Tạo mẫu" : "Create Template"}</span>
          </Button>
        </div>
      }
    >
      <form id="create-report-template-form" onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div
            role="alert"
            className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs font-medium text-danger"
          >
            {formError}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="create-tpl-name" className="text-xs font-bold text-foreground">
              {isVi ? "Tên mẫu *" : "Template Name *"}
            </label>
            <Input
              id="create-tpl-name"
              name="name"
              required
              minLength={2}
              maxLength={150}
              value={name}
              onChange={(e) => {
                const nextName = e.target.value;
                setName(nextName);
                if (!isCodeManual) {
                  setCode(
                    generateUniqueEntityCode({
                      prefix: "RPT",
                      extraHint: fileType,
                      nameHint: nextName,
                      existingCodes: existingTemplateCodes,
                      lowercase: true,
                    }),
                  );
                }
                if (formError) setFormError(null);
              }}
              placeholder={isVi ? "Báo cáo Tuân thủ Tuần" : "Weekly Compliance"}
            />
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="create-tpl-code" className="text-xs font-bold text-foreground">
                {isVi ? "Mã mẫu" : "Template Code"}
              </label>
              <button
                type="button"
                onClick={handleRandomizeCode}
                disabled={loading}
                className="inline-flex items-center gap-1 rounded-lg border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary hover:bg-primary/20 transition disabled:opacity-50"
                title={
                  isVi
                    ? "Tạo mã mẫu báo cáo ngẫu nhiên không trùng"
                    : "Generate a unique random report template code"
                }
              >
                <RefreshCw className="h-3 w-3" />
                <span>{isVi ? "Tạo mã mới" : "Randomize"}</span>
              </button>
            </div>
            <Input
              id="create-tpl-code"
              name="code"
              maxLength={50}
              value={code}
              error={isDuplicateCode}
              onChange={(e) => {
                const nextVal = e.target.value;
                setCode(nextVal);
                setIsCodeManual(Boolean(nextVal.trim()));
                if (formError) setFormError(null);
              }}
              placeholder={
                isVi
                  ? "Tự động sinh nếu bỏ trống"
                  : "Auto-generated if blank"
              }
            />
            {isDuplicateCode && (
              <p className="text-[11px] font-medium text-danger">
                {isVi
                  ? "Mã này đã tồn tại. Bấm 'Tạo mã mới' để đổi mã khác."
                  : "This code already exists. Click 'Randomize' to generate a unique code."}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor="create-tpl-filetype" className="text-xs font-bold text-foreground">
              {isVi ? "Định dạng tệp" : "File Format"}
            </label>
            <Select
              id="create-tpl-filetype"
              size="sm"
              options={FILE_TYPE_OPTIONS}
              value={fileType}
              onValueChange={(nextType) => {
                setFileType(nextType);
                if (!isCodeManual) {
                  setCode(
                    generateUniqueEntityCode({
                      prefix: "RPT",
                      extraHint: nextType,
                      nameHint: name,
                      existingCodes: existingTemplateCodes,
                      lowercase: true,
                    }),
                  );
                }
              }}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="create-tpl-version" className="text-xs font-bold text-foreground">
              {isVi ? "Phiên bản" : "Version"}
            </label>
            <Input
              id="create-tpl-version"
              name="version"
              required
              pattern="^v?\d+\.\d+\.\d+$"
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              placeholder="1.0.0"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor="create-tpl-description" className="text-xs font-bold text-foreground">
            {isVi ? "Mô tả" : "Description"}
          </label>
          <Textarea
            id="create-tpl-description"
            name="description"
            rows={3}
            maxLength={500}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
      </form>
    </Dialog>
  );
}

export interface EditReportTemplateModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  template: ReportTemplateDto | null;
  loading?: boolean;
  onSubmit: (id: string, dto: UpdateReportTemplateDto) => Promise<unknown>;
}

export function EditReportTemplateModal({
  open,
  onOpenChange,
  template,
  loading = false,
  onSubmit,
}: EditReportTemplateModalProps) {
  const { t, locale } = useLocale();
  const isVi = locale === "vi-VN";

  const [name, setName] = useState("");
  const [fileType, setFileType] = useState("PDF");
  const [version, setVersion] = useState("1.0.0");
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">("ACTIVE");
  const [description, setDescription] = useState("");

  useEffect(() => {
    if (open && template) {
      setName(template.name || "");
      setFileType(String(template.fileType || "PDF").toUpperCase());
      setVersion(template.version || "1.0.0");
      setStatus(
        String(template.status || "ACTIVE").toUpperCase() === "INACTIVE"
          ? "INACTIVE"
          : "ACTIVE",
      );
      setDescription(template.description || "");
    }
  }, [open, template]);

  if (!template) return null;

  const statusOptions: SelectOption[] = [
    { value: "ACTIVE", label: isVi ? "Đang kích hoạt" : "Active" },
    { value: "INACTIVE", label: isVi ? "Tạm ngưng" : "Inactive" },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await onSubmit(template.id, {
        name: name.trim(),
        fileType,
        version: version.trim() || "1.0.0",
        status,
        description: description.trim() ? description.trim() : null,
      });
      onOpenChange(false);
    } catch {
      // Lỗi đã được xử lý và hiển thị bởi mutation toast
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={isVi ? "Cập nhật Mẫu Báo cáo" : "Update Report Template"}
      description={
        isVi
          ? `Mã mẫu: ${template.code}`
          : `Template code: ${template.code}`
      }
      size="md"
      footer={
        <div className="flex w-full justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            disabled={loading}
            onClick={() => onOpenChange(false)}
          >
            {t("common.cancel")}
          </Button>
          <Button
            form="edit-report-template-form"
            type="submit"
            variant="primary"
            disabled={loading}
            className="gap-1.5"
          >
            <Save className="h-4 w-4" />
            <span>{t("common.save")}</span>
          </Button>
        </div>
      }
    >
      <form id="edit-report-template-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1">
          <label htmlFor="edit-tpl-name" className="text-xs font-bold text-foreground">
            {isVi ? "Tên mẫu *" : "Template Name *"}
          </label>
          <Input
            id="edit-tpl-name"
            name="name"
            required
            minLength={2}
            maxLength={150}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <label htmlFor="edit-tpl-filetype" className="text-xs font-bold text-foreground">
              {isVi ? "Định dạng tệp" : "File Format"}
            </label>
            <Select
              id="edit-tpl-filetype"
              size="sm"
              options={FILE_TYPE_OPTIONS}
              value={fileType}
              onValueChange={setFileType}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="edit-tpl-version" className="text-xs font-bold text-foreground">
              {isVi ? "Phiên bản" : "Version"}
            </label>
            <Input
              id="edit-tpl-version"
              name="version"
              required
              pattern="^v?\d+\.\d+\.\d+$"
              value={version}
              onChange={(e) => setVersion(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="edit-tpl-status" className="text-xs font-bold text-foreground">
              {isVi ? "Trạng thái" : "Status"}
            </label>
            <Select
              id="edit-tpl-status"
              size="sm"
              options={statusOptions}
              value={status}
              onValueChange={(next) =>
                setStatus(next === "INACTIVE" ? "INACTIVE" : "ACTIVE")
              }
            />
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor="edit-tpl-description" className="text-xs font-bold text-foreground">
            {isVi ? "Mô tả" : "Description"}
          </label>
          <Textarea
            id="edit-tpl-description"
            name="description"
            rows={3}
            maxLength={500}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
      </form>
    </Dialog>
  );
}


"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Cpu, Layers, Plus, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/form";
import {
  Select,
  type SelectOption,
} from "@/components/ui/form/selection-controls/select";
import { useAiModelDetail } from "@/hooks/ai-metrics";
import {
  generateUniqueEntityCode,
  isCodeTaken,
  sanitizeManualCode,
} from "@/lib/code-generator";
import { useLocale } from "@/providers/locale-provider";
import type {
  AiModelDto,
  CreateAiModelDto,
  CreateAiModelVersionDto,
} from "@/types";

export const MODEL_CODE_REGEX = /^[a-zA-Z0-9._-]+$/;
export const SEMVER_REGEX = /^v?\d+\.\d+\.\d+$/;
export const INPUT_SIZE_REGEX = /^\d+x\d+$/i;
export const MODEL_PATH_REGEX =
  /^(s3:\/\/[a-zA-Z0-9_-]+\/|models\/)(?!.*\.\.)[a-zA-Z0-9._/-]+\.(pt|onnx|engine|tflite|bin)$/i;

export function formatVersionTag(version: string): string {
  const clean = version.trim().replace(/^v/i, "");
  return clean ? `v${clean}` : version;
}

export function suggestNextVersion(model?: AiModelDto): string {
  const existing = (model?.versions ?? []).map((v) => v.version.trim());
  if (existing.length === 0) return "1.0.0";

  const existingSet = new Set(existing.map((v) => v.replace(/^v/i, "")));
  let best: [number, number, number] | null = null;

  for (const raw of existing) {
    const match = raw.match(/^v?(\d+)\.(\d+)\.(\d+)$/i);
    if (!match) continue;
    const tuple: [number, number, number] = [
      Number(match[1]),
      Number(match[2]),
      Number(match[3]),
    ];
    if (
      !best ||
      tuple[0] > best[0] ||
      (tuple[0] === best[0] && tuple[1] > best[1]) ||
      (tuple[0] === best[0] && tuple[1] === best[1] && tuple[2] > best[2])
    ) {
      best = tuple;
    }
  }

  if (!best) return "1.0.0";

  let [major, minor, patch] = best;
  let candidate = `${major}.${minor}.${patch + 1}`;
  while (existingSet.has(candidate)) {
    patch += 1;
    candidate = `${major}.${minor}.${patch + 1}`;
  }
  return candidate;
}

function getTodayVietnamDate(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export interface CreateAiModelModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  loading?: boolean;
  onSubmit: (dto: CreateAiModelDto) => Promise<unknown>;
  models: AiModelDto[];
}

const MODEL_TYPE_OPTIONS: SelectOption[] = [
  { value: "OBJECT_DETECTION", label: "OBJECT_DETECTION" },
  { value: "TRACKING", label: "TRACKING" },
  { value: "CLASSIFICATION", label: "CLASSIFICATION" },
];

export function CreateAiModelModal({
  open,
  onOpenChange,
  loading = false,
  onSubmit,
  models,
}: CreateAiModelModalProps) {
  const { locale } = useLocale();
  const isVi = locale === "vi-VN";
  const existingModelCodes = useMemo(
    () => models.map((m) => m.code),
    [models],
  );

  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [isCodeManual, setIsCodeManual] = useState(false);
  const [modelType, setModelType] = useState("OBJECT_DETECTION");
  const [description, setDescription] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setName("");
      setCode("");
      setIsCodeManual(false);
      setModelType("OBJECT_DETECTION");
      setDescription("");
      setFormError(null);
      return;
    }
    setCode((prev) => {
      if (prev.trim() && !isCodeTaken(prev, existingModelCodes)) return prev;
      return generateUniqueEntityCode({
        prefix: "MDL",
        nameHint: name,
        existingCodes: existingModelCodes,
        lowercase: true,
      });
    });
  }, [open, existingModelCodes]);

  const handleRandomizeCode = () => {
    const nextCode = generateUniqueEntityCode({
      prefix: "MDL",
      nameHint: name,
      existingCodes: [...existingModelCodes, code],
      lowercase: true,
    });
    setCode(nextCode);
    setIsCodeManual(false);
    setFormError(null);
  };

  const isDuplicateCode = useMemo(
    () => Boolean(code.trim()) && isCodeTaken(code, existingModelCodes),
    [code, existingModelCodes],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const sanitizedManual = sanitizeManualCode(code, "dotted");
    const trimmedCode =
      sanitizedManual.length >= 2
        ? sanitizedManual
        : generateUniqueEntityCode({
            prefix: "MDL",
            nameHint: trimmedName,
            existingCodes: existingModelCodes,
            lowercase: true,
          });

    if (trimmedName.length < 2) {
      setFormError(
        isVi
          ? "Tên mô hình phải có ít nhất 2 ký tự (không tính khoảng trắng)."
          : "Model name must be at least 2 non-whitespace characters.",
      );
      return;
    }

    if (trimmedCode.length < 2 || !MODEL_CODE_REGEX.test(trimmedCode)) {
      setFormError(
        isVi
          ? "Mã định danh chỉ gồm chữ cái, số và các ký tự . _ - (tối thiểu 2 ký tự)."
          : "Model code must be at least 2 characters (letters, digits, '.', '_', '-').",
      );
      return;
    }

    if (isCodeTaken(trimmedCode, existingModelCodes)) {
      setFormError(
        isVi
          ? `Mã mô hình "${trimmedCode}" đã tồn tại. Vui lòng nhập mã khác hoặc bấm Random mã.`
          : `Model code "${trimmedCode}" already exists. Please enter another code or click Randomize.`,
      );
      return;
    }

    setFormError(null);
    try {
      await onSubmit({
        name: trimmedName,
        code: trimmedCode,
        modelType,
        description: description.trim() || undefined,
      });
      setName("");
      setCode("");
      setIsCodeManual(false);
      setModelType("OBJECT_DETECTION");
      setDescription("");
      onOpenChange(false);
    } catch {
      // Lỗi đã được hiển thị qua mutation toast
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={isVi ? "Đăng ký Mô hình AI mới" : "Register New AI Model"}
      description="POST /api/v1/ai-models"
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs text-danger"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="text-xs font-bold text-foreground">
              {isVi ? "Tên mô hình *" : "Model Name *"}
            </label>
            <Input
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
                      prefix: "MDL",
                      nameHint: nextName,
                      existingCodes: existingModelCodes,
                      lowercase: true,
                    }),
                  );
                }
                if (formError) setFormError(null);
              }}
              placeholder="YOLOv11 PPE Detector"
            />
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-foreground">
                {isVi ? "Mã định danh" : "Model Code"}
              </label>
              <button
                type="button"
                onClick={handleRandomizeCode}
                disabled={loading}
                className="inline-flex items-center gap-1 rounded-lg border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary hover:bg-primary/20 transition disabled:opacity-50"
                title={
                  isVi
                    ? "Tự động tạo mã mô hình ngẫu nhiên không trùng"
                    : "Generate a unique random model code"
                }
              >
                <RefreshCw className="h-3 w-3" />
                <span>{isVi ? "Random mã" : "Randomize"}</span>
              </button>
            </div>
            <Input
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
                  ? "Tự động sinh nếu bỏ trống (VD: mdl-yolo11-8f2k)"
                  : "Auto-generated if blank (e.g., mdl-yolo11-8f2k)"
              }
            />
            {isDuplicateCode && (
              <p className="text-[11px] font-medium text-danger">
                {isVi
                  ? "Mã mô hình đã tồn tại. Bấm 'Random mã' để đổi mã mới."
                  : "This model code already exists. Click 'Randomize' to generate a unique code."}
              </p>
            )}
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-bold text-foreground">
            {isVi ? "Loại mô hình" : "Model Type"}
          </label>
          <Select
            size="sm"
            options={MODEL_TYPE_OPTIONS}
            value={modelType}
            onValueChange={setModelType}
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-bold text-foreground">
            {isVi ? "Mô tả" : "Description"}
          </label>
          <Textarea
            rows={3}
            maxLength={1000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            {isVi ? "Hủy" : "Cancel"}
          </Button>
          <Button type="submit" variant="primary" disabled={loading} className="gap-1.5">
            <Plus className="h-4 w-4" />
            <span>{isVi ? "Đăng ký" : "Register"}</span>
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export interface CreateModelVersionModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  models: AiModelDto[];
  defaultModelId?: string;
  loading?: boolean;
  onSubmit: (modelId: string, dto: CreateAiModelVersionDto) => Promise<unknown>;
}

export function CreateModelVersionModal({
  open,
  onOpenChange,
  models,
  defaultModelId,
  loading = false,
  onSubmit,
}: CreateModelVersionModalProps) {
  const { locale } = useLocale();
  const isVi = locale === "vi-VN";

  const [modelId, setModelId] = useState(defaultModelId || models[0]?.id || "");
  const [version, setVersion] = useState("1.0.0");
  const [modelPath, setModelPath] = useState("models/yolo11s_joint_phase3.pt");
  const [framework, setFramework] = useState("PyTorch");
  const [inputSize, setInputSize] = useState("640x640");
  const [formError, setFormError] = useState<string | null>(null);

  const selectedModel = useMemo(
    () => models.find((m) => m.id === (modelId || models[0]?.id)),
    [models, modelId],
  );

  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const initialModelId =
        (defaultModelId && models.some((m) => m.id === defaultModelId)
          ? defaultModelId
          : models[0]?.id) ?? "";
      const targetModel = models.find((m) => m.id === initialModelId);
      setModelId(initialModelId);
      setVersion(suggestNextVersion(targetModel));
      setModelPath("models/yolo11s_joint_phase3.pt");
      setFramework("PyTorch");
      setInputSize("640x640");
      setFormError(null);
    }
    wasOpenRef.current = open;
  }, [open, defaultModelId, models]);

  const handleModelChange = (nextId: string) => {
    setModelId(nextId);
    const nextModel = models.find((m) => m.id === nextId);
    setVersion(suggestNextVersion(nextModel));
    setFormError(null);
  };

  const modelOptions: SelectOption[] = useMemo(
    () => models.map((m) => ({ value: m.id, label: `${m.name} (${m.code})` })),
    [models],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = modelId || models[0]?.id;
    if (!targetId) return;

    const trimmedVersion = version.trim();
    const trimmedPath = modelPath.trim();
    const trimmedInputSize = inputSize.trim() || "640x640";

    if (!SEMVER_REGEX.test(trimmedVersion)) {
      setFormError(
        isVi
          ? "Phiên bản phải theo chuẩn SemVer (ví dụ: 1.0.1 hoặc v1.2.0)."
          : "Version must follow SemVer format (e.g. 1.0.1 or v1.2.0).",
      );
      return;
    }

    const normalizedVersion = trimmedVersion.replace(/^v/i, "");
    const isDuplicate = (selectedModel?.versions ?? []).some(
      (v) => v.version.trim().replace(/^v/i, "") === normalizedVersion,
    );
    if (isDuplicate) {
      setFormError(
        isVi
          ? `Phiên bản ${formatVersionTag(trimmedVersion)} đã tồn tại trên mô hình này. Vui lòng chọn số phiên bản khác.`
          : `Version ${formatVersionTag(trimmedVersion)} already exists for this model.`,
      );
      return;
    }

    if (!INPUT_SIZE_REGEX.test(trimmedInputSize)) {
      setFormError(
        isVi
          ? "Input Size phải có định dạng WxH (ví dụ: 640x640)."
          : "Input size must be in WxH format (e.g. 640x640).",
      );
      return;
    }

    if (!trimmedPath || !MODEL_PATH_REGEX.test(trimmedPath)) {
      setFormError(
        isVi
          ? "Weight Path bắt buộc bắt đầu bằng models/ hoặc s3://<bucket>/ và kết thúc bằng .pt, .onnx, .engine, .tflite hoặc .bin (không chứa '..')."
          : "Weight Path must start with models/ or s3://<bucket>/ and end in .pt, .onnx, .engine, .tflite, or .bin (no '..').",
      );
      return;
    }

    setFormError(null);
    try {
      await onSubmit(targetId, {
        version: normalizedVersion,
        modelPath: trimmedPath,
        framework: framework.trim() || "PyTorch",
        inputSize: trimmedInputSize,
      });
      onOpenChange(false);
    } catch {
      // Lỗi đã được hiển thị qua mutation toast
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={isVi ? "Thêm Phiên bản Model (Version)" : "Register Model Version"}
      description="POST /api/v1/ai-models/:id/versions"
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs text-danger"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="text-xs font-bold text-foreground">AI Model *</label>
            <Select
              size="sm"
              options={modelOptions}
              value={modelId || models[0]?.id || ""}
              onValueChange={handleModelChange}
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold text-foreground">
              Version (SemVer) *
            </label>
            <Input
              required
              pattern="^v?\d+\.\d+\.\d+$"
              value={version}
              onChange={(e) => {
                setVersion(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="1.2.0"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1 sm:col-span-1">
            <label className="text-xs font-bold text-foreground">Framework</label>
            <Input
              value={framework}
              onChange={(e) => setFramework(e.target.value)}
              placeholder="PyTorch / TensorRT"
            />
          </div>
          <div className="space-y-1 sm:col-span-1">
            <label className="text-xs font-bold text-foreground">Input Size</label>
            <Input
              pattern="^\d+x\d+$"
              value={inputSize}
              onChange={(e) => {
                setInputSize(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="640x640"
            />
          </div>
          <div className="space-y-1 sm:col-span-1">
            <label className="text-xs font-bold text-foreground">
              Weight Path *
            </label>
            <Input
              required
              value={modelPath}
              onChange={(e) => {
                setModelPath(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="models/yolo11_ppe.pt"
            />
            <p className="text-[10px] text-muted-foreground">
              {isVi
                ? "models/... hoặc s3://<bucket>/... (.pt, .onnx, .engine, .tflite, .bin)"
                : "models/... or s3://<bucket>/... (.pt, .onnx, .engine, .tflite, .bin)"}
            </p>
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            {isVi ? "Hủy" : "Cancel"}
          </Button>
          <Button type="submit" variant="primary" disabled={loading || models.length === 0}>
            {isVi ? "Thêm phiên bản" : "Create Version"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export interface ModelDetailModalProps {
  modelId: string | null;
  onClose: () => void;
}

export function ModelDetailModal({ modelId, onClose }: ModelDetailModalProps) {
  const { locale } = useLocale();
  const isVi = locale === "vi-VN";
  const { data: model, isLoading } = useAiModelDetail(modelId || "");

  return (
    <Dialog
      open={Boolean(modelId)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={model?.name || (isVi ? "Chi tiết Mô hình AI" : "AI Model Detail")}
      description={model ? `${model.code} · ${model.modelType}` : ""}
      size="lg"
    >
      {isLoading ? (
        <div className="h-36 animate-pulse rounded-2xl bg-surface-elevated/40" />
      ) : !model ? (
        <p className="text-xs text-muted-foreground">No model data</p>
      ) : (
        <div className="space-y-4 text-xs">
          {model.description && (
            <p className="rounded-xl p-3 text-muted-foreground shadow-nm-inset">
              {model.description}
            </p>
          )}
          <div className="space-y-2">
            <h5 className="flex items-center gap-1.5 font-bold text-foreground">
              <Layers className="h-4 w-4 text-primary" />
              <span>
                {isVi
                  ? `Phiên bản đã đăng ký (${model.versions?.length ?? 0})`
                  : `Registered Versions (${model.versions?.length ?? 0})`}
              </span>
            </h5>
            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {(model.versions || []).map((v) => (
                <div
                  key={v.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/20 bg-surface p-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Cpu className="h-3.5 w-3.5 text-primary" />
                      <span className="font-mono font-bold text-foreground">
                        {formatVersionTag(v.version)}
                      </span>
                      <Badge variant={v.status === "DEPLOYED" ? "success" : "default"}>
                        {v.status}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {v.framework} · {v.inputSize} {v.modelPath ? `· ${v.modelPath}` : ""}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </Dialog>
  );
}

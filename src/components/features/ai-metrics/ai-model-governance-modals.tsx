"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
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
import { useRuleCatalog } from "@/providers/rule-catalog-provider";
import { aiTestService } from "@/services/ai-test.service";
import { DEFAULT_MODEL_CAPABILITIES } from "@/types/rule-catalog.types";
import type {
  AiModelDto,
  CreateAiModelDto,
  CreateAiModelVersionDto,
} from "@/types";
import type { ModelInfo } from "@/types/ai-test.types";

export const MODEL_CODE_REGEX = /^[a-zA-Z0-9._-]+$/;
export const SEMVER_REGEX = /^v?\d+\.\d+\.\d+$/;
export const INPUT_SIZE_REGEX = /^\d+x\d+$/i;
export const MODEL_PATH_REGEX =
  /^models\/(?!.*\.\.)[a-zA-Z0-9._/-]+\.(pt|onnx)$/i;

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

export interface CreateAiModelModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  loading?: boolean;
  onSubmit: (dto: CreateAiModelDto) => Promise<unknown>;
  models: AiModelDto[];
}

function getLocalizedModelType(type: string, isVi: boolean): string {
  switch (type) {
    case "OBJECT_DETECTION":
      return isVi ? "Phát hiện đối tượng" : "Object Detection";
    case "TRACKING":
      return isVi ? "Theo dõi đối tượng" : "Object Tracking";
    case "CLASSIFICATION":
      return isVi ? "Phân loại hình ảnh" : "Image Classification";
    default:
      return type;
  }
}

export function CreateAiModelModal({
  open,
  onOpenChange,
  loading = false,
  onSubmit,
  models,
}: CreateAiModelModalProps) {
  const { locale } = useLocale();
  const isVi = locale === "vi-VN";
  const fieldPrefix = useId().replace(/:/g, "");
  const modelTypeOptions = useMemo<SelectOption[]>(
    () => [
      { value: "OBJECT_DETECTION", label: getLocalizedModelType("OBJECT_DETECTION", isVi) },
      { value: "TRACKING", label: getLocalizedModelType("TRACKING", isVi) },
      { value: "CLASSIFICATION", label: getLocalizedModelType("CLASSIFICATION", isVi) },
    ],
    [isVi],
  );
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
      description={
        isVi
          ? "Khai báo mô hình mới trong danh mục quản trị AI."
          : "Register a new AI model family in the governance catalog."
      }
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
            <label htmlFor={`${fieldPrefix}-name`} className="text-xs font-bold text-foreground">
              {isVi ? "Tên mô hình *" : "Model Name *"}
            </label>
            <Input
              id={`${fieldPrefix}-name`}
              name="modelName"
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
              <label htmlFor={`${fieldPrefix}-code`} className="text-xs font-bold text-foreground">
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
                <span>{isVi ? "Tạo mã mới" : "Randomize"}</span>
              </button>
            </div>
            <Input
              id={`${fieldPrefix}-code`}
              name="modelCode"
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
                  ? "Mã mô hình đã tồn tại. Bấm 'Tạo mã mới' để đổi mã."
                  : "This model code already exists. Click 'Randomize' to generate a unique code."}
              </p>
            )}
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor={`${fieldPrefix}-type`} className="text-xs font-bold text-foreground">
            {isVi ? "Loại mô hình" : "Model Type"}
          </label>
          <Select
            id={`${fieldPrefix}-type`}
            name="modelType"
            size="sm"
            options={modelTypeOptions}
            value={modelType}
            onValueChange={setModelType}
          />
        </div>

        <div className="space-y-1">
          <label htmlFor={`${fieldPrefix}-desc`} className="text-xs font-bold text-foreground">
            {isVi ? "Mô tả" : "Description"}
          </label>
          <Textarea
            id={`${fieldPrefix}-desc`}
            name="description"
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
  const { activeRules } = useRuleCatalog();
  const isVi = locale === "vi-VN";
  const fieldPrefix = useId().replace(/:/g, "");

  const [modelId, setModelId] = useState(defaultModelId || models[0]?.id || "");
  const [version, setVersion] = useState("1.0.0");
  const [modelPath, setModelPath] = useState("models/yolo11s_joint_phase3.pt");
  const [framework, setFramework] = useState("PyTorch");
  const [inputSize, setInputSize] = useState("640x640");
  const [supportedClassesText, setSupportedClassesText] = useState(
    DEFAULT_MODEL_CAPABILITIES.supportedClasses.join(", "),
  );
  const [supportedRuleCodes, setSupportedRuleCodes] = useState<string[]>([
    ...DEFAULT_MODEL_CAPABILITIES.supportedRuleCodes,
  ]);
  const [formError, setFormError] = useState<string | null>(null);
  const [availableWeights, setAvailableWeights] = useState<ModelInfo[]>([]);
  const [isLoadingWeights, setIsLoadingWeights] = useState(false);
  const [weightsError, setWeightsError] = useState(false);
  const [weightsReloadNonce, setWeightsReloadNonce] = useState(0);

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
      setSupportedClassesText(
        DEFAULT_MODEL_CAPABILITIES.supportedClasses.join(", "),
      );
      setSupportedRuleCodes([...DEFAULT_MODEL_CAPABILITIES.supportedRuleCodes]);
      setFormError(null);
    }
    wasOpenRef.current = open;
  }, [open, defaultModelId, models]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    let cancelled = false;
    setIsLoadingWeights(true);
    setWeightsError(false);

    aiTestService
      .getModels({ signal: controller.signal })
      .then((items) => {
        if (cancelled) return;
        const valid = items
          .map((item) => {
            const rawPath = (item.path || item.name || "").trim().replace(/\\/g, "/");
            const normalizedPath = rawPath.startsWith("models/") ? rawPath : `models/${rawPath}`;
            return { ...item, path: normalizedPath };
          })
          .filter((item) => MODEL_PATH_REGEX.test(item.path))
          .sort((a, b) => {
            if (Boolean(a.is_default) !== Boolean(b.is_default)) {
              return a.is_default ? -1 : 1;
            }
            return a.path.localeCompare(b.path);
          });

        setAvailableWeights(valid);
        if (valid.length > 0) {
          setModelPath((prev) =>
            valid.some((item) => item.path === prev) ? prev : valid[0].path,
          );
        }
      })
      .catch((err) => {
        if (cancelled || (err instanceof Error && err.name === "AbortError")) return;
        setAvailableWeights([]);
        setWeightsError(true);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingWeights(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [open, weightsReloadNonce]);

  const weightOptions: SelectOption[] = useMemo(
    () =>
      availableWeights.map((item) => {
        const fileName = item.path.replace(/^models\//, "");
        const sizeLabel =
          typeof item.size_mb === "number" && Number.isFinite(item.size_mb)
            ? ` (${item.size_mb} MB)`
            : "";
        const defaultTag = item.is_default
          ? isVi
            ? " · Mặc định"
            : " · Default"
          : "";
        return {
          value: item.path,
          label: `${fileName}${sizeLabel}${defaultTag}`,
        };
      }),
    [availableWeights, isVi],
  );

  const handleWeightPathChange = (nextPath: string) => {
    setModelPath(nextPath);
    if (/\.onnx$/i.test(nextPath) && framework.trim().toLowerCase() === "pytorch") {
      setFramework("ONNX");
    } else if (/\.pt$/i.test(nextPath) && framework.trim().toLowerCase() === "onnx") {
      setFramework("PyTorch");
    }
    if (formError) setFormError(null);
  };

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
          ? "Đường dẫn trọng số bắt buộc bắt đầu bằng models/ và kết thúc bằng .pt hoặc .onnx (không chứa '..')."
          : "Weight Path must start with models/ and end in .pt or .onnx (no '..').",
      );
      return;
    }

    const parsedClasses = Array.from(
      new Set(
        supportedClassesText
          .split(",")
          .map((c) => c.trim())
          .filter(Boolean),
      ),
    );

    setFormError(null);
    try {
      await onSubmit(targetId, {
        version: normalizedVersion,
        modelPath: trimmedPath,
        framework: framework.trim() || "PyTorch",
        inputSize: trimmedInputSize,
        capabilities: {
          modelFamily: "YOLO11",
          task: "OBJECT_DETECTION",
          supportedClasses:
            parsedClasses.length > 0
              ? parsedClasses
              : [...DEFAULT_MODEL_CAPABILITIES.supportedClasses],
          supportedRuleCodes,
        },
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
      title={isVi ? "Thêm Phiên bản Mô hình mới" : "Register Model Version"}
      description={
        isVi
          ? "Khai báo tệp trọng số và thông số đầu vào cho phiên bản mới."
          : "Register model weights and input parameters for a new version."
      }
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
            <label htmlFor={`${fieldPrefix}-model`} className="text-xs font-bold text-foreground">
              {isVi ? "Mô hình AI *" : "AI Model *"}
            </label>
            <Select
              id={`${fieldPrefix}-model`}
              name="modelId"
              size="sm"
              options={modelOptions}
              value={modelId || models[0]?.id || ""}
              onValueChange={handleModelChange}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor={`${fieldPrefix}-version`} className="text-xs font-bold text-foreground">
              {isVi ? "Phiên bản *" : "Version *"}
            </label>
            <Input
              id={`${fieldPrefix}-version`}
              name="version"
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

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor={`${fieldPrefix}-framework`} className="text-xs font-bold text-foreground">
              {isVi ? "Kiến trúc" : "Framework"}
            </label>
            <Input
              id={`${fieldPrefix}-framework`}
              name="framework"
              value={framework}
              onChange={(e) => setFramework(e.target.value)}
              placeholder="PyTorch / ONNX"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor={`${fieldPrefix}-input-size`} className="text-xs font-bold text-foreground">
              {isVi ? "Kích thước đầu vào" : "Input Size"}
            </label>
            <Input
              id={`${fieldPrefix}-input-size`}
              name="inputSize"
              pattern="^\d+x\d+$"
              value={inputSize}
              onChange={(e) => {
                setInputSize(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="640x640"
            />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={`${fieldPrefix}-weight-path`} className="text-xs font-bold text-foreground">
                {isVi ? "Đường dẫn trọng số *" : "Weight Path *"}
              </label>
              <button
                type="button"
                disabled={isLoadingWeights}
                onClick={() => setWeightsReloadNonce((n) => n + 1)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline disabled:opacity-50"
                title={isVi ? "Tải lại danh sách tệp model từ AI Service" : "Refresh model files from AI Service"}
              >
                <RefreshCw className={`h-3 w-3 ${isLoadingWeights ? "animate-spin" : ""}`} />
                <span>{isVi ? "Làm mới danh sách" : "Refresh list"}</span>
              </button>
            </div>
            {isLoadingWeights && weightOptions.length === 0 ? (
              <Select
                id={`${fieldPrefix}-weight-path`}
                name="modelPath"
                size="sm"
                disabled
                options={[]}
                placeholder={isVi ? "Đang tải danh sách model từ AI Service..." : "Loading model files from AI Service..."}
              />
            ) : !weightsError && weightOptions.length > 0 ? (
              <Select
                id={`${fieldPrefix}-weight-path`}
                name="modelPath"
                size="sm"
                options={weightOptions}
                value={weightOptions.some((opt) => opt.value === modelPath) ? modelPath : weightOptions[0].value}
                onValueChange={handleWeightPathChange}
              />
            ) : (
              <Input
                id={`${fieldPrefix}-weight-path`}
                name="modelPath"
                required
                value={modelPath}
                onChange={(e) => handleWeightPathChange(e.target.value)}
                placeholder="models/yolo11_ppe.pt"
              />
            )}
            <p className="text-[10px] text-muted-foreground">
              {weightsError
                ? isVi
                  ? "Không tải được danh sách từ AI Service — bạn có thể nhập tay đường dẫn models/... (.pt hoặc .onnx)."
                  : "Could not load files from AI Service — enter a local path models/... (.pt or .onnx)."
                : !isLoadingWeights && weightOptions.length === 0
                  ? isVi
                    ? "Chưa tìm thấy tệp .pt/.onnx trên AI Service — nhập tay đường dẫn models/..."
                    : "No .pt/.onnx files found on AI Service — enter models/... manually."
                  : isVi
                    ? `Chọn từ tệp .pt/.onnx có sẵn trên AI Service (${modelPath || "models/..."})`
                    : `Select from existing .pt/.onnx files on AI Service (${modelPath || "models/..."})`}
            </p>
          </div>
        </div>

        <div className="space-y-2.5 rounded-xl border border-border/30 bg-background/40 p-3">
          <div>
            <label
              htmlFor={`${fieldPrefix}-supported-classes`}
              className="mb-1 block text-xs font-semibold text-foreground"
            >
              {isVi
                ? "Các lớp đối tượng hỗ trợ (phân cách bằng dấu phẩy)"
                : "Supported classes (comma-separated)"}
            </label>
            <Input
              id={`${fieldPrefix}-supported-classes`}
              value={supportedClassesText}
              onChange={(e) => setSupportedClassesText(e.target.value)}
              placeholder="person, helmet, safety_vest, safety_gloves"
            />
          </div>
          <div>
            <p className="mb-1.5 text-xs font-semibold text-foreground">
              {isVi ? "Quy tắc an toàn hỗ trợ" : "Supported safety rules"}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {activeRules.map((rule) => {
                const checked = supportedRuleCodes.includes(rule.code);
                return (
                  <button
                    key={rule.code}
                    type="button"
                    onClick={() =>
                      setSupportedRuleCodes((prev) =>
                        prev.includes(rule.code)
                          ? prev.filter((c) => c !== rule.code)
                          : [...prev, rule.code],
                      )
                    }
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                      checked
                        ? "border-primary bg-primary/15 text-primary"
                        : "border-border/40 bg-surface text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {isVi ? rule.displayNameVi : rule.displayNameEn}
                  </button>
                );
              })}
            </div>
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
  const { t, locale } = useLocale();
  const isVi = locale === "vi-VN";
  const { data: model, isLoading } = useAiModelDetail(modelId || "");

  const renderVersionStatusLabel = (status: string) => {
    switch (status) {
      case "DEPLOYED":
      case "ACTIVE":
        return t("aiMetrics.governance.activeBadge");
      case "STAGING":
        return t("aiMetrics.governance.stagingBadge");
      case "DEVELOPMENT":
      case "CANDIDATE":
        return t("aiMetrics.governance.candidateBadge");
      default:
        return t("aiMetrics.governance.archivedBadge");
    }
  };

  return (
    <Dialog
      open={Boolean(modelId)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={model?.name || (isVi ? "Chi tiết Mô hình AI" : "AI Model Detail")}
      description={
        model ? `${model.code} · ${getLocalizedModelType(model.modelType, isVi)}` : ""
      }
      size="lg"
    >
      {isLoading ? (
        <div className="h-36 animate-pulse rounded-2xl bg-surface-elevated/40" />
      ) : !model ? (
        <p className="text-xs text-muted-foreground">
          {isVi ? "Không tìm thấy thông tin mô hình." : "No model data available."}
        </p>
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
                {t("aiMetrics.governance.versionsRegistered", {
                  count: model.versions?.length ?? 0,
                })}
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
                        {renderVersionStatusLabel(v.status)}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {v.framework} · {v.inputSize} {v.modelPath ? `· ${v.modelPath}` : ""}
                    </p>
                    {v.capabilities?.supportedRuleCodes &&
                      v.capabilities.supportedRuleCodes.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {v.capabilities.supportedRuleCodes.map((code) => (
                            <span
                              key={code}
                              className="rounded-md bg-primary/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-primary"
                            >
                              {code}
                            </span>
                          ))}
                        </div>
                      )}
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

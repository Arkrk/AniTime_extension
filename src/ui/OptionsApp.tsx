import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  ExternalLink,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  Server,
  Sparkles,
  Trash2,
  Tv,
  Undo2,
  Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  DEFAULT_EXTENSION_SETTINGS,
  STORAGE_KEY_SETTINGS,
  expandFolderTemplate,
  isBuiltInHostOriginPattern,
  loadImportedServices,
  loadSettings,
  normalizeEmwuiAutoAddUrl,
  sanitizeSettings,
  saveImportedServices,
  saveSettings,
  type ChannelMappingRule,
  type DateListRule,
  type DurationMaxMode,
  type EmwuiEndpoint,
  type ExtensionSettings,
  type ImportedServiceEntry,
  type RecFolderPresetSetting,
  type TriStateSetting,
} from "../shared";
import {
  MAX_CHANNEL_FILE_BYTES,
  mergeImportedServices,
  parseChannelScanFile,
} from "../channel-file-parser";
import { useSystemTheme } from "./use-system-theme";
import { ExtensionToaster } from "./ExtensionToaster";
import { EndpointSheet } from "./sheets/EndpointSheet";
import { ChannelMappingSheet } from "./sheets/ChannelMappingSheet";
import { DateListRuleSheet } from "./sheets/DateListRuleSheet";
import { RecFolderPresetSheet } from "./sheets/RecFolderPresetSheet";

const SELECT_DEFAULT_SENTINEL = "__default__";

const PREVIEW_SAMPLE_CONTEXT = {
  rawWorkName: "Re:ゼロから始める異世界生活（第4期）",
  seasonYear: 2026,
  seasonMonth: 4,
};

/**
 * Radix Select の sentinel 値と空文字列を相互変換する（SelectItem は空文字 value を許可しないため）
 * @param value 状態文字列
 * @returns Select 用 value
 */
function toSelectValue(value: string): string {
  return value === "" ? SELECT_DEFAULT_SENTINEL : value;
}

/**
 * Radix Select から受け取った値を状態文字列へ復元する
 * @param value Select 値
 * @returns 状態文字列（sentinel の場合は空文字）
 */
function fromSelectValue(value: string): string {
  return value === SELECT_DEFAULT_SENTINEL ? "" : value;
}

/**
 * 数値文字列入力を任意整数へパースする
 * @param raw 入力文字列
 * @returns 整数値または null
 */
function parseOptionalIntInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === "") {
    return null;
  }
  const num = Number(trimmed);
  return Number.isInteger(num) ? num : null;
}

/**
 * 時間絞り込みルール1件を人間が読みやすい要約ラベルへ整形する
 * @param rule 時間絞り込みルール
 * @returns 要約文字列
 */
function formatDateListRuleLabel(rule: DateListRule): string {
  const dayPart =
    rule.mode === "range"
      ? `${rule.startDayOfWeek}曜～${rule.endDayOfWeek}曜`
      : `${rule.days.join("・")}曜`;
  return `${dayPart} ${rule.startTime}～${rule.endTime}`;
}

/**
 * 登録済みエンドポイント一覧から必要なホスト権限パターンを抽出し、未付与分をリクエストする
 * @param endpoints エンドポイント一覧
 * @returns すべて許可済みの場合は true
 */
async function ensureEndpointPermissions(endpoints: EmwuiEndpoint[]): Promise<boolean> {
  const missing: string[] = [];
  const seen = new Set<string>();

  for (const ep of endpoints) {
    const normalized = normalizeEmwuiAutoAddUrl(ep.url);
    if (!normalized.ok) {
      continue;
    }
    if (isBuiltInHostOriginPattern(normalized.originPattern) || seen.has(normalized.originPattern)) {
      continue;
    }
    seen.add(normalized.originPattern);
    const granted = await chrome.permissions.contains({ origins: [normalized.originPattern] });
    if (!granted) {
      missing.push(normalized.originPattern);
    }
  }

  if (missing.length === 0) {
    return true;
  }
  return chrome.permissions.request({ origins: missing });
}

/**
 * 登録済みエンドポイントで使用されなくなった任意のホスト権限を回収する（最小権限維持）
 * @param endpoints 保存済みのエンドポイント一覧
 */
async function revokeUnusedEndpointPermissions(endpoints: EmwuiEndpoint[]): Promise<void> {
  const activeOrigins = new Set<string>();
  for (const ep of endpoints) {
    const normalized = normalizeEmwuiAutoAddUrl(ep.url);
    if (normalized.ok) {
      activeOrigins.add(normalized.originPattern);
    }
  }

  try {
    const current = await chrome.permissions.getAll();
    const unused = (current.origins ?? []).filter(
      (origin) => !isBuiltInHostOriginPattern(origin) && !activeOrigins.has(origin)
    );
    if (unused.length > 0) {
      await chrome.permissions.remove({ origins: unused });
    }
  } catch {
    // 権限回収は補助処理のため失敗しても保存処理自体は継続する
  }
}

/**
 * ファイル出力一覧の共通レンダリングブロック（通常・部分受信サービスの両方で再利用）
 * 内側コンテナ背景が bg-background のため、下部の追加ボタンも同じ bg-background で統一する
 * @param props プリセット一覧・追加/編集/削除ハンドラ
 */
function RecFolderPresetListBlock({
  presets,
  emptyText,
  addButtonLabel,
  onAdd,
  onEdit,
  onDelete,
}: {
  presets: RecFolderPresetSetting[];
  emptyText: string;
  addButtonLabel: string;
  onAdd: () => void;
  onEdit: (index: number) => void;
  onDelete: (index: number) => void;
}) {
  return (
    <div className="rounded-2xl border overflow-hidden bg-background">
      {presets.length === 0 ? (
        <div className="p-5 text-center text-sm text-muted-foreground">{emptyText}</div>
      ) : (
        <div className="divide-y divide-border">
          {presets.map((preset, index) => (
            <div key={index} className="p-4 flex items-center justify-between gap-4">
              <div className="min-w-0 flex-1 space-y-1.5">
                {(preset.writePlugIn || preset.recNamePlugIn) && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {preset.writePlugIn && (
                      <Badge variant="secondary" className="font-mono text-xs">
                        {preset.writePlugIn}
                      </Badge>
                    )}
                    {preset.recNamePlugIn && (
                      <Badge variant="secondary" className="font-mono text-xs">
                        {preset.recNamePlugIn}
                      </Badge>
                    )}
                  </div>
                )}
                <p className="text-sm font-mono break-all">
                  {preset.recFolder || "（デフォルト保存フォルダ）"}
                </p>
                {preset.recFolder && (
                  <p className="text-xs text-muted-foreground font-mono break-all">
                    例: {expandFolderTemplate(preset.recFolder, PREVIEW_SAMPLE_CONTEXT)}
                  </p>
                )}
                {preset.recNameOption && (
                  <p className="text-xs text-muted-foreground font-mono break-all">
                    ファイル名オプション: {preset.recNameOption}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="編集"
                  onClick={() => onEdit(index)}
                >
                  <Pencil />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="text-destructive hover:text-destructive"
                  aria-label="削除"
                  onClick={() => onDelete(index)}
                >
                  <Trash2 />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={onAdd}
        className="w-full p-3.5 border-t flex items-center justify-center gap-2 text-muted-foreground bg-background hover:bg-accent hover:text-foreground transition-colors font-medium text-sm"
      >
        <Plus className="size-4" />
        {addButtonLabel}
      </button>
    </div>
  );
}

/**
 * 拡張機能 Options 画面のルートコンポーネント
 * shadcn/ui コンポーネントと Sheet / RadioGroup / AlertDialog / Sonner Toast を用いて設定全体を管理する
 */
export function OptionsApp() {
  const theme = useSystemTheme();
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_EXTENSION_SETTINGS);
  const [savedSettings, setSavedSettings] = useState<ExtensionSettings>(DEFAULT_EXTENSION_SETTINGS);
  const [importedServices, setImportedServices] = useState<ImportedServiceEntry[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);

  // 各複数設定項目用 Sheet の開閉・編集対象状態
  const [endpointSheetOpen, setEndpointSheetOpen] = useState(false);
  const [editingEndpointIndex, setEditingEndpointIndex] = useState<number | null>(null);

  const [mappingSheetOpen, setMappingSheetOpen] = useState(false);
  const [editingMappingIndex, setEditingMappingIndex] = useState<number | null>(null);

  const [dateRuleSheetOpen, setDateRuleSheetOpen] = useState(false);
  const [editingDateRuleIndex, setEditingDateRuleIndex] = useState<number | null>(null);

  const [folderSheetOpen, setFolderSheetOpen] = useState(false);
  const [folderSheetTarget, setFolderSheetTarget] = useState<"main" | "partial">("main");
  const [editingFolderIndex, setEditingFolderIndex] = useState<number | null>(null);

  const hasUnsavedChangesRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    const initialize = async () => {
      try {
        const [s, imported] = await Promise.all([loadSettings(), loadImportedServices()]);
        if (cancelled) {
          return;
        }
        setSettings(s);
        setSavedSettings(s);
        setImportedServices(imported);
      } catch {
        if (!cancelled) {
          toast.error("設定の読み込みに失敗しました");
        }
      } finally {
        if (!cancelled) {
          setLoaded(true);
        }
      }
    };

    void initialize();

    // ポップアップ等から設定が更新された場合、未保存変更がなければ画面へ自動反映する
    const handleStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string
    ) => {
      if (areaName !== "local" || !Object.hasOwn(changes, STORAGE_KEY_SETTINGS)) {
        return;
      }
      const next = sanitizeSettings(changes[STORAGE_KEY_SETTINGS]?.newValue);
      setSavedSettings(next);
      if (!hasUnsavedChangesRef.current) {
        setSettings(next);
      }
    };

    chrome.storage.onChanged?.addListener(handleStorageChange);

    return () => {
      cancelled = true;
      chrome.storage.onChanged?.removeListener(handleStorageChange);
    };
  }, []);

  const importedServiceById = useMemo(() => {
    const map = new Map<string, ImportedServiceEntry>();
    for (const svc of importedServices) {
      map.set(svc.serviceId, svc);
    }
    return map;
  }, [importedServices]);

  /**
   * 選択された .ch2 / ChSet4.txt ファイルをサイズ・件数検証の上で解析し、インポート済みサービスへマージ保存する
   * @param files ユーザーが選択したファイル一覧
   */
  const handleImportChannelFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) {
      return;
    }

    const MAX_IMPORT_FILES = 20;
    const selectedFiles = Array.from(files);
    if (selectedFiles.length > MAX_IMPORT_FILES) {
      toast.error(`一度にインポートできるファイルは最大 ${MAX_IMPORT_FILES} 件までです`);
      return;
    }

    const newlyParsed: ImportedServiceEntry[] = [];
    let failedFiles = 0;
    let oversizedFiles = 0;

    for (const file of selectedFiles) {
      if (file.size === 0 || file.size > MAX_CHANNEL_FILE_BYTES) {
        oversizedFiles += 1;
        continue;
      }
      try {
        const buffer = await file.arrayBuffer();
        const result = parseChannelScanFile(buffer, file.name);
        if (result.services.length > 0) {
          newlyParsed.push(...result.services);
        } else {
          failedFiles += 1;
        }
      } catch {
        failedFiles += 1;
      }
    }

    if (newlyParsed.length === 0) {
      if (oversizedFiles > 0) {
        toast.error("ファイルサイズが上限（5MB）を超えているか空のため読み込めませんでした");
      } else {
        toast.error("有効なチャンネル情報が見つかりませんでした（.ch2 または ChSet4.txt を選択してください）");
      }
      return;
    }

    const merged = mergeImportedServices(importedServices, newlyParsed);
    const saved = await saveImportedServices(merged);
    setImportedServices(saved);
    const skipCount = failedFiles + oversizedFiles;
    toast.success(
      `${newlyParsed.length}件のサービスを読み込みました（インポート済み合計: ${saved.length}件）${
        skipCount > 0 ? ` / ${skipCount}件のファイルは読み込めませんでした` : ""
      }`
    );
  };

  /**
   * インポート済みの .ch2 / ChSet4.txt サービス一覧をすべてクリアする
   */
  const handleClearImportedServices = async () => {
    await saveImportedServices([]);
    setImportedServices([]);
    toast.info("インポート済みのチャンネル一覧をクリアしました");
  };

  const version = useMemo(() => {
    try {
      return chrome.runtime.getManifest().version;
    } catch {
      return "";
    }
  }, []);

  const hasUnsavedChanges = useMemo(
    () => JSON.stringify(settings) !== JSON.stringify(savedSettings),
    [settings, savedSettings]
  );

  useEffect(() => {
    hasUnsavedChangesRef.current = hasUnsavedChanges;
  }, [hasUnsavedChanges]);

  /**
   * 現在の設定をストレージへ保存し、必要な EMWUI ホスト権限を確認・適用する
   */
  const handleSaveAll = async () => {
    if (settings.emwuiEndpoints.length === 0) {
      toast.error("EMWUI の接続先 URL を1件以上登録してください");
      return;
    }
    if (
      settings.chkDurationMaxMode === "program_duration" &&
      (!Number.isFinite(settings.chkDurationMaxMultiplier) ||
        settings.chkDurationMaxMultiplier < 0.1 ||
        settings.chkDurationMaxMultiplier > 10)
    ) {
      toast.error("番組長上限の倍率は 0.1 〜 10 の範囲で指定してください");
      return;
    }

    setSaving(true);
    try {
      const granted = await ensureEndpointPermissions(settings.emwuiEndpoints);
      const saved = await saveSettings(settings);
      await revokeUnusedEndpointPermissions(saved.emwuiEndpoints);
      setSettings(saved);
      setSavedSettings(saved);

      if (!granted) {
        toast.warning("設定を保存しましたが、EMWUI へのアクセス権限が未許可です", {
          description: "もう一度保存するかポップアップから権限を許可してください。",
        });
        return;
      }

      toast.success("設定を保存しました");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "設定の保存に失敗しました");
    } finally {
      setSaving(false);
    }
  };

  /**
   * 未保存の変更を破棄し、最後に保存された設定へ戻す
   */
  const handleDiscardChanges = () => {
    setSettings(savedSettings);
    toast.info("未保存の変更を破棄しました");
  };

  /**
   * EMWUI 接続先以外の既定値を初期状態へリセットして保存する
   */
  const handleResetDefaults = async () => {
    const resetNext: ExtensionSettings = {
      ...DEFAULT_EXTENSION_SETTINGS,
      dateListRules: [],
      recFolderPresets: [],
      partialRecFolderPresets: [],
      emwuiEndpoints: settings.emwuiEndpoints,
      activeEmwuiEndpointId: settings.activeEmwuiEndpointId,
    };
    const saved = await saveSettings(resetNext);
    setSettings(saved);
    setSavedSettings(saved);
    toast.success("既定値をリセットしました（EMWUI 接続先は保持しています）");
  };

  /**
   * EMWUI 接続先の追加・更新を反映する
   * @param endpoint 追加または編集された接続先
   */
  const handleSubmitEndpoint = (endpoint: EmwuiEndpoint) => {
    const nextEndpoints = [...settings.emwuiEndpoints];
    const isEdit = editingEndpointIndex !== null;
    if (isEdit) {
      nextEndpoints[editingEndpointIndex] = endpoint;
    } else {
      nextEndpoints.push(endpoint);
    }

    const nextActiveId = nextEndpoints.some((ep) => ep.id === settings.activeEmwuiEndpointId)
      ? settings.activeEmwuiEndpointId
      : endpoint.id;

    setSettings((prev) => ({
      ...prev,
      emwuiEndpoints: nextEndpoints,
      activeEmwuiEndpointId: nextActiveId,
    }));
    toast.success(
      isEdit ? `接続先「${endpoint.name}」を更新しました` : `接続先「${endpoint.name}」を追加しました`
    );
  };

  /**
   * EMWUI 接続先を削除する
   * @param index 削除対象インデックス
   */
  const handleDeleteEndpoint = (index: number) => {
    const target = settings.emwuiEndpoints[index];
    const nextEndpoints = settings.emwuiEndpoints.filter((_, i) => i !== index);
    const nextActiveId = nextEndpoints.some((ep) => ep.id === settings.activeEmwuiEndpointId)
      ? settings.activeEmwuiEndpointId
      : nextEndpoints[0]?.id || "";
    setSettings((prev) => ({
      ...prev,
      emwuiEndpoints: nextEndpoints,
      activeEmwuiEndpointId: nextActiveId,
    }));
    toast.info(`接続先「${target.name}」を削除しました`);
  };

  /**
   * カスタム放送局マッピングの追加・更新を反映する
   * @param rule 入力されたマッピングルール
   */
  const handleSubmitMapping = (rule: ChannelMappingRule) => {
    const next = [...settings.channelMappings];
    const isEdit = editingMappingIndex !== null;
    if (isEdit) {
      next[editingMappingIndex] = rule;
    } else {
      next.push(rule);
    }
    setSettings((prev) => ({ ...prev, channelMappings: next }));
    toast.success(
      isEdit
        ? `マッピング「${rule.sourceName}」を更新しました`
        : `マッピング「${rule.sourceName}」を追加しました`
    );
  };

  /**
   * 時間絞り込みルールの追加・更新を反映する
   * @param rule 入力された時間絞り込みルール
   */
  const handleSubmitDateRule = (rule: DateListRule) => {
    const next = [...settings.dateListRules];
    const isEdit = editingDateRuleIndex !== null;
    if (isEdit) {
      next[editingDateRuleIndex] = rule;
    } else {
      next.push(rule);
    }
    setSettings((prev) => ({ ...prev, dateListRules: next }));
    toast.success(
      isEdit ? "時間絞り込みルールを更新しました" : "時間絞り込みルールを追加しました"
    );
  };

  /**
   * ファイル出力プリセット（通常または部分受信サービス）の追加・更新を反映する
   * @param preset 入力されたファイル出力設定
   */
  const handleSubmitFolderPreset = (preset: RecFolderPresetSetting) => {
    const isPartial = folderSheetTarget === "partial";
    const sourceList = isPartial ? settings.partialRecFolderPresets : settings.recFolderPresets;
    const next = [...sourceList];
    const isEdit = editingFolderIndex !== null;
    if (isEdit) {
      next[editingFolderIndex] = preset;
    } else {
      next.push(preset);
    }
    setSettings((prev) =>
      isPartial
        ? { ...prev, partialRecFolderPresets: next }
        : { ...prev, recFolderPresets: next }
    );
    const label = isPartial ? "部分受信ファイル出力" : "ファイル出力";
    toast.success(isEdit ? `${label}を更新しました` : `${label}を追加しました`);
  };

  const multiplierForPreview =
    Number.isFinite(settings.chkDurationMaxMultiplier) &&
    settings.chkDurationMaxMultiplier >= 0.1 &&
    settings.chkDurationMaxMultiplier <= 10
      ? settings.chkDurationMaxMultiplier
      : 1;

  const editingFolderData =
    editingFolderIndex !== null
      ? (folderSheetTarget === "partial"
          ? settings.partialRecFolderPresets[editingFolderIndex]
          : settings.recFolderPresets[editingFolderIndex]) ?? null
      : null;

  if (!loaded) {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center text-sm text-muted-foreground">
        設定を読み込んでいます...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* 左上端ヘッダー（ロゴアイコン・拡張名・バージョン） */}
      <header className="w-full px-4 md:px-6 pt-4 pb-2 flex items-center gap-2.5">
        <img src="icons/icon-48.png" alt="AniTime" className="size-7 shrink-0" />
        <span className="font-bold text-base tracking-tight">EDCB 自動予約連携</span>
        {version && (
          <Badge variant="secondary" className="text-xs font-mono font-normal">
            v{version}
          </Badge>
        )}
      </header>

      <main className="px-4 pt-4 pb-28 md:px-8 md:pt-8 w-full">
        <div className="max-w-[830px] mx-auto w-full">
        <h1 className="text-3xl md:text-4xl font-bold my-4 mb-8 tracking-tight">設定</h1>

        <div className="space-y-8">
          {/* 1. EMWUI 接続先 */}
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <Server className="size-5 text-muted-foreground" />
              <h2 className="text-lg font-bold">EMWUI 接続先</h2>
            </div>

            <div className="bg-primary-foreground rounded-2xl border overflow-hidden">
              {settings.emwuiEndpoints.length === 0 ? (
                <Empty className="rounded-none border-none">
                  <EmptyMedia variant="icon">
                    <Server />
                  </EmptyMedia>
                  <EmptyHeader>
                    <EmptyTitle>接続先が未登録です</EmptyTitle>
                    <EmptyDescription>
                      Tailscale HTTPS や自宅 LAN の EMWUI URL を追加してください。複数登録するとポップアップから切り替えられます。
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <RadioGroup
                  value={settings.activeEmwuiEndpointId}
                  onValueChange={(value) =>
                    setSettings((prev) => ({ ...prev, activeEmwuiEndpointId: value }))
                  }
                  className="grid-cols-[minmax(0,1fr)] gap-0 divide-y divide-border"
                >
                  {settings.emwuiEndpoints.map((ep, index) => {
                    const radioId = `endpoint-radio-${ep.id}`;
                    return (
                      <div
                        key={ep.id}
                        className="min-w-0 p-4 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <RadioGroupItem value={ep.id} id={radioId} />
                          <Label
                            htmlFor={radioId}
                            className="flex flex-col items-start gap-1 min-w-0 flex-1 cursor-pointer font-normal"
                          >
                            <span className="font-medium text-base leading-snug">{ep.name}</span>
                            <span className="text-sm text-muted-foreground font-mono break-all">
                              {ep.url}
                            </span>
                          </Label>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label="新しいタブで開く"
                            onClick={() => {
                              const normalized = normalizeEmwuiAutoAddUrl(ep.url);
                              if (!normalized.ok) {
                                toast.error(normalized.error);
                                return;
                              }
                              void (async () => {
                                try {
                                  await chrome.tabs.create({ url: normalized.url, active: true });
                                } catch {
                                  toast.error("タブを開けませんでした");
                                }
                              })();
                            }}
                          >
                            <ExternalLink />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label="編集"
                            onClick={() => {
                              setEditingEndpointIndex(index);
                              setEndpointSheetOpen(true);
                            }}
                          >
                            <Pencil />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            className="text-destructive hover:text-destructive"
                            aria-label="削除"
                            onClick={() => handleDeleteEndpoint(index)}
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </RadioGroup>
              )}

              <button
                type="button"
                onClick={() => {
                  setEditingEndpointIndex(null);
                  setEndpointSheetOpen(true);
                }}
                className="w-full p-4 border-t border-border flex items-center justify-center gap-2 text-muted-foreground bg-primary-foreground hover:bg-accent hover:text-foreground transition-colors font-medium text-sm"
              >
                <Plus className="size-4" />
                EMWUI 接続先を追加
              </button>
            </div>
          </section>

          {/* 2. 自動入力 */}
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <Sparkles className="size-5 text-muted-foreground" />
              <h2 className="text-lg font-bold">自動入力</h2>
            </div>

            <div className="bg-primary-foreground rounded-2xl border overflow-hidden divide-y divide-border">
              <div className="p-4 flex items-center justify-between gap-4">
                <div>
                  <Label
                    htmlFor="setting-show-autofill-banner"
                    className="font-medium text-base cursor-pointer"
                  >
                    自動入力時にメッセージを表示
                  </Label>
                  <p
                    id="setting-show-autofill-banner-desc"
                    className="text-sm text-muted-foreground mt-1"
                  >
                    EMWUI へ自動入力した際に画面右下へ確認メッセージを表示します（警告発生時は設定に関わらず表示します）。
                  </p>
                </div>
                <Switch
                  id="setting-show-autofill-banner"
                  aria-describedby="setting-show-autofill-banner-desc"
                  checked={settings.showAutofillBanner}
                  onCheckedChange={(checked) =>
                    setSettings((prev) => ({ ...prev, showAutofillBanner: checked }))
                  }
                />
              </div>

              <div className="p-4 flex items-center justify-between gap-4">
                <div>
                  <Label
                    htmlFor="setting-auto-submit"
                    className="font-medium text-base cursor-pointer"
                  >
                    自動入力後に自動で「追加」ボタンを押す
                  </Label>
                  <p
                    id="setting-auto-submit-desc"
                    className="text-sm text-muted-foreground mt-1"
                  >
                    フォーム入力完了後に EMWUI の「追加」ボタンを自動で押します（警告発生時を除く）。
                  </p>
                </div>
                <Switch
                  id="setting-auto-submit"
                  aria-describedby="setting-auto-submit-desc"
                  checked={settings.autoSubmit}
                  onCheckedChange={(checked) =>
                    setSettings((prev) => ({ ...prev, autoSubmit: checked }))
                  }
                />
              </div>

              <div className="p-4 flex items-center justify-between gap-4">
                <div>
                  <Label
                    htmlFor="setting-always-open-new-tab"
                    className="font-medium text-base cursor-pointer"
                  >
                    常に新しいタブで開く
                  </Label>
                  <p
                    id="setting-always-open-new-tab-desc"
                    className="text-sm text-muted-foreground mt-1"
                  >
                    EMWUI を開いている既存のタブを再利用せず、常に新しいタブで開きます。
                  </p>
                </div>
                <Switch
                  id="setting-always-open-new-tab"
                  aria-describedby="setting-always-open-new-tab-desc"
                  checked={settings.alwaysOpenNewTab}
                  onCheckedChange={(checked) =>
                    setSettings((prev) => ({ ...prev, alwaysOpenNewTab: checked }))
                  }
                />
              </div>
            </div>
          </section>

          {/* 3. 検索条件の既定値 */}
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <Search className="size-5 text-muted-foreground" />
              <h2 className="text-lg font-bold">検索条件の既定値</h2>
            </div>

            <div className="bg-primary-foreground rounded-2xl border overflow-hidden divide-y divide-border">
              {/* NOTキーワード */}
              <div className="p-4 space-y-3">
                <h3 className="font-medium text-base">
                  <label htmlFor="opt-notKey">NOTキーワード</label>
                </h3>
                <Input
                  id="opt-notKey"
                  value={settings.notKey}
                  onChange={(e) => setSettings((prev) => ({ ...prev, notKey: e.target.value }))}
                  placeholder="例: [再] [解]"
                />
              </div>

              {/* キーワードオプション */}
              <div className="p-4 space-y-3">
                <h3 className="font-medium text-base">キーワードオプション</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {(
                    [
                      ["regExpFlag", "正規表現"],
                      ["aimaiFlag", "あいまい検索"],
                      ["titleOnlyFlag", "番組名のみ"],
                      ["caseFlag", "大小文字区別"],
                    ] as const
                  ).map(([key, label]) => (
                    <Label
                      key={key}
                      htmlFor={`opt-${key}`}
                      className="flex items-center gap-2.5 rounded-xl border bg-background px-3 py-2.5 cursor-pointer"
                    >
                      <Checkbox
                        id={`opt-${key}`}
                        checked={settings[key]}
                        onCheckedChange={(checked) =>
                          setSettings((prev) => ({ ...prev, [key]: Boolean(checked) }))
                        }
                      />
                      <span className="text-sm font-medium">{label}</span>
                    </Label>
                  ))}
                </div>
              </div>

              {/* ジャンル絞り込み */}
              <div className="p-4 flex items-center justify-between gap-4">
                <div>
                  <Label
                    htmlFor="setting-default-anime-genre"
                    className="font-medium text-base cursor-pointer"
                  >
                    ジャンル絞り込みを「アニメ／特撮」に設定
                  </Label>
                  <p
                    id="setting-default-anime-genre-desc"
                    className="text-sm text-muted-foreground mt-1"
                  >
                    アニメ以外の番組は、この設定に関わらずジャンル未指定となります。
                  </p>
                </div>
                <Switch
                  id="setting-default-anime-genre"
                  aria-describedby="setting-default-anime-genre-desc"
                  checked={settings.defaultAnimeGenre}
                  onCheckedChange={(checked) =>
                    setSettings((prev) => ({ ...prev, defaultAnimeGenre: checked }))
                  }
                />
              </div>

              {/* メインチャンネルのみを選択 */}
              <div className="p-4 flex items-center justify-between gap-4">
                <div>
                  <Label
                    htmlFor="setting-primary-only"
                    className="font-medium text-base cursor-pointer"
                  >
                    メインチャンネルのみを選択
                  </Label>
                  <p
                    id="setting-primary-only-desc"
                    className="text-sm text-muted-foreground mt-1"
                  >
                    同一局に複数サブチャンネルがある場合、メインチャンネル（先頭1件）のみを選択します。
                  </p>
                </div>
                <Switch
                  id="setting-primary-only"
                  aria-describedby="setting-primary-only-desc"
                  checked={settings.serviceMatchMode === "primary_only"}
                  onCheckedChange={(checked) =>
                    setSettings((prev) => ({
                      ...prev,
                      serviceMatchMode: checked ? "primary_only" : "all_subchannels",
                    }))
                  }
                />
              </div>

              {/* スカパー！プレミアムサービスのチャンネルを選択 */}
              <div className="p-4 flex items-center justify-between gap-4">
                <div>
                  <Label
                    htmlFor="setting-select-premium"
                    className="font-medium text-base cursor-pointer"
                  >
                    スカパー！プレミアムサービスのチャンネルを選択
                  </Label>
                  <p
                    id="setting-select-premium-desc"
                    className="text-sm text-muted-foreground mt-1"
                  >
                    スカパー！プレミアムサービスの専門チャンネルがある場合に優先して選択します。
                  </p>
                </div>
                <Switch
                  id="setting-select-premium"
                  aria-describedby="setting-select-premium-desc"
                  checked={settings.selectPremiumService}
                  onCheckedChange={(checked) =>
                    setSettings((prev) => ({
                      ...prev,
                      selectPremiumService: checked,
                    }))
                  }
                />
              </div>

              {/* 時間絞り込み */}
              <div className="p-4 space-y-3">
                <h3 className="font-medium text-base">時間絞り込み</h3>

                <div className="rounded-2xl border overflow-hidden bg-background">
                  {settings.dateListRules.length === 0 ? (
                    <div className="p-5 text-center text-sm text-muted-foreground">
                      ルールが未登録です
                    </div>
                  ) : (
                    <div className="divide-y divide-border">
                      {settings.dateListRules.map((rule, index) => (
                        <div
                          key={index}
                          className="px-4 py-3 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-2 flex-wrap">
                            <Badge variant="secondary">
                              {rule.mode === "range" ? "範囲" : "個別"}
                            </Badge>
                            <span className="text-sm font-medium">
                              {formatDateListRuleLabel(rule)}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label="編集"
                              onClick={() => {
                                setEditingDateRuleIndex(index);
                                setDateRuleSheetOpen(true);
                              }}
                            >
                              <Pencil />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              className="text-destructive hover:text-destructive"
                              aria-label="削除"
                              onClick={() => {
                                setSettings((prev) => ({
                                  ...prev,
                                  dateListRules: prev.dateListRules.filter((_, i) => i !== index),
                                }));
                                toast.info("時間絞り込みルールを削除しました");
                              }}
                            >
                              <Trash2 />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setEditingDateRuleIndex(null);
                      setDateRuleSheetOpen(true);
                    }}
                    className="w-full p-3.5 border-t flex items-center justify-center gap-2 text-muted-foreground bg-background hover:bg-accent hover:text-foreground transition-colors font-medium text-sm"
                  >
                    <Plus className="size-4" />
                    時間絞り込みルールを追加
                  </button>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <Label htmlFor="opt-notDateFlag" className="text-sm font-medium">
                    時間絞り込みを NOT 扱い
                  </Label>
                  <Switch
                    id="opt-notDateFlag"
                    checked={settings.notDateFlag}
                    onCheckedChange={(checked) =>
                      setSettings((prev) => ({ ...prev, notDateFlag: checked }))
                    }
                  />
                </div>
              </div>

              {/* スクランブル放送 */}
              <div className="p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <h3 className="font-medium text-base">スクランブル放送</h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    無料・有料番組の絞り込み対象を指定します。
                  </p>
                </div>
                <Select
                  value={toSelectValue(settings.freeCAFlag)}
                  onValueChange={(val) =>
                    setSettings((prev) => ({
                      ...prev,
                      freeCAFlag: fromSelectValue(val) as ExtensionSettings["freeCAFlag"],
                    }))
                  }
                >
                  <SelectTrigger className="w-full md:w-72">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    <SelectGroup>
                      <SelectItem value={SELECT_DEFAULT_SENTINEL}>EMWUI 初期値のまま</SelectItem>
                      <SelectItem value="0">無料、有料番組を対象とする</SelectItem>
                      <SelectItem value="1">無料番組を対象とする</SelectItem>
                      <SelectItem value="2">有料番組を対象とする</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>

              {/* 番組長で絞り込み */}
              <div className="p-4 space-y-4">
                <div>
                  <h3 className="font-medium text-base">番組長で絞り込み</h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    「分以下」は固定値のほか、AniTime から取得した放送分数に倍率を掛けた値を自動指定できます。
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Field>
                    <FieldLabel htmlFor="opt-durationMin">分以上（固定値）</FieldLabel>
                    <Input
                      id="opt-durationMin"
                      type="number"
                      min={0}
                      max={10000}
                      value={settings.chkDurationMin ?? ""}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          chkDurationMin: parseOptionalIntInput(e.target.value),
                        }))
                      }
                      placeholder="空欄 = 変更しない（0で絞り込み無し）"
                    />
                  </Field>

                  <Field>
                    <FieldLabel>分以下の指定方式</FieldLabel>
                    <Select
                      value={settings.chkDurationMaxMode}
                      onValueChange={(val) =>
                        setSettings((prev) => ({
                          ...prev,
                          chkDurationMaxMode: val as DurationMaxMode,
                        }))
                      }
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent position="popper">
                        <SelectGroup>
                          <SelectItem value="fixed">固定値（または変更しない）</SelectItem>
                          <SelectItem value="program_duration">
                            AniTime の放送分数 × 倍率を自動指定
                          </SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>
                </div>

                {settings.chkDurationMaxMode === "fixed" ? (
                  <Field>
                    <FieldLabel htmlFor="opt-durationMax">分以下（固定値）</FieldLabel>
                    <Input
                      id="opt-durationMax"
                      type="number"
                      min={0}
                      max={10000}
                      value={settings.chkDurationMax ?? ""}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          chkDurationMax: parseOptionalIntInput(e.target.value),
                        }))
                      }
                      placeholder="空欄 = 変更しない（0で絞り込み無し）"
                    />
                  </Field>
                ) : (
                  <div className="rounded-2xl border bg-background p-4 space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <Field>
                        <FieldLabel htmlFor="opt-durationMultiplier">
                          放送分数にかける倍率（0.1〜10）
                        </FieldLabel>
                        <Input
                          id="opt-durationMultiplier"
                          type="number"
                          step="0.1"
                          min={0.1}
                          max={10}
                          value={settings.chkDurationMaxMultiplier}
                          onChange={(e) => {
                            const num = Number(e.target.value);
                            setSettings((prev) => ({
                              ...prev,
                              chkDurationMaxMultiplier: Number.isFinite(num) ? num : 1,
                            }));
                          }}
                        />
                        <FieldDescription>端数は切り上げで整数（分）にします。</FieldDescription>
                      </Field>

                      <Field>
                        <FieldLabel htmlFor="opt-durationFallback">
                          放送分数が取得できないときの代替値（任意）
                        </FieldLabel>
                        <Input
                          id="opt-durationFallback"
                          type="number"
                          min={0}
                          max={10000}
                          value={settings.chkDurationMax ?? ""}
                          onChange={(e) =>
                            setSettings((prev) => ({
                              ...prev,
                              chkDurationMax: parseOptionalIntInput(e.target.value),
                            }))
                          }
                          placeholder="空欄 = 変更しない"
                        />
                      </Field>
                    </div>

                    <div className="rounded-xl bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                      計算例（× {multiplierForPreview}）:{" "}
                      <span className="text-foreground font-medium">
                        30分番組 → {Math.max(1, Math.ceil(30 * multiplierForPreview))}分以下 / 25分番組 →{" "}
                        {Math.max(1, Math.ceil(25 * multiplierForPreview))}分以下 / 15分番組 →{" "}
                        {Math.max(1, Math.ceil(15 * multiplierForPreview))}分以下
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* 無効対象 */}
              <div className="p-4 space-y-4">
                <h3 className="font-medium text-base">無効対象</h3>
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-4">
                    <Label htmlFor="opt-chkRecEnd" className="text-sm font-normal">
                      同一番組名の録画結果があれば無効で登録する
                    </Label>
                    <Switch
                      id="opt-chkRecEnd"
                      checked={settings.chkRecEnd}
                      onCheckedChange={(checked) =>
                        setSettings((prev) => ({ ...prev, chkRecEnd: checked }))
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <Label htmlFor="opt-chkRecNoService" className="text-sm font-normal">
                      全てのサービスで無効
                    </Label>
                    <Switch
                      id="opt-chkRecNoService"
                      checked={settings.chkRecNoService}
                      onCheckedChange={(checked) =>
                        setSettings((prev) => ({ ...prev, chkRecNoService: checked }))
                      }
                    />
                  </div>
                  <Field className="max-w-xs">
                    <FieldLabel htmlFor="opt-chkRecDay">確認対象期間（日前まで）</FieldLabel>
                    <Input
                      id="opt-chkRecDay"
                      type="number"
                      min={0}
                      max={3650}
                      value={settings.chkRecDay ?? ""}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          chkRecDay: parseOptionalIntInput(e.target.value),
                        }))
                      }
                      placeholder="空欄 = EMWUI初期値（6）"
                    />
                  </Field>
                </div>
              </div>
            </div>
          </section>

          {/* 4. 録画設定の既定値 */}
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <Video className="size-5 text-muted-foreground" />
              <h2 className="text-lg font-bold">録画設定の既定値</h2>
            </div>

            <div className="bg-primary-foreground rounded-2xl border overflow-hidden divide-y divide-border">
              {/* プリセット ID */}
              <div className="p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <h3 className="font-medium text-base">
                  <label htmlFor="opt-presetID">プリセット ID</label>
                </h3>
                <Input
                  id="opt-presetID"
                  inputMode="numeric"
                  className="w-full md:w-64"
                  value={settings.presetID}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, presetID: e.target.value }))
                  }
                  placeholder="空欄 = 変更しない"
                />
              </div>

              {/* 録画モード */}
              <div className="p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <h3 className="font-medium text-base">録画モード</h3>
                <Select
                  value={toSelectValue(settings.recMode)}
                  onValueChange={(val) =>
                    setSettings((prev) => ({
                      ...prev,
                      recMode: fromSelectValue(val) as ExtensionSettings["recMode"],
                    }))
                  }
                >
                  <SelectTrigger className="w-full md:w-64">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    <SelectGroup>
                      <SelectItem value={SELECT_DEFAULT_SENTINEL}>EMWUI 初期値のまま</SelectItem>
                      <SelectItem value="0">全サービス</SelectItem>
                      <SelectItem value="1">指定サービス</SelectItem>
                      <SelectItem value="2">全サービス（デコード処理なし）</SelectItem>
                      <SelectItem value="3">指定サービス（デコード処理なし）</SelectItem>
                      <SelectItem value="4">視聴</SelectItem>
                      <SelectItem value="5">無効</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>

              {/* イベントリレー追従 */}
              <div className="p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <h3 className="font-medium text-base">イベントリレー追従</h3>
                <Select
                  value={settings.tuijyuuFlag}
                  onValueChange={(val) =>
                    setSettings((prev) => ({
                      ...prev,
                      tuijyuuFlag: val as TriStateSetting,
                    }))
                  }
                >
                  <SelectTrigger className="w-full md:w-64">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    <SelectGroup>
                      <SelectItem value="default">EMWUI 初期値のまま</SelectItem>
                      <SelectItem value="on">ON</SelectItem>
                      <SelectItem value="off">OFF</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>

              {/* 優先度 */}
              <div className="p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <h3 className="font-medium text-base">優先度</h3>
                <Select
                  value={toSelectValue(settings.priority)}
                  onValueChange={(val) =>
                    setSettings((prev) => ({
                      ...prev,
                      priority: fromSelectValue(val) as ExtensionSettings["priority"],
                    }))
                  }
                >
                  <SelectTrigger className="w-full md:w-64">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    <SelectGroup>
                      <SelectItem value={SELECT_DEFAULT_SENTINEL}>EMWUI 初期値のまま</SelectItem>
                      <SelectItem value="1">1</SelectItem>
                      <SelectItem value="2">2</SelectItem>
                      <SelectItem value="3">3</SelectItem>
                      <SelectItem value="4">4</SelectItem>
                      <SelectItem value="5">5</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>

              {/* ぴったり（？）録画 */}
              <div className="p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <h3 className="font-medium text-base">ぴったり（？）録画</h3>
                <Select
                  value={settings.pittariFlag}
                  onValueChange={(val) =>
                    setSettings((prev) => ({
                      ...prev,
                      pittariFlag: val as TriStateSetting,
                    }))
                  }
                >
                  <SelectTrigger className="w-full md:w-64">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    <SelectGroup>
                      <SelectItem value="default">EMWUI 初期値のまま</SelectItem>
                      <SelectItem value="on">ON</SelectItem>
                      <SelectItem value="off">OFF</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>

              {/* 録画マージン */}
              <div className="p-4 space-y-3">
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div>
                    <h3 className="font-medium text-base">録画マージン</h3>
                    <p className="text-sm text-muted-foreground mt-1">
                      開始・終了マージンを個別指定する場合は「個別に指定する」を選択します。
                    </p>
                  </div>
                  <Select
                    value={settings.useDefMarginFlag}
                    onValueChange={(val) =>
                      setSettings((prev) => ({
                        ...prev,
                        useDefMarginFlag: val as TriStateSetting,
                      }))
                    }
                  >
                    <SelectTrigger className="w-full md:w-64">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      <SelectGroup>
                        <SelectItem value="default">EMWUI 初期値のまま</SelectItem>
                        <SelectItem value="on">デフォルト設定で使用</SelectItem>
                        <SelectItem value="off">個別に指定する</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>

                {settings.useDefMarginFlag === "off" && (
                  <div className="rounded-2xl border bg-background p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Field>
                      <FieldLabel htmlFor="opt-startMargin">開始マージン（秒前）</FieldLabel>
                      <Input
                        id="opt-startMargin"
                        type="number"
                        min={-3600}
                        max={3600}
                        value={settings.startMargin ?? ""}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            startMargin: parseOptionalIntInput(e.target.value),
                          }))
                        }
                        placeholder="例: 5"
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="opt-endMargin">終了マージン（秒後）</FieldLabel>
                      <Input
                        id="opt-endMargin"
                        type="number"
                        min={-3600}
                        max={3600}
                        value={settings.endMargin ?? ""}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            endMargin: parseOptionalIntInput(e.target.value),
                          }))
                        }
                        placeholder="例: 2"
                      />
                    </Field>
                  </div>
                )}
              </div>

              {/* 指定サービス対象データ */}
              <div className="p-4 space-y-3">
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div>
                    <h3 className="font-medium text-base">指定サービス対象データ</h3>
                    <p className="text-sm text-muted-foreground mt-1">
                      字幕・データカルーセルの収録有無を個別指定できます。
                    </p>
                  </div>
                  <Select
                    value={settings.serviceMode}
                    onValueChange={(val) =>
                      setSettings((prev) => ({
                        ...prev,
                        serviceMode: val as TriStateSetting,
                      }))
                    }
                  >
                    <SelectTrigger className="w-full md:w-64">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      <SelectGroup>
                        <SelectItem value="default">EMWUI 初期値のまま</SelectItem>
                        <SelectItem value="on">デフォルト設定で使用</SelectItem>
                        <SelectItem value="off">個別に指定する</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>

                {settings.serviceMode === "off" && (
                  <div className="rounded-2xl border bg-background p-4 flex flex-wrap gap-6">
                    <Label htmlFor="opt-serviceMode1" className="flex items-center gap-2 cursor-pointer">
                      <Checkbox
                        id="opt-serviceMode1"
                        checked={settings.serviceMode_1}
                        onCheckedChange={(checked) =>
                          setSettings((prev) => ({ ...prev, serviceMode_1: Boolean(checked) }))
                        }
                      />
                      <span>字幕データを含める</span>
                    </Label>
                    <Label htmlFor="opt-serviceMode2" className="flex items-center gap-2 cursor-pointer">
                      <Checkbox
                        id="opt-serviceMode2"
                        checked={settings.serviceMode_2}
                        onCheckedChange={(checked) =>
                          setSettings((prev) => ({ ...prev, serviceMode_2: Boolean(checked) }))
                        }
                      />
                      <span>データカルーセルを含める</span>
                    </Label>
                  </div>
                )}
              </div>

              {/* ファイル出力 */}
              <div className="p-4 space-y-3">
                <div>
                  <h3 className="font-medium text-base">ファイル出力</h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    放送開始クールと作品名を挿入するマクロを使用して出力フォルダを定義できます。
                  </p>
                </div>

                <RecFolderPresetListBlock
                  presets={settings.recFolderPresets}
                  emptyText="ファイル出力が未登録です"
                  addButtonLabel="ファイル出力を追加"
                  onAdd={() => {
                    setFolderSheetTarget("main");
                    setEditingFolderIndex(null);
                    setFolderSheetOpen(true);
                  }}
                  onEdit={(index) => {
                    setFolderSheetTarget("main");
                    setEditingFolderIndex(index);
                    setFolderSheetOpen(true);
                  }}
                  onDelete={(index) => {
                    setSettings((prev) => ({
                      ...prev,
                      recFolderPresets: prev.recFolderPresets.filter((_, i) => i !== index),
                    }));
                    toast.info("ファイル出力を削除しました");
                  }}
                />
              </div>

              {/* 部分受信サービス（別ファイル同時出力 + 専用ファイル出力リスト） */}
              <div className="p-4 space-y-3">
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div>
                    <h3 className="font-medium text-base">
                      部分受信サービス（別ファイルに同時出力）
                    </h3>
                    <p className="text-sm text-muted-foreground mt-1">
                      ON にすると、部分受信サービス用のファイル出力先を指定できます。
                    </p>
                  </div>
                  <Select
                    value={settings.partialRecFlag}
                    onValueChange={(val) =>
                      setSettings((prev) => ({
                        ...prev,
                        partialRecFlag: val as TriStateSetting,
                      }))
                    }
                  >
                    <SelectTrigger className="w-full md:w-64">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      <SelectGroup>
                        <SelectItem value="default">EMWUI 初期値のまま</SelectItem>
                        <SelectItem value="on">ON</SelectItem>
                        <SelectItem value="off">OFF</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>

                {settings.partialRecFlag === "on" && (
                  <RecFolderPresetListBlock
                    presets={settings.partialRecFolderPresets}
                    emptyText="ファイル出力が未登録です"
                    addButtonLabel="ファイル出力を追加"
                    onAdd={() => {
                      setFolderSheetTarget("partial");
                      setEditingFolderIndex(null);
                      setFolderSheetOpen(true);
                    }}
                    onEdit={(index) => {
                      setFolderSheetTarget("partial");
                      setEditingFolderIndex(index);
                      setFolderSheetOpen(true);
                    }}
                    onDelete={(index) => {
                      setSettings((prev) => ({
                        ...prev,
                        partialRecFolderPresets: prev.partialRecFolderPresets.filter(
                          (_, i) => i !== index
                        ),
                      }));
                      toast.info("部分受信ファイル出力を削除しました");
                    }}
                  />
                )}
              </div>

              {/* 連続録画動作 */}
              <div className="p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <h3 className="font-medium text-base">連続録画動作（同一ファイル出力）</h3>
                <Select
                  value={settings.continueRecFlag}
                  onValueChange={(val) =>
                    setSettings((prev) => ({
                      ...prev,
                      continueRecFlag: val as TriStateSetting,
                    }))
                  }
                >
                  <SelectTrigger className="w-full md:w-64">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    <SelectGroup>
                      <SelectItem value="default">EMWUI 初期値のまま</SelectItem>
                      <SelectItem value="on">ON</SelectItem>
                      <SelectItem value="off">OFF</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>

              {/* 使用チューナー強制指定 */}
              <div className="p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <h3 className="font-medium text-base">
                  <label htmlFor="opt-tunerID">使用チューナー強制指定（tunerID）</label>
                </h3>
                <Input
                  id="opt-tunerID"
                  inputMode="numeric"
                  className="w-full md:w-64"
                  value={settings.tunerID}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, tunerID: e.target.value }))
                  }
                  placeholder="空欄 = 変更しない（0 = 自動）"
                />
              </div>

              {/* 録画後動作 */}
              <div className="p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <h3 className="font-medium text-base">録画後動作</h3>
                <Select
                  value={toSelectValue(settings.suspendMode)}
                  onValueChange={(val) =>
                    setSettings((prev) => ({
                      ...prev,
                      suspendMode: fromSelectValue(val) as ExtensionSettings["suspendMode"],
                    }))
                  }
                >
                  <SelectTrigger className="w-full md:w-64">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    <SelectGroup>
                      <SelectItem value={SELECT_DEFAULT_SENTINEL}>EMWUI 初期値のまま</SelectItem>
                      <SelectItem value="0">デフォルト（何もしない）</SelectItem>
                      <SelectItem value="1">スタンバイ</SelectItem>
                      <SelectItem value="2">休止</SelectItem>
                      <SelectItem value="3">シャットダウン</SelectItem>
                      <SelectItem value="4">何もしない</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>

              {/* 復帰後再起動 */}
              <div className="p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <h3 className="font-medium text-base">
                  復帰後再起動（スタンバイ/休止/シャットダウン時）
                </h3>
                <Select
                  value={settings.rebootFlag}
                  onValueChange={(val) =>
                    setSettings((prev) => ({
                      ...prev,
                      rebootFlag: val as TriStateSetting,
                    }))
                  }
                >
                  <SelectTrigger className="w-full md:w-64">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    <SelectGroup>
                      <SelectItem value="default">EMWUI 初期値のまま</SelectItem>
                      <SelectItem value="on">ON</SelectItem>
                      <SelectItem value="off">OFF</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>

              {/* 録画後実行 bat */}
              <div className="p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <h3 className="font-medium text-base">
                  <label htmlFor="opt-batFilePath">録画後実行 bat（選択肢の value）</label>
                </h3>
                <Input
                  id="opt-batFilePath"
                  className="w-full md:w-64"
                  value={settings.batFilePath}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, batFilePath: e.target.value }))
                  }
                  placeholder="空欄 = 変更しない"
                />
              </div>

              {/* 録画タグ */}
              <div className="p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <h3 className="font-medium text-base">
                  <label htmlFor="opt-batFileTag">録画タグ</label>
                </h3>
                <Input
                  id="opt-batFileTag"
                  className="w-full md:w-64"
                  value={settings.batFileTag}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, batFileTag: e.target.value }))
                  }
                  placeholder="空欄 = 変更しない"
                />
              </div>
            </div>
          </section>

          {/* 5. 放送局のマッピング（最下部・単独グループ） */}
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <Tv className="size-5 text-muted-foreground" />
              <h2 className="text-lg font-bold">放送局のマッピング</h2>
            </div>

            <div className="bg-primary-foreground rounded-2xl border overflow-hidden">
              {settings.channelMappings.length === 0 ? (
                <Empty className="rounded-none border-none">
                  <EmptyMedia variant="icon">
                    <Tv />
                  </EmptyMedia>
                  <EmptyHeader>
                    <EmptyTitle>放送局のマッピングが未登録です</EmptyTitle>
                    <EmptyDescription>
                      自動一致しない局や特定サービスIDを固定したい場合に登録します。ch2 / ChSet4.txt をインポートするとサービス一覧から選択できます。
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <div className="divide-y divide-border">
                  {settings.channelMappings.map((rule, index) => (
                    <div
                      key={`${rule.sourceName}-${index}`}
                      className="p-4 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="font-medium text-sm">{rule.sourceName}</div>
                        <div className="flex flex-wrap gap-1">
                          {rule.targets.map((target, tIdx) => {
                            const info = importedServiceById.get(target);
                            return (
                              <Badge key={tIdx} variant="secondary" className="text-xs">
                                {info ? (
                                  <>
                                    <span>{info.serviceName}</span>
                                    <span className="font-mono text-muted-foreground ml-1">
                                      ({info.serviceId})
                                    </span>
                                  </>
                                ) : (
                                  <span className="font-mono">{target}</span>
                                )}
                              </Badge>
                            );
                          })}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label="編集"
                          onClick={() => {
                            setEditingMappingIndex(index);
                            setMappingSheetOpen(true);
                          }}
                        >
                          <Pencil />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="text-destructive hover:text-destructive"
                          aria-label="削除"
                          onClick={() => {
                            setSettings((prev) => ({
                              ...prev,
                              channelMappings: prev.channelMappings.filter((_, i) => i !== index),
                            }));
                            toast.info(`マッピング「${rule.sourceName}」を削除しました`);
                          }}
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setEditingMappingIndex(null);
                  setMappingSheetOpen(true);
                }}
                className="w-full p-4 border-t border-border flex items-center justify-center gap-2 text-muted-foreground bg-primary-foreground hover:bg-accent hover:text-foreground transition-colors font-medium text-sm"
              >
                <Plus className="size-4" />
                放送局マッピングを追加
              </button>
            </div>
          </section>
        </div>
        </div>
      </main>

      {/* スティッキー下部アクションバー */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/85 backdrop-blur-md">
        <div className="px-4 md:px-8 py-3 w-full">
        <div className="max-w-[830px] mx-auto w-full flex flex-wrap items-center justify-between gap-2">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button type="button" variant="destructive" size="sm">
                <RotateCcw />
                リセット
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>既定値をリセットしますか？</AlertDialogTitle>
                <AlertDialogDescription>
                  EMWUI 接続先一覧を除くすべての検索条件・録画設定の既定値を初期状態に戻します。
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>キャンセル</AlertDialogCancel>
                <AlertDialogAction variant="destructive" onClick={() => void handleResetDefaults()}>
                  <RotateCcw />
                  リセット
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <div className="flex items-center gap-2">
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!hasUnsavedChanges || saving}
                >
                  <Undo2 />
                  未保存の変更を破棄
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>未保存の変更を破棄しますか？</AlertDialogTitle>
                  <AlertDialogDescription>
                    保存していないすべての変更が破棄され、最後に保存した設定へ戻ります。
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>キャンセル</AlertDialogCancel>
                  <AlertDialogAction variant="destructive" onClick={handleDiscardChanges}>
                    <Undo2 />
                    破棄
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>

            <Button type="button" size="sm" onClick={() => void handleSaveAll()} disabled={saving}>
              <Save />
              {saving ? "保存中..." : "設定を保存"}
            </Button>
          </div>
        </div>
        </div>
      </div>

      {/* 各種複数項目の追加・編集 Sheet */}
      <EndpointSheet
        open={endpointSheetOpen}
        onOpenChange={setEndpointSheetOpen}
        initialData={
          editingEndpointIndex !== null ? settings.emwuiEndpoints[editingEndpointIndex] ?? null : null
        }
        onSubmit={handleSubmitEndpoint}
      />

      <ChannelMappingSheet
        open={mappingSheetOpen}
        onOpenChange={setMappingSheetOpen}
        initialData={
          editingMappingIndex !== null ? settings.channelMappings[editingMappingIndex] ?? null : null
        }
        importedServices={importedServices}
        onImportFiles={handleImportChannelFiles}
        onClearImported={handleClearImportedServices}
        onSubmit={handleSubmitMapping}
      />

      <DateListRuleSheet
        open={dateRuleSheetOpen}
        onOpenChange={setDateRuleSheetOpen}
        initialData={
          editingDateRuleIndex !== null ? settings.dateListRules[editingDateRuleIndex] ?? null : null
        }
        onSubmit={handleSubmitDateRule}
      />

      <RecFolderPresetSheet
        open={folderSheetOpen}
        onOpenChange={setFolderSheetOpen}
        initialData={editingFolderData}
        titlePrefix={folderSheetTarget === "partial" ? "部分受信ファイル出力" : "ファイル出力"}
        onSubmit={handleSubmitFolderPreset}
      />

      <ExtensionToaster theme={theme} />
    </div>
  );
}

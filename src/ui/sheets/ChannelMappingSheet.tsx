import React, { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Search, Trash2, Upload } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  ANITIME_CHANNELS,
  getGroupedAniTimeChannels,
} from "../../channel-master";
import type { ChannelMappingRule, ImportedServiceEntry } from "../../shared";

interface ChannelMappingSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialData: ChannelMappingRule | null;
  importedServices: ImportedServiceEntry[];
  onImportFiles: (files: FileList | null) => Promise<void>;
  onClearImported: () => Promise<void>;
  onSubmit: (rule: ChannelMappingRule) => void;
}

/**
 * 検索キーワード比較用に文字列を正規化する（NFKC・小文字・空白除去）
 * @param value 対象文字列
 * @returns 正規化済み文字列
 */
function normalizeSearchText(value: string): string {
  return value.normalize("NFKC").replace(/[\s\u3000]+/g, "").toLowerCase();
}

/**
 * カスタム放送局マッピングを追加・編集するための Sheet コンポーネント
 * - 「AniTime 上のチャンネル名」は本体アプリと同じエリア別 Select から選択
 * - 「EMWUI 側の対象サービス」はインポートした .ch2 / ChSet4.txt から検索・選択
 * @param props Sheet 開閉状態・編集対象・インポート済みサービス・コールバック
 */
export function ChannelMappingSheet({
  open,
  onOpenChange,
  initialData,
  importedServices,
  onImportFiles,
  onClearImported,
  onSubmit,
}: ChannelMappingSheetProps) {
  const [sourceName, setSourceName] = useState("");
  const [selectedTargets, setSelectedTargets] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [networkFilter, setNetworkFilter] = useState<string>("all");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const groupedChannels = useMemo(() => getGroupedAniTimeChannels(), []);
  const masterChannelNameSet = useMemo(
    () => new Set(ANITIME_CHANNELS.map((c) => c.name)),
    []
  );

  const availableNetworks = useMemo(() => {
    const set = new Set<string>();
    for (const s of importedServices) {
      set.add(s.networkName);
    }
    return Array.from(set);
  }, [importedServices]);

  useEffect(() => {
    if (open) {
      setSourceName(initialData?.sourceName ?? "");
      setSelectedTargets(initialData ? [...initialData.targets] : []);
      setSearchQuery("");
      setNetworkFilter("all");
    }
  }, [open, initialData]);

  // ネットワーク一覧が変わって選択中フィルタが存在しなくなった場合は "all" に戻す
  useEffect(() => {
    if (networkFilter !== "all" && !availableNetworks.includes(networkFilter)) {
      setNetworkFilter("all");
    }
  }, [networkFilter, availableNetworks]);

  const filteredServices = useMemo(() => {
    const normalizedQuery = normalizeSearchText(searchQuery);
    return importedServices.filter((svc) => {
      if (networkFilter !== "all" && svc.networkName !== networkFilter) {
        return false;
      }
      if (!normalizedQuery) {
        return true;
      }
      return (
        normalizeSearchText(svc.serviceName).includes(normalizedQuery) ||
        normalizeSearchText(svc.networkName).includes(normalizedQuery) ||
        svc.serviceId.includes(normalizedQuery)
      );
    });
  }, [importedServices, networkFilter, searchQuery]);

  // 既存の自由入力でマスタに存在しない局名が登録されていた場合も編集可能にする
  const hasCustomLegacySource =
    Boolean(initialData?.sourceName) &&
    !masterChannelNameSet.has(initialData!.sourceName);

  /**
   * 対象サービス ID の選択状態をトグルする
   * @param serviceId 対象の NID-TSID-SID
   * @param checked 新しい選択状態
   */
  const toggleTarget = (serviceId: string, checked: boolean) => {
    setSelectedTargets((prev) => {
      if (checked) {
        return prev.includes(serviceId) ? prev : [...prev, serviceId];
      }
      return prev.filter((item) => item !== serviceId);
    });
  };

  /**
   * 選択されたチャンネル名と対象サービス一覧を検証して親へ渡す
   * @param event フォーム送信イベント
   */
  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedSource = sourceName.trim();
    if (!trimmedSource) {
      toast.error("AniTime 上のチャンネル名を選択してください");
      return;
    }

    if (selectedTargets.length === 0) {
      toast.error("EMWUI 側の対象サービスを1件以上選択してください");
      return;
    }

    onSubmit({ sourceName: trimmedSource, targets: selectedTargets });
    onOpenChange(false);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        className="flex flex-col w-screen sm:w-150 max-sm:border-none"
        aria-describedby={undefined}
      >
        <SheetHeader>
          <SheetTitle>
            {initialData ? "放送局マッピングを編集" : "放送局マッピングを追加"}
          </SheetTitle>
        </SheetHeader>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="flex-1 overflow-y-auto p-4 space-y-5">
            {/* 1. AniTime 上のチャンネル名 */}
            <Field>
              <FieldLabel htmlFor="sheet-mapping-source">AniTime 上のチャンネル名</FieldLabel>
              <Select value={sourceName} onValueChange={setSourceName}>
                <SelectTrigger id="sheet-mapping-source" className="w-full">
                  <SelectValue placeholder="チャンネルを選択" />
                </SelectTrigger>
                <SelectContent position="popper">
                  {groupedChannels.map((group, index) => (
                    <React.Fragment key={group.areaId}>
                      {index > 0 && <SelectSeparator />}
                      <SelectGroup>
                        <SelectLabel>{group.areaName}</SelectLabel>
                        {group.channels.map((channel) => (
                          <SelectItem key={channel.id} value={channel.name}>
                            {channel.name}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </React.Fragment>
                  ))}
                  {hasCustomLegacySource && initialData && (
                    <>
                      <SelectSeparator />
                      <SelectGroup>
                        <SelectLabel>その他（登録済み）</SelectLabel>
                        <SelectItem value={initialData.sourceName}>
                          {initialData.sourceName}
                        </SelectItem>
                      </SelectGroup>
                    </>
                  )}
                </SelectContent>
              </Select>
            </Field>

            {/* 2. EMWUI 側の対象サービス（ch2 / ChSet4.txt インポート + 選択） */}
            <Field>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <FieldLabel>EMWUI 側の対象サービス</FieldLabel>
                <div className="flex items-center gap-1.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".ch2,.txt"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      void onImportFiles(e.target.files);
                      e.target.value = "";
                    }}
                  />
                  {importedServices.length > 0 && (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <Upload className="size-3.5" />
                        ch2 / ChSet4.txt をインポート
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        className="text-destructive hover:text-destructive"
                        onClick={() => void onClearImported()}
                      >
                        <Trash2 className="size-3.5" />
                        クリア
                      </Button>
                    </>
                  )}
                </div>
              </div>

              {/* インポート済みチャンネルの検索・チェック選択 */}
              {importedServices.length === 0 ? (
                <div className="rounded-xl border bg-background p-4 text-center space-y-2">
                  <p className="text-sm text-muted-foreground">
                    TVTest の <code className="font-mono">.ch2</code> ファイル、または EDCB の{" "}
                    <code className="font-mono">ChSet4.txt</code> ファイルをインポートしてください（複数ファイルも可能です）。
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload className="size-4" />
                    ファイルを選択
                  </Button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="relative">
                    <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <Input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={`インポート済み ${importedServices.length} 件からサービス名・ID で検索`}
                      className="pl-9"
                    />
                  </div>

                  {availableNetworks.length > 1 && (
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        type="button"
                        variant={networkFilter === "all" ? "default" : "outline"}
                        size="xs"
                        onClick={() => setNetworkFilter("all")}
                      >
                        すべて ({importedServices.length})
                      </Button>
                      {availableNetworks.map((net) => (
                        <Button
                          key={net}
                          type="button"
                          variant={networkFilter === net ? "default" : "outline"}
                          size="xs"
                          onClick={() => setNetworkFilter(net)}
                        >
                          {net}
                        </Button>
                      ))}
                    </div>
                  )}

                  <div className="max-h-72 overflow-y-auto rounded-xl border bg-background divide-y divide-border">
                    {filteredServices.length === 0 ? (
                      <div className="p-4 text-center text-xs text-muted-foreground">
                        一致するサービスがありません
                      </div>
                    ) : (
                      filteredServices.map((svc) => {
                        const checked = selectedTargets.includes(svc.serviceId);
                        const rowId = `sheet-import-svc-${svc.serviceId}`;
                        return (
                          <label
                            key={svc.serviceId}
                            htmlFor={rowId}
                            className="flex items-center gap-3 px-3 py-2.5 hover:bg-accent/50 cursor-pointer transition-colors"
                          >
                            <Checkbox
                              id={rowId}
                              checked={checked}
                              onCheckedChange={(val) => toggleTarget(svc.serviceId, Boolean(val))}
                            />
                            <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
                              <div className="min-w-0 flex items-center gap-2">
                                <span className="text-sm font-medium truncate">
                                  {svc.serviceName}
                                </span>
                                <Badge variant="outline" className="text-[11px] shrink-0">
                                  {svc.networkName}
                                </Badge>
                              </div>
                              <span className="text-xs font-mono text-muted-foreground shrink-0">
                                {svc.serviceId}
                              </span>
                            </div>
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </Field>
          </div>

          <SheetFooter>
            <div className="flex justify-end gap-2 w-full">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                キャンセル
              </Button>
              <Button type="submit">{initialData ? "保存" : "追加"}</Button>
            </div>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

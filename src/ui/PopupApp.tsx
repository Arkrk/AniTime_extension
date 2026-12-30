import { useCallback, useEffect, useState } from "react";
import { ExternalLink, Server, Settings, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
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
  getActiveEmwuiEndpoint,
  isBuiltInHostOriginPattern,
  loadSettings,
  normalizeEmwuiAutoAddUrl,
  sanitizeSettings,
  saveSettings,
  type ExtensionSettings,
} from "../shared";
import { useSystemTheme } from "./use-system-theme";

/**
 * 拡張機能ポップアップ画面のルートコンポーネント
 * RadioGroup による EMWUI 接続先の切替・権限確認・設定画面への導線を提供する（Toast は表示しない）
 */
export function PopupApp() {
  useSystemTheme();
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_EXTENSION_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const [hasPermission, setHasPermission] = useState(true);

  /**
   * 選択中の接続先にホスト権限があるか判定する
   * @param targetSettings 判定対象の設定
   */
  const checkActivePermission = useCallback(async (targetSettings: ExtensionSettings) => {
    const active = getActiveEmwuiEndpoint(targetSettings);
    if (!active) {
      setHasPermission(true);
      return;
    }
    const normalized = normalizeEmwuiAutoAddUrl(active.url);
    if (!normalized.ok) {
      setHasPermission(true);
      return;
    }
    try {
      const granted =
        isBuiltInHostOriginPattern(normalized.originPattern) ||
        (await chrome.permissions.contains({ origins: [normalized.originPattern] }));
      setHasPermission(granted);
    } catch {
      setHasPermission(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const initialize = async () => {
      try {
        const loadedSettings = await loadSettings();
        if (cancelled) {
          return;
        }
        setSettings(loadedSettings);
        await checkActivePermission(loadedSettings);
      } finally {
        if (!cancelled) {
          setLoaded(true);
        }
      }
    };

    void initialize();

    const handleStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string
    ) => {
      if (areaName !== "local" || !Object.hasOwn(changes, STORAGE_KEY_SETTINGS)) {
        return;
      }
      const next = sanitizeSettings(changes[STORAGE_KEY_SETTINGS]?.newValue);
      setSettings(next);
      void checkActivePermission(next);
    };

    chrome.storage.onChanged?.addListener(handleStorageChange);

    return () => {
      cancelled = true;
      chrome.storage.onChanged?.removeListener(handleStorageChange);
    };
  }, [checkActivePermission]);

  /**
   * アクティブな EMWUI 接続先を切り替えて即座に保存する
   * @param endpointId 選択された接続先ID
   */
  const handleSelectEndpoint = async (endpointId: string) => {
    try {
      const latest = await loadSettings();
      latest.activeEmwuiEndpointId = endpointId;
      const saved = await saveSettings(latest);
      setSettings(saved);
      await checkActivePermission(saved);
    } catch {
      // ポップアップでは Toast を表示しない仕様のためサイレントにフォールバックする
    }
  };

  /**
   * 選択中の EMWUI 接続先に対するホスト権限をリクエストする
   */
  const handleGrantPermission = async () => {
    const active = getActiveEmwuiEndpoint(settings);
    if (!active) {
      return;
    }
    const normalized = normalizeEmwuiAutoAddUrl(active.url);
    if (!normalized.ok) {
      return;
    }
    try {
      await chrome.permissions.request({
        origins: [normalized.originPattern],
      });
      await checkActivePermission(settings);
    } catch {
      // 権限リクエストが拒否・キャンセルされた場合は現在の権限状態を維持する
    }
  };

  /**
   * 選択中の EMWUI URL を新しいタブで開く
   */
  const handleOpenActiveEndpoint = async () => {
    const active = getActiveEmwuiEndpoint(settings);
    if (!active) {
      return;
    }
    const normalized = normalizeEmwuiAutoAddUrl(active.url);
    if (!normalized.ok) {
      return;
    }
    try {
      await chrome.tabs.create({ url: normalized.url, active: true });
    } catch {
      // タブ作成失敗時は無視する
    }
  };

  /**
   * 拡張機能の設定画面を開く
   */
  const handleOpenOptions = async () => {
    try {
      await chrome.runtime.openOptionsPage();
    } catch {
      // 設定画面起動失敗時は無視する
    }
  };

  const activeEndpoint = getActiveEmwuiEndpoint(settings);

  return (
    <div className="w-90 bg-background text-foreground p-4 space-y-3">
      <header className="flex items-center justify-between gap-2">
        <h1 className="text-sm font-bold tracking-tight">AniTime EDCB 自動予約連携</h1>
        {activeEndpoint && (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label="選択中の EMWUI を開く"
            onClick={() => void handleOpenActiveEndpoint()}
          >
            <ExternalLink aria-hidden="true" />
          </Button>
        )}
      </header>

      <main className="space-y-3">
        {!loaded ? (
          <div className="py-8 text-center text-xs text-muted-foreground" role="status">
            読み込み中...
          </div>
        ) : settings.emwuiEndpoints.length === 0 ? (
          <div className="rounded-2xl border bg-primary-foreground overflow-hidden">
            <Empty className="p-5 gap-3 border-solid">
              <EmptyMedia variant="icon">
                <Server aria-hidden="true" />
              </EmptyMedia>
              <EmptyHeader>
                <EmptyTitle className="text-sm">EMWUI 接続先が未登録です</EmptyTitle>
                <EmptyDescription className="text-xs">
                  設定画面から EMWUI の URL を登録してください。
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          </div>
        ) : (
          <div className="space-y-1.5">
            <p
              id="popup-endpoint-group-label"
              className="text-xs font-medium text-muted-foreground px-1"
            >
              使用する EMWUI 接続先
            </p>
            <RadioGroup
              aria-labelledby="popup-endpoint-group-label"
              value={activeEndpoint?.id ?? ""}
              onValueChange={(value) => void handleSelectEndpoint(value)}
              className="grid-cols-[minmax(0,1fr)] gap-0 rounded-2xl border bg-primary-foreground overflow-hidden divide-y divide-border max-h-64 overflow-y-auto"
            >
              {settings.emwuiEndpoints.map((ep) => {
                const radioId = `popup-endpoint-${ep.id}`;
                const isActive = ep.id === activeEndpoint?.id;
                return (
                  <div
                    key={ep.id}
                    className={`min-w-0 w-full overflow-hidden px-3.5 py-2.5 flex items-center gap-3 transition-colors ${
                      isActive ? "bg-accent/60" : "hover:bg-accent/40"
                    }`}
                  >
                    <RadioGroupItem value={ep.id} id={radioId} />
                    <Label
                      htmlFor={radioId}
                      className="flex flex-col items-start gap-0.5 min-w-0 flex-1 overflow-hidden cursor-pointer font-normal"
                    >
                      <span className="block font-medium text-sm truncate w-full">{ep.name}</span>
                      <span className="block text-[11px] text-muted-foreground font-mono truncate w-full">
                        {ep.url}
                      </span>
                    </Label>
                  </div>
                );
              })}
            </RadioGroup>
          </div>
        )}

        {loaded && !hasPermission && activeEndpoint && (
          <div
            role="alert"
            className="rounded-2xl border border-destructive/30 bg-destructive/10 p-3 space-y-2"
          >
            <div className="flex items-start gap-2 text-xs text-destructive">
              <ShieldAlert className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>選択中の接続先に対するアクセス権限が未許可です。</span>
            </div>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              className="w-full"
              onClick={() => void handleGrantPermission()}
            >
              選択中の EMWUI への権限を許可
            </Button>
          </div>
        )}

        <Button
          type="button"
          variant="default"
          size="sm"
          className="w-full"
          onClick={() => void handleOpenOptions()}
        >
          <Settings aria-hidden="true" />
          設定画面を開く
        </Button>
      </main>
    </div>
  );
}

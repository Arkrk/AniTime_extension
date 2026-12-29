import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { normalizeEmwuiAutoAddUrl, type EmwuiEndpoint } from "../../shared";

interface EndpointSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialData: EmwuiEndpoint | null;
  onSubmit: (endpoint: EmwuiEndpoint) => Promise<void> | void;
}

/**
 * EMWUI 接続先（表示名・URL）を追加・編集するための Sheet コンポーネント
 * @param props Sheet 開閉状態・編集対象・送信コールバック
 */
export function EndpointSheet({
  open,
  onOpenChange,
  initialData,
  onSubmit,
}: EndpointSheetProps) {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setName(initialData?.name ?? "");
      setUrl(initialData?.url ?? "");
    }
  }, [open, initialData]);

  /**
   * 入力中の EMWUI URL を新規タブで開いて接続確認する
   */
  const handleTestOpen = async () => {
    const normalized = normalizeEmwuiAutoAddUrl(url);
    if (!normalized.ok) {
      toast.error(normalized.error);
      return;
    }
    await chrome.tabs.create({ url: normalized.url, active: true });
    toast.info("確認用に EMWUI のタブを開きました");
  };

  /**
   * フォーム入力を検証し、正規化済みの接続先データを親へ渡す
   * @param event フォーム送信イベント
   */
  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalized = normalizeEmwuiAutoAddUrl(url);
    if (!normalized.ok) {
      toast.error(normalized.error);
      return;
    }

    let fallbackName = "EMWUI";
    try {
      fallbackName = new URL(normalized.url).host;
    } catch {
      // ignore
    }

    const endpoint: EmwuiEndpoint = {
      id: initialData?.id ?? `emwui-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: name.trim() || fallbackName,
      url: normalized.url,
    };

    setSubmitting(true);
    try {
      await onSubmit(endpoint);
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        className="flex flex-col w-screen sm:w-150 max-sm:border-none"
        aria-describedby={undefined}
      >
        <SheetHeader>
          <SheetTitle>{initialData ? "EMWUI 接続先を編集" : "EMWUI 接続先を追加"}</SheetTitle>
        </SheetHeader>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="flex-1 overflow-y-auto p-4 space-y-5">
            <Field>
              <FieldLabel htmlFor="sheet-endpoint-name">表示名（任意）</FieldLabel>
              <Input
                id="sheet-endpoint-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例: Tailscale / 自宅LAN"
              />
              <FieldDescription>
                ポップアップで接続先を切り替える際に表示されます。空欄の場合はホスト名を使用します。
              </FieldDescription>
            </Field>

            <Field>
              <FieldLabel htmlFor="sheet-endpoint-url">EMWUI 自動予約ページ URL</FieldLabel>
              <Input
                id="sheet-endpoint-url"
                type="url"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://your-host.ts.net:5500/E3/#autoaddepg"
              />
              <FieldDescription>
                EMWUI 3 は <code>/E3/#autoaddepg</code>、従来版 EMWUI は{" "}
                <code>/EMWUI/autoaddepginfo.html</code> を指定してください（<code>/E3/</code>{" "}
                は <code>#autoaddepg</code>、<code>/EMWUI/</code> は{" "}
                <code>autoaddepginfo.html</code> を自動補完します）。
              </FieldDescription>
            </Field>

            <div>
              <Button type="button" variant="outline" size="sm" onClick={handleTestOpen}>
                <ExternalLink />
                URL を新しいタブで開いて確認
              </Button>
            </div>
          </div>

          <SheetFooter>
            <div className="flex justify-end gap-2 w-full">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={submitting}
              >
                キャンセル
              </Button>
              <Button type="submit" disabled={submitting}>
                {initialData ? "保存" : "追加"}
              </Button>
            </div>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

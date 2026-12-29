import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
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
import {
  FOLDER_MACRO_DEFINITIONS,
  expandFolderTemplate,
  type RecFolderPresetSetting,
} from "../../shared";

const PREVIEW_SAMPLE_CONTEXT = {
  rawWorkName: "Re:ゼロから始める異世界生活（第4期）",
  seasonYear: 2026,
  seasonMonth: 4,
};

interface RecFolderPresetSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialData: RecFolderPresetSetting | null;
  titlePrefix?: string;
  onSubmit: (preset: RecFolderPresetSetting) => void;
}

/**
 * 録画設定「ファイル出力」の既定値1件を追加・編集するための Sheet コンポーネント
 * フォルダ入力欄に放送開始クール・作品名マクロ挿入ボタンとリアルタイム展開プレビューを備える
 * @param props Sheet 開閉状態・編集対象・見出し接頭辞・送信コールバック
 */
export function RecFolderPresetSheet({
  open,
  onOpenChange,
  initialData,
  titlePrefix = "ファイル出力",
  onSubmit,
}: RecFolderPresetSheetProps) {
  const [recFolder, setRecFolder] = useState("");
  const [writePlugIn, setWritePlugIn] = useState("");
  const [recNamePlugIn, setRecNamePlugIn] = useState("");
  const [recNameOption, setRecNameOption] = useState("");
  const folderInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setRecFolder(initialData?.recFolder ?? "");
      setWritePlugIn(initialData?.writePlugIn ?? "");
      setRecNamePlugIn(initialData?.recNamePlugIn ?? "");
      setRecNameOption(initialData?.recNameOption ?? "");
    }
  }, [open, initialData]);

  /**
   * フォルダ入力欄のカーソル位置へ AniTime マクロトークンを挿入する
   * @param token 挿入するマクロ文字列
   */
  const insertMacroToken = (token: string) => {
    const input = folderInputRef.current;
    if (!input) {
      setRecFolder((prev) => prev + token);
      return;
    }
    const start = input.selectionStart ?? recFolder.length;
    const end = input.selectionEnd ?? recFolder.length;
    const nextValue = recFolder.slice(0, start) + token + recFolder.slice(end);
    setRecFolder(nextValue);
    const nextCaret = start + token.length;
    window.requestAnimationFrame(() => {
      input.focus();
      input.setSelectionRange(nextCaret, nextCaret);
    });
  };

  /**
   * 入力内容を検証して親コンポーネントへ渡す
   * @param event フォーム送信イベント
   */
  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleaned: RecFolderPresetSetting = {
      recFolder: recFolder.trim(),
      writePlugIn: writePlugIn.trim(),
      recNamePlugIn: recNamePlugIn.trim(),
      recNameOption: recNameOption.trim(),
    };

    if (
      !cleaned.recFolder &&
      !cleaned.writePlugIn &&
      !cleaned.recNamePlugIn &&
      !cleaned.recNameOption
    ) {
      toast.error("少なくとも1つの項目を入力してください");
      return;
    }

    onSubmit(cleaned);
    onOpenChange(false);
  };

  const expandedPreview = recFolder.trim()
    ? expandFolderTemplate(recFolder.trim(), PREVIEW_SAMPLE_CONTEXT)
    : "（空欄 = デフォルト保存フォルダ）";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        className="flex flex-col w-screen sm:w-150 max-sm:border-none"
        aria-describedby={undefined}
      >
        <SheetHeader>
          <SheetTitle>
            {initialData ? `${titlePrefix}を編集` : `${titlePrefix}を追加`}
          </SheetTitle>
        </SheetHeader>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="flex-1 overflow-y-auto p-4 space-y-5">
            <Field>
              <FieldLabel htmlFor="sheet-rec-folder">フォルダ</FieldLabel>
              <Input
                ref={folderInputRef}
                id="sheet-rec-folder"
                value={recFolder}
                onChange={(e) => setRecFolder(e.target.value)}
                placeholder="例: D:\Recorded\{seasonJp}\{title}"
              />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {FOLDER_MACRO_DEFINITIONS.map((macro) => (
                  <Button
                    key={macro.token}
                    type="button"
                    variant="secondary"
                    size="xs"
                    className="font-mono"
                    title={`${macro.label}（例: ${macro.example}）`}
                    onClick={() => insertMacroToken(macro.token)}
                  >
                    {macro.token}
                  </Button>
                ))}
              </div>
              <div className="rounded-xl border bg-muted/50 px-3 py-2 text-xs text-muted-foreground break-all">
                <span>展開プレビュー: </span>
                <span className="font-mono text-foreground font-medium">{expandedPreview}</span>
              </div>
              <FieldDescription>
                <code>{"{title}"}</code> には括弧除去前の作品名が入り、Windows のフォルダ禁止文字（
                <code>\ / : * ? &quot; &lt; &gt; |</code>・末尾ドット等）は全角文字等へ自動正規化されます。
              </FieldDescription>
            </Field>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field>
                <FieldLabel htmlFor="sheet-write-plugin">出力PlugIn</FieldLabel>
                <Input
                  id="sheet-write-plugin"
                  list="sheet-write-plugin-list"
                  value={writePlugIn}
                  onChange={(e) => setWritePlugIn(e.target.value)}
                  placeholder="空欄 = EMWUI初期値"
                />
                <datalist id="sheet-write-plugin-list">
                  <option value="Write_Default.dll" />
                </datalist>
              </Field>

              <Field>
                <FieldLabel htmlFor="sheet-recname-plugin">ファイル名PlugIn</FieldLabel>
                <Input
                  id="sheet-recname-plugin"
                  list="sheet-recname-plugin-list"
                  value={recNamePlugIn}
                  onChange={(e) => setRecNamePlugIn(e.target.value)}
                  placeholder="空欄 = 変更しない"
                />
                <datalist id="sheet-recname-plugin-list">
                  <option value="RecName_Macro.dll" />
                </datalist>
              </Field>
            </div>

            <Field>
              <FieldLabel htmlFor="sheet-recname-option">
                ファイル名PlugInオプション（マクロ）
              </FieldLabel>
              <Input
                id="sheet-recname-option"
                value={recNameOption}
                onChange={(e) => setRecNameOption(e.target.value)}
                placeholder="空欄 = 変更しない（例: $Title2$.ts）"
              />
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

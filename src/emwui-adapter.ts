/**
 * EDCB Material WebUI（従来版 EMWUI / EMWUI 3）へ注入される自動入力スクリプト
 * ビルド時に esbuild で単一 IIFE（クラシック script）へバンドルされる
 */
import { ANITIME_SERVICE_ID_MAP } from "./generated/anitime-service-map";
import { expandFolderTemplate } from "./shared";

(() => {
  type TriStateSetting = "default" | "on" | "off";
  type ServiceMatchMode = "all_subchannels" | "primary_only";
  type DurationMaxMode = "fixed" | "program_duration";
  type DayOfWeekJa = "日" | "月" | "火" | "水" | "木" | "金" | "土";

  interface DateListRule {
    mode: "range" | "days";
    startDayOfWeek: DayOfWeekJa;
    endDayOfWeek: DayOfWeekJa;
    days: DayOfWeekJa[];
    startTime: string;
    endTime: string;
  }

  interface ChannelMappingRule {
    sourceName: string;
    targets: string[];
  }

  interface RecFolderPresetSetting {
    recFolder: string;
    writePlugIn: string;
    recNamePlugIn: string;
    recNameOption: string;
  }

  interface ExtensionSettings {
    showAutofillBanner: boolean;
    autoSubmit: boolean;
    serviceMatchMode: ServiceMatchMode;
    selectPremiumService?: boolean;
    channelMappings: ChannelMappingRule[];
    notKey: string;
    regExpFlag: boolean;
    aimaiFlag: boolean;
    titleOnlyFlag: boolean;
    caseFlag: boolean;
    defaultAnimeGenre: boolean;
    dateListRules: DateListRule[];
    notDateFlag: boolean;
    freeCAFlag: "" | "0" | "1" | "2";
    chkDurationMin: number | null;
    chkDurationMaxMode: DurationMaxMode;
    chkDurationMax: number | null;
    chkDurationMaxMultiplier: number;
    chkRecEnd: boolean;
    chkRecNoService: boolean;
    chkRecDay: number | null;
    presetID: string;
    recMode: "" | "0" | "1" | "2" | "3" | "4" | "5";
    tuijyuuFlag: TriStateSetting;
    priority: "" | "1" | "2" | "3" | "4" | "5";
    pittariFlag: TriStateSetting;
    useDefMarginFlag: TriStateSetting;
    startMargin: number | null;
    endMargin: number | null;
    serviceMode: TriStateSetting;
    serviceMode_1: boolean;
    serviceMode_2: boolean;
    recFolderPresets: RecFolderPresetSetting[];
    partialRecFlag: TriStateSetting;
    partialRecFolderPresets: RecFolderPresetSetting[];
    continueRecFlag: TriStateSetting;
    tunerID: string;
    suspendMode: "" | "0" | "1" | "2" | "3" | "4";
    rebootFlag: TriStateSetting;
    batFilePath: string;
    batFileTag: string;
  }

  interface ChannelTarget {
    channelName: string;
    areaName: string | null;
  }

  interface AutoReservePayload {
    version: 1;
    requestId: string;
    keyword: string;
    rawWorkName: string;
    seasonYear: number | null;
    seasonMonth: number | null;
    durationMinutes: number | null;
    channels: ChannelTarget[];
    colorId: number | null;
  }

  interface PendingTask {
    reusedTab?: boolean;
    payload: AutoReservePayload;
    settings: ExtensionSettings;
  }

  interface MdlElement extends HTMLElement {
    MaterialTextfield?: { change: (value: string) => void; checkDirty?: () => void; checkDisabled?: () => void };
    MaterialCheckbox?: { check: () => void; uncheck: () => void; enable?: () => void; disable?: () => void };
    MaterialSwitch?: { on: () => void; off: () => void };
    MaterialRadio?: { check: () => void; uncheck: () => void };
  }

  /**
   * 曜日ラベルと EMWUI #dateList 内チェックボックス ID の対応表（水曜は EMWUI 仕様で #wen）
   */
  const DAY_OF_WEEK_CHECKBOX_ID: Record<DayOfWeekJa, string> = {
    "日": "#sun",
    "月": "#mon",
    "火": "#tue",
    "水": "#wen",
    "木": "#thu",
    "金": "#fri",
    "土": "#sat",
  };

  /**
   * 放送局名のエイリアス辞書（AniTime DB の正規化チャンネル名 → EMWUI 側の別表記候補配列）
   * 元の正規化名自体は解決処理側で自動追加されるため、EMWUI と表記が異なる局の別名のみ定義する
   */
  const CHANNEL_ALIAS_MAP: Record<string, string[]> = {
    // 関東広域圏
    "テレビ東京": ["テレ東"],
    "tbsテレビ": ["tbs"],
    "日本テレビ": ["日テレ"],
    "とちぎテレビ": ["とちテレ"],
    "群馬テレビ": ["ぐんテレ", "gtv"],
    "テレビ神奈川": ["tvk"],
    "テレビ埼玉": ["テレ玉"],
    "千葉テレビ": ["チバテレ"],

    // 全国
    "nhkeテレ": ["nhk教育"],

    // BS
    "bs11": ["bs11イレブン"],
    "bsテレ東": ["bsジャパン"],
    "bs-tbs": ["bstbs"],
    "bs12トゥエルビ": ["bs12"],

    // 近畿広域圏
    "mbs": ["mbs毎日放送"],
    "abcテレビ": ["朝日放送テレビ"],
    "読売テレビ": ["ytv"],
    "関西テレビ": ["カンテレ"],
    "bbcびわ湖放送": ["びわ湖放送"],
    "テレビ和歌山": ["wtv"],
    "奈良テレビ": ["tvn"],

    // 中京広域圏
    "cbcテレビ": ["cbc"],
    "メ~テレ": ["メーテレ", "名古屋テレビ"],
    "岐阜放送": ["ぎふチャン", "gbs"],

    // 専門チャンネル
    "at-x": ["atx", "アニメシアターx"],
    "アニマックス": ["bsアニマックス"],
    "チャンネルneco": ["映画・chneco", "chneco"],
    "カートゥーンネットワーク": ["カートゥーン"],
    "ディズニー・チャンネル": ["ディズニーch", "ディズニーチャンネル"],

    // 北海道
    "テレビ北海道": ["tvh"],
    "hbc北海道放送": ["hbc", "hbcテレビ", "北海道放送"],
    "htb北海道テレビ": ["htb", "北海道テレビ"],
    "札幌テレビ": ["stv札幌テレビ", "stv"],
    "北海道文化放送": ["uhb"],

    // 福岡県
    "tvq九州放送": ["テレq", "tvq"],
    "rkb毎日放送": ["rkb"],
    "kbc九州朝日放送": ["kbcテレビ", "九州朝日放送"],
    "fbs福岡放送": ["fbs"],
    "テレビ西日本": ["tnc"],
  };

  /**
   * AniTime DB のエリア名から EMWUI の地域局名に含まれる都市キーワードへ変換する辞書
   */
  const AREA_REGION_KEYWORDS: Record<string, string[]> = {
    "関東広域圏": ["東京", "水戸", "宇都宮", "前橋"],
    "近畿広域圏": ["大阪", "京都", "神戸", "大津", "奈良", "和歌山"],
    "中京広域圏": ["名古屋", "岐阜", "津"],
    "北海道": ["札幌", "函館", "旭川", "帯広", "釧路", "北見", "室蘭"],
    "福岡県": ["福岡", "北九州"],
  };

  /**
   * 録画設定の「ファイル出力」（#preset または #partialpreset）へ既定値行を追加・入力する
   * EMWUI の .addPreset クリックハンドラを利用して正しい DOM 構造を生成させた上で各欄へ値を設定する
   * @param recsetSection #recset セクション要素
   * @param containerSelector コンテナセレクタ（"#preset" または "#partialpreset"）
   * @param labelPrefix 通知・警告用のラベル接頭辞
   * @param presets 設定されたファイル出力リスト
   * @param payload 自動予約ペイロード
   * @param summaryItems 通知バナー用の要約配列
   * @param warnings 通知バナー用の警告配列
   */
  function applyRecFolderPresets(
    recsetSection: HTMLElement,
    containerSelector: "#preset" | "#partialpreset",
    labelPrefix: string,
    presets: RecFolderPresetSetting[],
    payload: AutoReservePayload,
    summaryItems: string[],
    warnings: string[]
  ): void {
    if (!Array.isArray(presets) || presets.length === 0) {
      return;
    }

    const presetContainer = recsetSection.querySelector<HTMLElement>(containerSelector);
    const addButton = presetContainer?.querySelector<HTMLElement>(".addPreset");
    if (!presetContainer || !addButton) {
      warnings.push(`${labelPrefix}の追加ボタン（${containerSelector} .addPreset）が見つかりませんでした。`);
      return;
    }

    if (containerSelector === "#partialpreset" && presetContainer.style.display === "none") {
      presetContainer.style.display = "";
    }

    const getPresetRows = (): HTMLElement[] =>
      Array.from(presetContainer.children).filter(
        (child): child is HTMLElement =>
          child instanceof HTMLElement && !child.classList.contains("addPreset")
      );

    for (let i = 0; i < presets.length; i++) {
      const rule = presets[i];
      let rows = getPresetRows();
      while (rows.length <= i) {
        const beforeCount = rows.length;
        addButton.click();
        rows = getPresetRows();
        if (rows.length <= beforeCount) {
          warnings.push(`${labelPrefix} ${i + 1} 行目の追加に失敗しました。`);
          return;
        }
      }

      const row = rows[i];

      // 1. フォルダパス（マクロ展開済み）
      if (rule.recFolder) {
        const expandedFolder = expandFolderTemplate(rule.recFolder, payload);
        const folderInput =
          row.querySelector<HTMLInputElement>('input[name^="recFolder"], input[name*="Folder" i]') ||
          row.querySelector<HTMLInputElement>('input[type="text"], input:not([type])');
        if (folderInput) {
          setTextFieldValue(folderInput, expandedFolder);
          summaryItems.push(`${labelPrefix}: ${expandedFolder}`);
        } else {
          warnings.push(`${labelPrefix} ${i + 1} 行目のフォルダ入力欄が見つかりませんでした。`);
        }
      }

      // 2. 出力PlugIn
      if (rule.writePlugIn) {
        const writeSelect =
          row.querySelector<HTMLSelectElement>('select[name^="writePlugIn"], select[name*="write" i]') ||
          row.querySelectorAll<HTMLSelectElement>("select")[0] ||
          null;
        if (!setSelectValue(writeSelect, rule.writePlugIn)) {
          warnings.push(`出力PlugIn「${rule.writePlugIn}」が選択肢に見つかりませんでした。`);
        }
      }

      // 3. ファイル名PlugIn（変更するとオプション欄の有効状態が連動する）
      if (rule.recNamePlugIn) {
        const recNameSelect =
          row.querySelector<HTMLSelectElement>('select[name^="recNamePlugIn"], select[name*="recName" i]') ||
          row.querySelectorAll<HTMLSelectElement>("select")[1] ||
          null;
        if (!setSelectValue(recNameSelect, rule.recNamePlugIn)) {
          warnings.push(`ファイル名PlugIn「${rule.recNamePlugIn}」が選択肢に見つかりませんでした。`);
        }
      }

      // 4. ファイル名PlugInオプション（マクロ）
      if (rule.recNameOption) {
        const allTextInputs = Array.from(
          row.querySelectorAll<HTMLInputElement>('input[type="text"], input:not([type])')
        );
        const optionInput =
          row.querySelector<HTMLInputElement>(
            'input[name="recName"], input[name^="recName"]:not([name*="PlugIn"]), input.recName, input[name*="Option" i]'
          ) ||
          allTextInputs[1] ||
          null;
        if (optionInput) {
          setTextFieldValue(optionInput, rule.recNameOption);
        } else {
          warnings.push(`${labelPrefix} ${i + 1} 行目のファイル名オプション欄が見つかりませんでした。`);
        }
      }
    }
  }

  /**
   * 比較用に放送局名やテキストを正規化する（NFKC・小文字・空白除去・長音記号類統一）
   * @param value 正規化対象文字列
   * @returns 正規化済み文字列
   */
  function normalizeLabel(value: string): string {
    return value
      .normalize("NFKC")
      .replace(/[‐‑‒–—―−－]/g, "-")
      .replace(/[～〜~]/g, "~")
      .replace(/[\s\u3000]+/g, "")
      .toLowerCase();
  }

  /**
   * EMWUI のサービス option 表示テキストから `(地デジ) ` 等のネットワーク接頭辞を除去する
   * @param text option の表示テキスト
   * @returns 接頭辞除去後のサービス名
   */
  function stripNetworkPrefix(text: string): string {
    return text.replace(/^\([^)]+\)\s*/, "").trim();
  }

  /**
   * 正規化済みサービス名からサブチャンネル番号（末尾の数字や `・181` 等）を除いたベース局名を抽出する
   * @param normalizedService 正規化済みのサービス名（ネットワーク接頭辞除去後）
   * @returns ベース局名
   */
  function extractBaseStationName(normalizedService: string): string {
    return normalizedService
      .replace(/[・･]\d{1,3}$/, "")
      .replace(/0\d{2}$/, "")
      .replace(
        /[1-9](?=[・･]|東京|大阪|名古屋|札幌|函館|旭川|帯広|釧路|北見|室蘭|秋田|福島|長野|京都|神戸|大津|奈良|和歌山|岐阜|津|水戸|宇都宮|前橋|松山|福岡|北九州|熊本|長崎|大分|佐賀|$)/,
        ""
      )
      .replace(/[1-9]$/, "");
  }

  /**
   * 指定された CSS セレクタの要素が DOM に現れるまで待機する
   * @param selector 待機対象セレクタ
   * @param timeoutMs 最大待機ミリ秒
   * @returns 見つかった要素、タイムアウト時は null
   */
  function waitForElement<T extends Element>(selector: string, timeoutMs = 3000): Promise<T | null> {
    const existing = document.querySelector<T>(selector);
    if (existing) {
      return Promise.resolve(existing);
    }

    return new Promise((resolve) => {
      const start = Date.now();
      const timer = window.setInterval(() => {
        const found = document.querySelector<T>(selector);
        if (found) {
          window.clearInterval(timer);
          resolve(found);
          return;
        }
        if (Date.now() - start >= timeoutMs) {
          window.clearInterval(timer);
          resolve(null);
        }
      }, 50);
    });
  }

  /**
   * input / change イベントをバブリングありで発火する
   * @param element 対象フォーム要素
   */
  function dispatchFormEvents(element: HTMLElement): void {
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  }

  /**
   * MDL テキストフィールドへ値を設定し、表示クラスとイベントを同期する
   * @param input 対象の input 要素
   * @param value 設定する文字列
   */
  function setTextFieldValue(input: HTMLInputElement | null, value: string): void {
    if (!input) {
      return;
    }
    const container = input.closest<MdlElement>(".mdl-js-textfield");
    if (input.disabled) {
      input.disabled = false;
      container?.classList.remove("is-disabled");
    }
    if (container?.MaterialTextfield && typeof container.MaterialTextfield.change === "function") {
      container.MaterialTextfield.change(value);
    } else {
      input.value = value;
      container?.classList.toggle("is-dirty", value.length > 0);
    }
    dispatchFormEvents(input);
  }

  /**
   * MDL チェックボックスのチェック状態を更新し、見た目とイベントを同期する
   * @param input 対象の checkbox input 要素
   * @param checked 設定する真偽値
   */
  function setCheckboxValue(input: HTMLInputElement | null, checked: boolean): void {
    if (!input) {
      return;
    }
    const label = input.closest<MdlElement>(".mdl-js-checkbox");
    if (input.disabled) {
      input.disabled = false;
      label?.classList.remove("is-disabled");
    }
    if (label?.MaterialCheckbox) {
      if (checked) {
        label.MaterialCheckbox.check();
      } else {
        label.MaterialCheckbox.uncheck();
      }
    } else {
      input.checked = checked;
      label?.classList.toggle("is-checked", checked);
    }
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  /**
   * MDL スイッチの ON/OFF 状態を更新し、見た目とイベントを同期する
   * @param input 対象の switch input 要素
   * @param checked 設定する真偽値
   */
  function setSwitchValue(input: HTMLInputElement | null, checked: boolean): void {
    if (!input) {
      return;
    }
    const label = input.closest<MdlElement>(".mdl-js-switch");
    if (label?.MaterialSwitch) {
      if (checked) {
        label.MaterialSwitch.on();
      } else {
        label.MaterialSwitch.off();
      }
    } else {
      input.checked = checked;
      label?.classList.toggle("is-checked", checked);
    }
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  /**
   * MDL ラジオボタンを選択状態にし、見た目と change イベントを同期する
   * @param input 対象の radio input 要素
   */
  function setRadioChecked(input: HTMLInputElement | null): void {
    if (!input) {
      return;
    }
    const label = input.closest<MdlElement>(".mdl-js-radio");
    if (label?.MaterialRadio && typeof label.MaterialRadio.check === "function") {
      label.MaterialRadio.check();
    } else {
      input.checked = true;
      label?.classList.add("is-checked");
    }
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  /**
   * 検索条件の「時間絞り込み」（#dateList）へ拡張既定値ルールのみを反映する
   * AniTime 側の番組放送曜日・放送時間は一切入力しない
   * @param rules 設定された時間絞り込みルール配列
   * @param notDateFlag NOT扱いフラグ
   * @param summaryItems 通知バナー用の要約配列
   * @param warnings 通知バナー用の警告配列
   */
  function applyDateListRules(
    rules: DateListRule[],
    notDateFlag: boolean,
    summaryItems: string[],
    warnings: string[]
  ): void {
    const notDateCheckbox = document.querySelector<HTMLInputElement>("#notdate");
    setCheckboxValue(notDateCheckbox, notDateFlag);

    if (!Array.isArray(rules) || rules.length === 0) {
      return;
    }

    const addButton = document.querySelector<HTMLButtonElement>("#add_dateList");
    const dayRangeRadio = document.querySelector<HTMLInputElement>("#dayList");
    const dayOfWeekRadio = document.querySelector<HTMLInputElement>("#DayOfWeek");
    const startDaySelect = document.querySelector<HTMLSelectElement>("#startDayOfWeek");
    const endDaySelect = document.querySelector<HTMLSelectElement>("#endDayOfWeek");
    const startTimeInput = document.querySelector<HTMLInputElement>("#startTime");
    const endTimeInput = document.querySelector<HTMLInputElement>("#endTime");

    if (!addButton || !startTimeInput || !endTimeInput) {
      warnings.push("時間絞り込みの操作要素（#add_dateList / #startTime / #endTime）が見つかりませんでした。");
      return;
    }

    let addedCount = 0;
    for (const rule of rules) {
      if (rule.mode === "range") {
        setRadioChecked(dayRangeRadio);
        setSelectValue(startDaySelect, rule.startDayOfWeek);
        setSelectValue(endDaySelect, rule.endDayOfWeek);
      } else {
        setRadioChecked(dayOfWeekRadio);
        const daySet = new Set(rule.days);
        for (const [dayLabel, selector] of Object.entries(DAY_OF_WEEK_CHECKBOX_ID) as [DayOfWeekJa, string][]) {
          const cb = document.querySelector<HTMLInputElement>(selector);
          setCheckboxValue(cb, daySet.has(dayLabel));
        }
      }

      setTextFieldValue(startTimeInput, rule.startTime);
      setTextFieldValue(endTimeInput, rule.endTime);
      addButton.click();
      addedCount += 1;
    }

    if (addedCount > 0) {
      summaryItems.push(`時間絞り込み（既定値）: ${addedCount}件${notDateFlag ? " (NOT)" : ""}`);
    }
  }

  /**
   * 単一選択 select 要素へ値を設定する（該当 option が存在する場合のみ）
   * @param select 対象の select 要素
   * @param value 設定する option の value
   * @returns 設定できた場合は true
   */
  function setSelectValue(select: HTMLSelectElement | null, value: string): boolean {
    if (!select) {
      return false;
    }
    const exists = Array.from(select.options).some((opt) => opt.value === value);
    if (!exists) {
      return false;
    }
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }

  /**
   * 3値トグル設定が "on" / "off" の場合のみチェックボックスまたはスイッチへ適用する
   * @param input 対象 input 要素
   * @param setting 3値設定
   * @param kind checkbox または switch
   */
  function applyTriState(
    input: HTMLInputElement | null,
    setting: TriStateSetting,
    kind: "checkbox" | "switch"
  ): void {
    if (setting === "default") {
      return;
    }
    const checked = setting === "on";
    if (kind === "switch") {
      setSwitchValue(input, checked);
    } else {
      setCheckboxValue(input, checked);
    }
  }

  /**
   * EMWUI のサービス一覧（select#serviceList / select#service）から対象放送局に一致する option を解決する
   * 1. カスタムマッピング一致 → 2. TSV由来確定 NID-TSID-SID 完全一致 → 3. テキスト/エイリアス一致（フォールバック）
   * @param select サービス選択 select 要素
   * @param channelName 本アプリのチャンネル名
   * @param areaName 本アプリのエリア名
   * @param customMappings カスタム放送局マッピング
   * @param matchMode サブチャンネルの選択モード
   * @param selectPremiumService スカパー！プレミアムサービス（NID=10）を選択するかどうか
   * @returns 一致した option 配列とマッチ方式の説明
   */
  function resolveServiceOptions(
    select: HTMLSelectElement,
    channelName: string | null,
    areaName: string | null,
    customMappings: ChannelMappingRule[],
    matchMode: ServiceMatchMode,
    selectPremiumService: boolean
  ): { matched: HTMLOptionElement[]; strategy: string } {
    if (!channelName) {
      return { matched: [], strategy: "チャンネル名未指定" };
    }

    const options = Array.from(select.options);
    const normalizedChannel = normalizeLabel(channelName);

    // 1. カスタムマッピングを最優先で照合する
    const customRule = customMappings.find(
      (rule) => normalizeLabel(rule.sourceName) === normalizedChannel
    );
    if (customRule) {
      const matchedByRule: HTMLOptionElement[] = [];
      for (const target of customRule.targets) {
        const normalizedTarget = normalizeLabel(target);
        for (const opt of options) {
          if (matchedByRule.includes(opt)) {
            continue;
          }
          const rawLabel = stripNetworkPrefix(opt.textContent || "");
          const normalizedOpt = normalizeLabel(rawLabel);
          if (
            opt.value === target ||
            normalizedOpt === normalizedTarget ||
            normalizedOpt.includes(normalizedTarget)
          ) {
            matchedByRule.push(opt);
          }
        }
      }
      if (matchedByRule.length > 0) {
        return {
          matched: matchMode === "primary_only" ? [matchedByRule[0]] : matchedByRule,
          strategy: "カスタムマッピング",
        };
      }
    }

    // 2. TSV 由来の確定 NID-TSID-SID マップで完全一致照合する（AniTime 59局＋全国NHK）
    const idEntry = ANITIME_SERVICE_ID_MAP[normalizedChannel];
    if (idEntry) {
      const optionByValue = new Map<string, HTMLOptionElement>();
      for (const opt of options) {
        if (!optionByValue.has(opt.value)) {
          optionByValue.set(opt.value, opt);
        }
      }

      const pickByIds = (ids: readonly string[]): HTMLOptionElement[] => {
        const found: HTMLOptionElement[] = [];
        for (const id of ids) {
          const opt = optionByValue.get(id);
          if (opt) {
            found.push(opt);
          }
        }
        return found;
      };

      let idMatched: HTMLOptionElement[] = [];
      let idStrategy = "ID一致";

      if (selectPremiumService && idEntry.premiumIds.length > 0) {
        // スカパー！プレミアム選択ON時はプレミアム側（NID=10）を優先し、EMWUIに無ければ標準側へフォールバック
        const premiumMatched = pickByIds(idEntry.premiumIds);
        if (premiumMatched.length > 0) {
          idMatched = premiumMatched;
          idStrategy = "ID一致（プレミアム）";
        } else {
          idMatched = pickByIds(idEntry.standardIds);
        }
      } else {
        idMatched = pickByIds(idEntry.standardIds);
      }

      if (idMatched.length > 1 && areaName) {
        const regionKeywords = AREA_REGION_KEYWORDS[areaName];
        if (regionKeywords) {
          const regionFiltered = idMatched.filter((opt) => {
            const stripped = stripNetworkPrefix(opt.textContent || "");
            return regionKeywords.some((kw) => stripped.includes(kw));
          });
          if (regionFiltered.length > 0) {
            idMatched = regionFiltered;
            idStrategy += "（エリア絞り込み）";
          }
        }
      }

      if (idMatched.length > 0) {
        return {
          matched: matchMode === "primary_only" ? [idMatched[0]] : idMatched,
          strategy: idStrategy,
        };
      }
    }

    // 3. フォールバック：正規化テキスト・エイリアス照合（将来のTSID変更やCATV差異への備え）
    const candidateKeys = new Set<string>([normalizedChannel]);
    const aliases = CHANNEL_ALIAS_MAP[normalizedChannel];
    if (aliases) {
      for (const alias of aliases) {
        candidateKeys.add(normalizeLabel(alias));
      }
    }

    // スカパー！プレミアム選択OFF時は NID=10 の選択肢を除外する
    const fallbackOptions = selectPremiumService
      ? options
      : options.filter((opt) => !opt.value.startsWith("10-"));

    const parsedOptions = fallbackOptions.map((opt) => {
      const stripped = stripNetworkPrefix(opt.textContent || "");
      const normalizedFull = normalizeLabel(stripped);
      const base = extractBaseStationName(normalizedFull);
      return { opt, stripped, normalizedFull, base };
    });

    // 3a. 正規化フル一致またはベース局名完全一致
    let matches = parsedOptions.filter(
      (item) => candidateKeys.has(item.normalizedFull) || candidateKeys.has(item.base)
    );
    let strategy = "自動一致";

    // 3b. 地域名付き局（例: NHK総合1・東京）への前方一致（地デジ局が CS に誤マッチしないようガード）
    if (matches.length === 0) {
      const isSpecialtyArea = areaName === "専門チャンネル";
      matches = parsedOptions.filter((item) => {
        const isCsOption =
          item.opt.classList.contains("network6") ||
          item.opt.classList.contains("network7") ||
          item.opt.value.startsWith("6-") ||
          item.opt.value.startsWith("7-");
        if (!isSpecialtyArea && isCsOption) {
          return false;
        }
        for (const key of candidateKeys) {
          if (item.base.startsWith(key) || item.normalizedFull.startsWith(key)) {
            return true;
          }
        }
        return false;
      });
      strategy = "前方一致";
    }

    // 3c. 部分一致（BS/CS ネットワーク不一致による誤マッチを避ける）
    if (matches.length === 0) {
      const isBsChannel = normalizedChannel.startsWith("bs");
      const isSpecialtyArea = areaName === "専門チャンネル";
      matches = parsedOptions.filter((item) => {
        const isBsOption =
          item.opt.classList.contains("network3") || item.opt.value.startsWith("4-");
        const isCsOption =
          item.opt.classList.contains("network6") ||
          item.opt.classList.contains("network7") ||
          item.opt.value.startsWith("6-") ||
          item.opt.value.startsWith("7-");
        if (!isBsChannel && !isSpecialtyArea && isBsOption) {
          return false;
        }
        if (!isSpecialtyArea && isCsOption) {
          return false;
        }
        for (const key of candidateKeys) {
          if (key.length >= 2 && item.normalizedFull.includes(key)) {
            return true;
          }
        }
        return false;
      });
      strategy = "部分一致";
    }

    // 複数地域がヒットした場合（例: NHK総合・東京 / 大阪 / 名古屋）はエリア名で絞り込む
    if (matches.length > 1 && areaName) {
      const regionKeywords = AREA_REGION_KEYWORDS[areaName] || [areaName];
      const regionFiltered = matches.filter((item) =>
        regionKeywords.some((kw) => item.stripped.includes(kw))
      );
      if (regionFiltered.length > 0) {
        matches = regionFiltered;
        strategy += "（エリア絞り込み）";
      }
    }

    const resultOptions = matches.map((m) => m.opt);
    if (resultOptions.length === 0) {
      return { matched: [], strategy: "一致なし" };
    }

    return {
      matched: matchMode === "primary_only" ? [resultOptions[0]] : resultOptions,
      strategy,
    };
  }

  let activeBannerTimerId: number | null = null;

  /**
   * Lucide 風の細線 SVG アイコンを安全な DOM API のみで生成する
   * @param kind アイコン種別（"check" | "alert" | "close"）
   * @param size ピクセルサイズ
   * @returns 生成した SVG 要素
   */
  function createBannerIconSvg(kind: "check" | "alert" | "close", size: number): SVGSVGElement {
    const SVG_NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");

    const addEl = (tag: string, attrs: Record<string, string>) => {
      const el = document.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) {
        el.setAttribute(k, v);
      }
      svg.appendChild(el);
    };

    if (kind === "check") {
      addEl("circle", { cx: "12", cy: "12", r: "10" });
      addEl("path", { d: "m9 12 2 2 4-4" });
    } else if (kind === "alert") {
      addEl("path", {
        d: "m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3",
      });
      addEl("path", { d: "M12 9v4" });
      addEl("path", { d: "M12 17h.01" });
    } else {
      addEl("path", { d: "M18 6 6 18" });
      addEl("path", { d: "m6 6 12 12" });
    }

    return svg;
  }

  /**
   * ページ右下に設定画面・ポップアップと調和したリッチな自動入力通知を表示する（5秒後に自動消去）
   * EMWUI 側のグローバル CSS と干渉しないよう Shadow DOM を用い、安全な DOM API のみで構築する
   * @param title バナー見出し
   * @param items 表示する詳細行リスト
   * @param warnings 警告メッセージリスト
   */
  function showResultBanner(title: string, items: string[], warnings: string[]): void {
    const AUTO_DISMISS_MS = 5000;
    const EXIT_ANIMATION_MS = 200;

    if (activeBannerTimerId !== null) {
      window.clearTimeout(activeBannerTimerId);
      activeBannerTimerId = null;
    }

    const existing = document.getElementById("anitime-edcb-autofill-banner");
    if (existing) {
      existing.remove();
    }

    const hasWarnings = warnings.length > 0;

    const host = document.createElement("div");
    host.id = "anitime-edcb-autofill-banner";
    host.setAttribute("role", "status");
    host.setAttribute("aria-live", "polite");
    Object.assign(host.style, {
      position: "fixed",
      right: "16px",
      bottom: "16px",
      zIndex: "2147483647",
      maxWidth: "396px",
      width: "calc(100vw - 32px)",
      pointerEvents: "auto",
    });

    const root: ShadowRoot | HTMLElement =
      typeof host.attachShadow === "function" ? host.attachShadow({ mode: "open" }) : host;

    const style = document.createElement("style");
    style.textContent = `
      :host {
        --bg: rgba(255, 255, 255, 0.96);
        --surface: #fafafa;
        --fg: #0a0a0a;
        --muted: #737373;
        --border: #e5e5e5;
        --divider: #ececec;
        --accent-hover: #f4f4f5;
        --shadow: 0 12px 32px -4px rgba(0, 0, 0, 0.14), 0 4px 12px -2px rgba(0, 0, 0, 0.06);
        --status-bg: ${hasWarnings ? "rgba(245, 158, 11, 0.14)" : "rgba(16, 185, 129, 0.12)"};
        --status-fg: ${hasWarnings ? "#d97706" : "#059669"};
        --bar-color: ${hasWarnings ? "#f59e0b" : "#10b981"};
        --warn-bg: rgba(245, 158, 11, 0.08);
        --warn-border: rgba(245, 158, 11, 0.28);
        --warn-fg: #92400e;
        all: initial;
        display: block;
        font-family: "Inter", "Noto Sans JP", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        -webkit-font-smoothing: antialiased;
      }

      @media (prefers-color-scheme: dark) {
        :host {
          --bg: rgba(10, 10, 10, 0.94);
          --surface: #171717;
          --fg: #fafafa;
          --muted: #a1a1aa;
          --border: rgba(255, 255, 255, 0.11);
          --divider: rgba(255, 255, 255, 0.08);
          --accent-hover: rgba(255, 255, 255, 0.09);
          --shadow: 0 20px 44px -8px rgba(0, 0, 0, 0.68), 0 4px 16px -2px rgba(0, 0, 0, 0.45);
          --status-bg: ${hasWarnings ? "rgba(245, 158, 11, 0.16)" : "rgba(16, 185, 129, 0.15)"};
          --status-fg: ${hasWarnings ? "#fbbf24" : "#34d399"};
          --bar-color: ${hasWarnings ? "#f59e0b" : "#10b981"};
          --warn-bg: rgba(245, 158, 11, 0.11);
          --warn-border: rgba(245, 158, 11, 0.26);
          --warn-fg: #fde68a;
        }
      }

      @keyframes anitime-toast-in {
        from {
          opacity: 0;
          transform: translateY(10px) scale(0.98);
        }
        to {
          opacity: 1;
          transform: translateY(0) scale(1);
        }
      }

      @keyframes anitime-toast-out {
        from {
          opacity: 1;
          transform: translateY(0) scale(1);
        }
        to {
          opacity: 0;
          transform: translateY(8px) scale(0.98);
        }
      }

      @keyframes anitime-toast-progress {
        from {
          transform: scaleX(1);
        }
        to {
          transform: scaleX(0);
        }
      }

      .card {
        box-sizing: border-box;
        background: var(--bg);
        color: var(--fg);
        border: 1px solid var(--border);
        border-radius: 16px;
        box-shadow: var(--shadow);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        overflow: hidden;
        animation: anitime-toast-in 220ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
      }

      .card.is-closing {
        animation: anitime-toast-out ${EXIT_ANIMATION_MS}ms ease forwards;
        pointer-events: none;
      }

      .header {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 12px 12px 10px 14px;
      }

      .status-badge {
        flex-shrink: 0;
        width: 28px;
        height: 28px;
        border-radius: 8px;
        background: var(--status-bg);
        color: var(--status-fg);
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }

      .title {
        flex: 1;
        min-width: 0;
        font-size: 13.5px;
        font-weight: 600;
        line-height: 1.35;
        letter-spacing: -0.01em;
        color: var(--fg);
      }

      .close-btn {
        flex-shrink: 0;
        width: 26px;
        height: 26px;
        border-radius: 8px;
        border: none;
        background: transparent;
        color: var(--muted);
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 0;
        transition: background-color 140ms ease, color 140ms ease;
      }

      .close-btn:hover {
        background: var(--accent-hover);
        color: var(--fg);
      }

      .close-btn:focus-visible {
        outline: 2px solid var(--status-fg);
        outline-offset: 1px;
      }

      .body {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 0 14px 13px 14px;
      }

      .details {
        border-radius: 12px;
        border: 1px solid var(--border);
        background: var(--surface);
        overflow-y: auto;
        max-height: 210px;
      }

      .row {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 12px;
        padding: 7px 11px;
        font-size: 12px;
        line-height: 1.45;
      }

      .row + .row {
        border-top: 1px solid var(--divider);
      }

      .row-label {
        flex-shrink: 0;
        color: var(--muted);
        font-weight: 500;
      }

      .row-value {
        min-width: 0;
        text-align: right;
        color: var(--fg);
        font-weight: 500;
        word-break: break-word;
      }

      .row-single {
        color: var(--fg);
        word-break: break-word;
      }

      .warn-box {
        border-radius: 12px;
        border: 1px solid var(--warn-border);
        background: var(--warn-bg);
        color: var(--warn-fg);
        padding: 8px 10px;
        display: flex;
        flex-direction: column;
        gap: 5px;
      }

      .warn-item {
        display: flex;
        align-items: flex-start;
        gap: 6px;
        font-size: 12px;
        line-height: 1.45;
      }

      .warn-icon {
        flex-shrink: 0;
        margin-top: 1px;
        color: var(--status-fg);
        display: inline-flex;
      }

      .progress-track {
        height: 2px;
        width: 100%;
        background: var(--divider);
        overflow: hidden;
      }

      .progress-fill {
        height: 100%;
        width: 100%;
        background: var(--bar-color);
        transform-origin: left center;
        animation: anitime-toast-progress ${AUTO_DISMISS_MS}ms linear forwards;
      }

      .card.is-paused .progress-fill {
        animation-play-state: paused;
      }
    `;
    root.appendChild(style);

    const card = document.createElement("div");
    card.className = "card";

    let dismissed = false;
    const dismiss = () => {
      if (dismissed) {
        return;
      }
      dismissed = true;
      if (activeBannerTimerId !== null) {
        window.clearTimeout(activeBannerTimerId);
        activeBannerTimerId = null;
      }
      card.classList.add("is-closing");
      window.setTimeout(() => {
        host.remove();
      }, EXIT_ANIMATION_MS);
    };

    const header = document.createElement("div");
    header.className = "header";

    const statusBadge = document.createElement("span");
    statusBadge.className = "status-badge";
    statusBadge.appendChild(createBannerIconSvg(hasWarnings ? "alert" : "check", 16));

    const titleEl = document.createElement("div");
    titleEl.className = "title";
    titleEl.textContent = title;

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "close-btn";
    closeBtn.setAttribute("aria-label", "閉じる");
    closeBtn.appendChild(createBannerIconSvg("close", 15));
    closeBtn.addEventListener("click", dismiss);

    header.appendChild(statusBadge);
    header.appendChild(titleEl);
    header.appendChild(closeBtn);
    card.appendChild(header);

    if (items.length > 0 || warnings.length > 0) {
      const body = document.createElement("div");
      body.className = "body";

      if (items.length > 0) {
        const details = document.createElement("div");
        details.className = "details";

        for (const line of items) {
          const row = document.createElement("div");
          row.className = "row";

          const sepIdx = line.indexOf(": ");
          if (sepIdx > 0 && sepIdx < line.length - 2) {
            const labelEl = document.createElement("span");
            labelEl.className = "row-label";
            labelEl.textContent = line.slice(0, sepIdx);

            const valueEl = document.createElement("span");
            valueEl.className = "row-value";
            valueEl.textContent = line.slice(sepIdx + 2);

            row.appendChild(labelEl);
            row.appendChild(valueEl);
          } else {
            const singleEl = document.createElement("span");
            singleEl.className = "row-single";
            singleEl.textContent = line;
            row.appendChild(singleEl);
          }

          details.appendChild(row);
        }

        body.appendChild(details);
      }

      if (warnings.length > 0) {
        const warnBox = document.createElement("div");
        warnBox.className = "warn-box";

        for (const warn of warnings) {
          const item = document.createElement("div");
          item.className = "warn-item";

          const iconWrap = document.createElement("span");
          iconWrap.className = "warn-icon";
          iconWrap.appendChild(createBannerIconSvg("alert", 13));

          const textEl = document.createElement("span");
          textEl.textContent = warn;

          item.appendChild(iconWrap);
          item.appendChild(textEl);
          warnBox.appendChild(item);
        }

        body.appendChild(warnBox);
      }

      card.appendChild(body);
    }

    const progressTrack = document.createElement("div");
    progressTrack.className = "progress-track";
    const progressFill = document.createElement("div");
    progressFill.className = "progress-fill";
    progressTrack.appendChild(progressFill);
    card.appendChild(progressTrack);

    // 5秒経過後に自動消去（ホバー中は一時停止し、マウス離脱後に残り時間で再開）
    let remainingMs = AUTO_DISMISS_MS;
    let timerStartedAt = Date.now();

    const startDismissTimer = () => {
      if (dismissed) {
        return;
      }
      timerStartedAt = Date.now();
      activeBannerTimerId = window.setTimeout(dismiss, remainingMs);
    };

    card.addEventListener("mouseenter", () => {
      if (dismissed || activeBannerTimerId === null) {
        return;
      }
      window.clearTimeout(activeBannerTimerId);
      activeBannerTimerId = null;
      remainingMs = Math.max(0, remainingMs - (Date.now() - timerStartedAt));
      card.classList.add("is-paused");
    });

    card.addEventListener("mouseleave", () => {
      if (dismissed || activeBannerTimerId !== null) {
        return;
      }
      card.classList.remove("is-paused");
      startDismissTimer();
    });

    root.appendChild(card);
    document.body.appendChild(host);
    startDismissTimer();
  }

  /**
   * 番組長上限（分）と通知バナー用サマリ文言を算出する
   * @param settings 拡張機能設定
   * @param payload AniTime ペイロード
   * @returns 算出した上限分数とサマリ文言
   */
  function resolveDurationMaxValue(
    settings: ExtensionSettings,
    payload: AutoReservePayload
  ): { value: number | null; summaryLabel: string | null } {
    if (
      settings.chkDurationMaxMode === "program_duration" &&
      typeof payload.durationMinutes === "number" &&
      payload.durationMinutes > 0
    ) {
      const multiplier =
        typeof settings.chkDurationMaxMultiplier === "number" &&
        Number.isFinite(settings.chkDurationMaxMultiplier) &&
        settings.chkDurationMaxMultiplier > 0
          ? settings.chkDurationMaxMultiplier
          : 1;
      const computedMax = Math.max(1, Math.ceil(payload.durationMinutes * multiplier));
      return {
        value: computedMax,
        summaryLabel: `${computedMax}分以下（放送${payload.durationMinutes}分 × ${multiplier}）`,
      };
    }
    return {
      value: settings.chkDurationMax,
      summaryLabel: null,
    };
  }

  /**
   * フォーム全体へ自動予約条件および拡張既定値を反映する
   * 自動予約無効（#disable）・時間絞り込み（#dateList）・ctok は一切操作しない
   * @param task 取得した自動予約タスク
   */
  function applyAutoReserveToForm(task: PendingTask): void {
    const { payload, settings } = task;
    const summaryItems: string[] = [];
    const warnings: string[] = [];

    // 1. 検索キーワード（全角括弧除去済み）
    const andKeyInput = document.querySelector<HTMLInputElement>("#andKey");
    setTextFieldValue(andKeyInput, payload.keyword);
    summaryItems.push(`キーワード: ${payload.keyword}`);

    // 2. NOTキーワード・検索フラグ
    if (settings.notKey) {
      setTextFieldValue(document.querySelector<HTMLInputElement>("#notKey"), settings.notKey);
    }
    setCheckboxValue(document.querySelector<HTMLInputElement>("#reg"), settings.regExpFlag);
    setCheckboxValue(document.querySelector<HTMLInputElement>("#aimai"), settings.aimaiFlag);
    setCheckboxValue(document.querySelector<HTMLInputElement>("#titleOnly"), settings.titleOnlyFlag);
    setCheckboxValue(document.querySelector<HTMLInputElement>("#caseFlag"), settings.caseFlag);

    // 3. ジャンル絞り込み（colorId === 8 の関連番組は設定に関わらずジャンル未指定）
    const contentListSelect = document.querySelector<HTMLSelectElement>("#contentList");
    const notContentCheckbox = document.querySelector<HTMLInputElement>("#notcontet");
    if (contentListSelect) {
      for (const opt of Array.from(contentListSelect.options)) {
        opt.selected = false;
      }
      setCheckboxValue(notContentCheckbox, false);

      if (payload.colorId === 8) {
        contentListSelect.dispatchEvent(new Event("change", { bubbles: true }));
        summaryItems.push("ジャンル: 未指定（関連番組 colorId=8）");
      } else if (settings.defaultAnimeGenre) {
        for (const opt of Array.from(contentListSelect.options)) {
          if (opt.value === "2047") {
            opt.selected = true;
          }
        }
        contentListSelect.dispatchEvent(new Event("change", { bubbles: true }));
        summaryItems.push("ジャンル: アニメ／特撮");
      } else {
        contentListSelect.dispatchEvent(new Event("change", { bubbles: true }));
        summaryItems.push("ジャンル: 未指定");
      }
    }

    // 4. サービス絞り込み（放送局：複数選択および未指定に対応）
    const targetChannels: ChannelTarget[] = Array.isArray(payload.channels) ? payload.channels : [];
    const serviceSelect =
      document.querySelector<HTMLSelectElement>("#serviceList") ||
      document.querySelector<HTMLSelectElement>("#service") ||
      document.querySelector<HTMLSelectElement>('select[name="serviceList"]');
    if (serviceSelect) {
      if (targetChannels.length === 0) {
        // チャンネル指定なしの場合は EMWUI 初期状態（全サービス選択）を維持する
        summaryItems.push("放送局: 指定なし");
      } else {
        const matchedOptions: HTMLOptionElement[] = [];
        const matchedSet = new Set<HTMLOptionElement>();
        const unmatchedNames: string[] = [];

        for (const target of targetChannels) {
          const { matched } = resolveServiceOptions(
            serviceSelect,
            target.channelName,
            target.areaName,
            settings.channelMappings,
            settings.serviceMatchMode,
            Boolean(settings.selectPremiumService)
          );
          if (matched.length > 0) {
            for (const opt of matched) {
              if (!matchedSet.has(opt)) {
                matchedSet.add(opt);
                matchedOptions.push(opt);
              }
            }
          } else {
            unmatchedNames.push(target.channelName);
          }
        }

        if (matchedOptions.length > 0) {
          for (const opt of Array.from(serviceSelect.options)) {
            opt.selected = matchedSet.has(opt);
          }
          serviceSelect.dispatchEvent(new Event("change", { bubbles: true }));
          matchedOptions[0].scrollIntoView({ block: "nearest" });
          const names = matchedOptions.map((opt) => (opt.textContent || "").trim());
          const preview =
            names.length <= 3
              ? names.join(", ")
              : `${names.slice(0, 2).join(", ")} 他${names.length - 2}件`;
          summaryItems.push(`放送局: ${preview}`);
        }

        for (const missingName of unmatchedNames) {
          warnings.push(
            `放送局「${missingName}」に一致するサービスが見つかりませんでした。手動で選択するか、拡張機能の設定でマッピングを登録してください。`
          );
        }
      }
    } else if (targetChannels.length > 0) {
      warnings.push("EMWUI のサービス絞り込み欄が見つかりませんでした。");
    }

    // 5. 時間絞り込み（拡張既定値のみ反映・AniTime の放送曜日/時刻は使わない）
    applyDateListRules(
      settings.dateListRules || [],
      Boolean(settings.notDateFlag),
      summaryItems,
      warnings
    );

    // 6. スクランブル放送・番組長・無効対象
    if (settings.freeCAFlag !== "") {
      setSelectValue(
        document.querySelector<HTMLSelectElement>('select[name="freeCAFlag"]'),
        settings.freeCAFlag
      );
    }
    if (settings.chkDurationMin !== null) {
      setTextFieldValue(
        document.querySelector<HTMLInputElement>("#DurationMin"),
        String(settings.chkDurationMin)
      );
    }

    const durationMaxResult = resolveDurationMaxValue(settings, payload);
    if (durationMaxResult.value !== null) {
      setTextFieldValue(
        document.querySelector<HTMLInputElement>("#DurationMax"),
        String(durationMaxResult.value)
      );
      if (durationMaxResult.summaryLabel) {
        summaryItems.push(`番組長上限: ${durationMaxResult.summaryLabel}`);
      }
    }

    setCheckboxValue(document.querySelector<HTMLInputElement>("#chkRecEnd"), settings.chkRecEnd);
    setCheckboxValue(
      document.querySelector<HTMLInputElement>("#chkRecNoService"),
      settings.chkRecNoService
    );
    if (settings.chkRecDay !== null) {
      setTextFieldValue(
        document.querySelector<HTMLInputElement>("#chkRecDay"),
        String(settings.chkRecDay)
      );
    }

    // 6. 録画設定タブ（#recset）の既定値
    const recsetSection = document.querySelector<HTMLElement>("#recset");
    if (recsetSection) {
      if (settings.presetID !== "") {
        const presetSelect = recsetSection.querySelector<HTMLSelectElement>('select[name="presetID"]');
        if (!setSelectValue(presetSelect, settings.presetID)) {
          warnings.push(`プリセットID「${settings.presetID}」が見つかりませんでした。`);
        }
      }

      if (settings.recMode !== "") {
        setSelectValue(
          recsetSection.querySelector<HTMLSelectElement>('select[name="recMode"]'),
          settings.recMode
        );
      }

      applyTriState(
        recsetSection.querySelector<HTMLInputElement>("#tuijyuuFlag"),
        settings.tuijyuuFlag,
        "switch"
      );

      if (settings.priority !== "") {
        setSelectValue(
          recsetSection.querySelector<HTMLSelectElement>('select[name="priority"]'),
          settings.priority
        );
      }

      applyTriState(
        recsetSection.querySelector<HTMLInputElement>("#pittariFlag"),
        settings.pittariFlag,
        "switch"
      );

      applyTriState(
        recsetSection.querySelector<HTMLInputElement>("#usedef"),
        settings.useDefMarginFlag,
        "checkbox"
      );
      if (settings.useDefMarginFlag === "off") {
        const marginWrap = recsetSection.querySelector<HTMLElement>(".recmargin");
        marginWrap?.classList.remove("is-disabled");
        if (settings.startMargin !== null) {
          setTextFieldValue(
            recsetSection.querySelector<HTMLInputElement>("#startMargin"),
            String(settings.startMargin)
          );
        }
        if (settings.endMargin !== null) {
          setTextFieldValue(
            recsetSection.querySelector<HTMLInputElement>("#endMargin"),
            String(settings.endMargin)
          );
        }
      }

      applyTriState(
        recsetSection.querySelector<HTMLInputElement>("#smode"),
        settings.serviceMode,
        "checkbox"
      );
      if (settings.serviceMode === "off") {
        setCheckboxValue(
          recsetSection.querySelector<HTMLInputElement>("#mode1"),
          settings.serviceMode_1
        );
        setCheckboxValue(
          recsetSection.querySelector<HTMLInputElement>("#mode2"),
          settings.serviceMode_2
        );
      }

      applyRecFolderPresets(
        recsetSection,
        "#preset",
        "出力フォルダ",
        settings.recFolderPresets,
        payload,
        summaryItems,
        warnings
      );

      applyTriState(
        recsetSection.querySelector<HTMLInputElement>("#partial"),
        settings.partialRecFlag,
        "checkbox"
      );

      if (settings.partialRecFlag === "on") {
        applyRecFolderPresets(
          recsetSection,
          "#partialpreset",
          "部分受信出力",
          settings.partialRecFolderPresets,
          payload,
          summaryItems,
          warnings
        );
      }

      applyTriState(
        recsetSection.querySelector<HTMLInputElement>("#continue"),
        settings.continueRecFlag,
        "checkbox"
      );

      if (settings.tunerID !== "") {
        const tunerSelect = recsetSection.querySelector<HTMLSelectElement>('select[name="tunerID"]');
        if (!setSelectValue(tunerSelect, settings.tunerID)) {
          warnings.push(`チューナーID「${settings.tunerID}」が選択肢に見つかりませんでした。`);
        }
      }

      if (settings.suspendMode !== "") {
        setSelectValue(
          recsetSection.querySelector<HTMLSelectElement>('select[name="suspendMode"]'),
          settings.suspendMode
        );
      }

      if (
        settings.rebootFlag !== "default" &&
        (settings.suspendMode === "1" || settings.suspendMode === "2" || settings.suspendMode === "3")
      ) {
        applyTriState(
          recsetSection.querySelector<HTMLInputElement>("#reboot"),
          settings.rebootFlag,
          "checkbox"
        );
      }

      if (settings.batFilePath !== "") {
        const batSelect = recsetSection.querySelector<HTMLSelectElement>('select[name="batFilePath"]');
        if (!setSelectValue(batSelect, settings.batFilePath)) {
          warnings.push(`録画後実行bat「${settings.batFilePath}」が選択肢に見つかりませんでした。`);
        }
      }

      if (settings.batFileTag !== "") {
        setTextFieldValue(
          recsetSection.querySelector<HTMLInputElement>("#batFileTag"),
          settings.batFileTag
        );
      }
    }

    const shouldShowBanner = settings.showAutofillBanner !== false;

    if (settings.autoSubmit) {
      if (warnings.length > 0) {
        warnings.push("警告があるため自動「追加」はスキップしました。内容を確認してください。");
        showResultBanner("AniTime から自動入力しました", summaryItems, warnings);
        return;
      }

      const submitBtn =
        document.querySelector<HTMLButtonElement>('button.submit[data-form="#autoaddepg"]') ||
        document.querySelector<HTMLButtonElement>("#actions button.submit");

      if (!submitBtn) {
        warnings.push("「追加」ボタンが見つからなかったため自動登録できませんでした。");
        showResultBanner("AniTime から自動入力しました", summaryItems, warnings);
        return;
      }

      if (shouldShowBanner) {
        showResultBanner("AniTime から自動入力しました", summaryItems, warnings);
      }

      window.requestAnimationFrame(() => {
        submitBtn.click();
      });
      return;
    }

    if (shouldShowBanner || warnings.length > 0) {
      showResultBanner("AniTime から自動入力しました", summaryItems, warnings);
    }
  }

  const DAY_OF_WEEK_INDEX: Record<DayOfWeekJa, number> = {
    "日": 0,
    "月": 1,
    "火": 2,
    "水": 3,
    "木": 4,
    "金": 5,
    "土": 6,
  };

  /**
   * 指定ミリ秒だけ待機する
   * @param ms 待機ミリ秒
   */
  function delay(ms: number): Promise<void> {
    return new Promise((resolve) => {
      window.setTimeout(resolve, ms);
    });
  }

  /**
   * 次のアニメーションフレームまで待機する
   */
  function nextFrame(): Promise<void> {
    return new Promise((resolve) => {
      window.requestAnimationFrame(() => resolve());
    });
  }

  /**
   * EMWUI 3 の input 要素（テキスト・数値・range・time）へ値を設定し、Alpine.js へ同期する
   * @param input 対象 input 要素
   * @param value 設定する値
   */
  function setEmwui3InputValue(input: HTMLInputElement | null, value: string): void {
    if (!input) {
      return;
    }
    if (input.disabled) {
      input.disabled = false;
    }
    input.value = value;
    dispatchFormEvents(input);
  }

  /**
   * EMWUI 3 のチェックボックス／スイッチへ値を設定し、変化時のみイベントを発火して Alpine.js へ同期する
   * @param input 対象 checkbox 要素
   * @param checked 設定する真偽値
   */
  function setEmwui3CheckboxValue(input: HTMLInputElement | null, checked: boolean): void {
    if (!input) {
      return;
    }
    if (input.disabled) {
      input.disabled = false;
    }
    if (input.checked !== checked) {
      input.checked = checked;
      dispatchFormEvents(input);
    }
  }

  /**
   * EMWUI 3 向けに 3 値トグル設定を適用する
   * @param input 対象 checkbox 要素
   * @param setting 3 値設定
   */
  function applyEmwui3TriState(input: HTMLInputElement | null, setting: TriStateSetting): void {
    if (setting === "default") {
      return;
    }
    setEmwui3CheckboxValue(input, setting === "on");
  }

  /**
   * 要素が画面上で表示状態（display: none / hidden ではない）かを判定する
   * @param el 対象要素
   * @returns 表示中なら true
   */
  function isElementDisplayed(el: HTMLElement | null): boolean {
    if (!el || el.hidden || el.style.display === "none") {
      return false;
    }
    if (typeof window.getComputedStyle === "function") {
      const computed = window.getComputedStyle(el);
      if (computed && computed.display === "none") {
        return false;
      }
    }
    return true;
  }

  /**
   * EMWUI 3 のヘッダーにある新規追加（openNewEntry）ボタンを取得する
   * @returns 追加ボタン要素（見つからない場合は null）
   */
  function findEmwui3AddButton(): HTMLButtonElement | null {
    const headerButtons = Array.from(
      document.querySelectorAll<HTMLButtonElement>("body > header button, header.fixed button")
    );
    return (
      headerButtons.find((btn) => btn.getAttribute("@click") === "openNewEntry()") ||
      headerButtons.find((btn) => btn.querySelector("i")?.textContent?.trim() === "add") ||
      null
    );
  }

  /**
   * EMWUI 3 の初回初期化（init の loadAll / restoreSidePanel）および
   * SSE 接続直後の初回データ同期（eventSource.onopen 完了時の restoreSidePanel）が終わるまで待機する
   * 既存タブ再利用時（reusedTab=true）は初回ローディングが入らないため、#autoaddepg 描画済みかつ
   * アクティブなローディングバーが表示されていなければ即座に続行する
   * @param timeoutMs 最大待機ミリ秒
   * @param reusedTab 既存タブの再利用かどうか
   */
  async function waitForEmwui3InitialLoad(timeoutMs = 20000, reusedTab = false): Promise<void> {
    const start = Date.now();
    let idleStableSince: number | null = null;
    let errorOnlySince: number | null = null;

    while (Date.now() - start < timeoutMs) {
      const addBtn = findEmwui3AddButton();
      const hasTotalCountChip = Boolean(
        document.querySelector("body > header span.chip, header.fixed span.chip")
      );
      const hasMainLoading = Boolean(document.querySelector("main .loading-indicator"));

      // まず #autoaddepg の描画（追加ボタン・件数チップ）が完了するのを待つ
      if (!addBtn || !hasTotalCountChip || hasMainLoading) {
        idleStableSince = null;
        errorOnlySince = null;
        await delay(reusedTab ? 50 : 100);
        continue;
      }

      const progress = document.querySelector<HTMLProgressElement>(
        "body > header progress, header.fixed progress"
      );

      // ヘッダーのプログレスバーが非表示（isOnline && !loading）または存在しない場合は準備完了
      if (!progress || !isElementDisplayed(progress)) {
        if (reusedTab) {
          return;
        }
        errorOnlySince = null;
        if (idleStableSince === null) {
          idleStableSince = Date.now();
        }
        if (Date.now() - idleStableSince >= 150) {
          return;
        }
        await delay(50);
        continue;
      }

      const isOfflineError = progress.classList.contains("error");
      const isDataSaverIdle =
        !isOfflineError &&
        progress.hasAttribute("value") &&
        Number(progress.getAttribute("value")) >= 100;

      // 省データモード（dataSaver && !loading）は SSE を使わず value="100" で静止するため完了とみなす
      if (isDataSaverIdle) {
        if (reusedTab) {
          return;
        }
        errorOnlySince = null;
        if (idleStableSince === null) {
          idleStableSince = Date.now();
        }
        if (Date.now() - idleStableSince >= 350) {
          return;
        }
        await delay(50);
        continue;
      }

      // 既存タブ再利用時にオフラインエラー表示のままになっている場合は初回同期を待たずに続行する
      if (isOfflineError) {
        if (reusedTab) {
          return;
        }
        idleStableSince = null;
        if (errorOnlySince === null) {
          errorOnlySince = Date.now();
        }
        if (Date.now() - errorOnlySince >= 4000) {
          return;
        }
        await delay(100);
        continue;
      }

      // アクティブなデータ同期中（isOnline && loading：初回ロードまたは復帰時の再接続同期）のみ完了まで待機する
      idleStableSince = null;
      errorOnlySince = null;
      await delay(100);
    }
  }

  /**
   * EMWUI 3 の開いているサイドパネルを閉じる（既存タブ再利用時の前回入力残り防止）
   * @param sidePanel 対象の #sidePanel dialog 要素
   */
  async function closeEmwui3SidePanelIfOpen(sidePanel: HTMLDialogElement | null): Promise<void> {
    if (!sidePanel || !sidePanel.open) {
      return;
    }

    const closeBtn = Array.from(sidePanel.querySelectorAll<HTMLButtonElement>("button")).find(
      (btn) =>
        (btn.getAttribute("@click") || "").includes("sidePanel.close") ||
        btn.querySelector("i")?.textContent?.trim() === "close"
    );
    if (closeBtn) {
      closeBtn.click();
    } else {
      sidePanel.close();
      sidePanel.previousElementSibling?.classList.remove("active");
    }

    const closeStart = Date.now();
    while (sidePanel.open && Date.now() - closeStart < 500) {
      await delay(30);
    }
    await nextFrame();
  }

  /**
   * EMWUI 3 の #autoaddepg 画面で新規追加ボタンを押し、サイドパネルが開いて初期化されるまで待機する
   * @param timeoutMs サイドパネル展開の最大待機ミリ秒
   * @param reusedTab 既存タブ再利用かどうか
   * @returns 開いたサイドパネルと各タブコンテナ、タイムアウト時は null
   */
  async function openEmwui3AutoAddSidePanel(
    timeoutMs = 8000,
    reusedTab = false
  ): Promise<{
    sidePanel: HTMLDialogElement;
    searchInfo: HTMLElement;
    recSetting: HTMLElement;
  } | null> {
    if (window.location.hash !== "#autoaddepg") {
      window.location.hash = "#autoaddepg";
    }

    // 初回ロード（または既存タブのページ遷移・再接続同期）完了を待機する
    await waitForEmwui3InitialLoad(reusedTab ? 10000 : 20000, reusedTab);

    // 既存タブ再利用時に前回のサイドパネルが開いたままの場合は、一度閉じてクリーンな新規フォームを開く
    if (reusedTab) {
      const currentPanel = document.querySelector<HTMLDialogElement>("#sidePanel");
      await closeEmwui3SidePanelIfOpen(currentPanel);
    }

    const start = Date.now();
    let lastClickAt = 0;

    while (Date.now() - start < timeoutMs) {
      const sidePanel = document.querySelector<HTMLDialogElement>("#sidePanel");
      const searchInfo = sidePanel?.querySelector<HTMLElement>("#searchInfo") ?? null;
      const recSetting = sidePanel?.querySelector<HTMLElement>("#recSetting") ?? null;
      const andKey = searchInfo?.querySelector<HTMLInputElement>('input[name="andKey"]') ?? null;
      const recMode = recSetting?.querySelector<HTMLSelectElement>('select[name="recMode"]') ?? null;
      const serviceSelect =
        searchInfo?.querySelector<HTMLSelectElement>('select[name="serviceList"]') ?? null;

      if (
        sidePanel &&
        sidePanel.open &&
        searchInfo &&
        recSetting &&
        andKey &&
        recMode &&
        serviceSelect &&
        serviceSelect.options.length > 0
      ) {
        // Alpine の x-init / $nextTick（initSelectedGenres / initSelectedServices）完了を待つ
        await nextFrame();
        await delay(80);
        return { sidePanel, searchInfo, recSetting };
      }

      if (sidePanel && !sidePanel.open && Date.now() - lastClickAt >= 400) {
        const addBtn = findEmwui3AddButton();
        if (addBtn) {
          addBtn.click();
          lastClickAt = Date.now();
        }
      }

      await delay(100);
    }

    return null;
  }

  /**
   * EMWUI 3 の時間絞り込み（s.dateList）へ拡張既定値ルールを反映する
   * @param searchInfo #searchInfo コンテナ
   * @param rules 時間絞り込みルール配列
   * @param notDateFlag NOT 扱いフラグ
   * @param summaryItems 通知バナー要約
   * @param warnings 通知バナー警告
   */
  async function applyEmwui3DateListRules(
    searchInfo: HTMLElement,
    rules: DateListRule[],
    notDateFlag: boolean,
    summaryItems: string[],
    warnings: string[]
  ): Promise<void> {
    const notDateCheckbox = searchInfo.querySelector<HTMLInputElement>('input[name="notDateFlag"]');
    setEmwui3CheckboxValue(notDateCheckbox, notDateFlag);

    if (!Array.isArray(rules) || rules.length === 0) {
      return;
    }

    const dateListHidden = searchInfo.querySelector<HTMLInputElement>('input[name="dateList"]');
    const dateFieldset = dateListHidden?.closest("fieldset") ?? null;
    if (!dateFieldset) {
      warnings.push("EMWUI 3 の時間絞り込み欄が見つかりませんでした。");
      return;
    }

    const addButton = Array.from(dateFieldset.querySelectorAll<HTMLButtonElement>("button")).find(
      (btn) => (btn.textContent || "").includes("追加")
    );
    if (!addButton) {
      warnings.push("EMWUI 3 の時間絞り込み「追加」ボタンが見つかりませんでした。");
      return;
    }

    // 個別曜日指定ルールは EMWUI 3 の範囲形式（各曜日1件）へ展開する
    const expandedRanges: Array<{
      startDayIdx: number;
      endDayIdx: number;
      startTime: string;
      endTime: string;
    }> = [];

    for (const rule of rules) {
      if (rule.mode === "range") {
        expandedRanges.push({
          startDayIdx: DAY_OF_WEEK_INDEX[rule.startDayOfWeek] ?? 0,
          endDayIdx: DAY_OF_WEEK_INDEX[rule.endDayOfWeek] ?? 6,
          startTime: rule.startTime,
          endTime: rule.endTime,
        });
      } else {
        for (const day of rule.days) {
          const dayIdx = DAY_OF_WEEK_INDEX[day] ?? 0;
          expandedRanges.push({
            startDayIdx: dayIdx,
            endDayIdx: dayIdx,
            startTime: rule.startTime,
            endTime: rule.endTime,
          });
        }
      }
    }

    let addedCount = 0;
    for (const range of expandedRanges) {
      addButton.click();
      await nextFrame();

      const listEl = dateFieldset.querySelector("ul.list");
      const rowItems = listEl ? Array.from(listEl.children) : [];
      const row = rowItems[rowItems.length - 1];
      if (!row) {
        continue;
      }

      const menus = Array.from(row.querySelectorAll("menu"));
      if (menus.length >= 2) {
        const startDayItems = menus[0].querySelectorAll<HTMLElement>("li");
        const endDayItems = menus[1].querySelectorAll<HTMLElement>("li");
        startDayItems[range.startDayIdx]?.click();
        endDayItems[range.endDayIdx]?.click();
      }

      const timeInputs = Array.from(row.querySelectorAll<HTMLInputElement>('input[type="time"]'));
      if (timeInputs.length >= 2) {
        setEmwui3InputValue(timeInputs[0], range.startTime);
        setEmwui3InputValue(timeInputs[1], range.endTime);
      }

      addedCount += 1;
    }

    if (addedCount > 0) {
      summaryItems.push(`時間絞り込み（既定値）: ${addedCount}件${notDateFlag ? " (NOT)" : ""}`);
    }
  }

  /**
   * EMWUI 3 のファイル出力／部分受信ファイル出力へ既定値プリセットを反映する
   * @param recSetting #recSetting コンテナ
   * @param partial 部分受信サービス用かどうか
   * @param presets 適用する出力プリセット配列
   * @param payload AniTime ペイロード
   * @param summaryItems 通知バナー要約
   * @param warnings 通知バナー警告
   */
  async function applyEmwui3RecFolderPresets(
    recSetting: HTMLElement,
    partial: boolean,
    presets: RecFolderPresetSetting[],
    payload: AutoReservePayload,
    summaryItems: string[],
    warnings: string[]
  ): Promise<void> {
    if (!Array.isArray(presets) || presets.length === 0) {
      return;
    }

    const prefix = partial ? "partial" : "";
    const summaryLabel = partial ? "部分受信出力" : "出力フォルダ";
    const partialFieldset =
      recSetting.querySelector<HTMLInputElement>("#partialRecFlag")?.closest("fieldset") ?? null;

    const addButton = Array.from(recSetting.querySelectorAll<HTMLButtonElement>("button")).find(
      (btn) => {
        const clickAttr = btn.getAttribute("@click") || "";
        if (partial && clickAttr.includes("addRecFolder(true")) {
          return true;
        }
        if (!partial && clickAttr.includes("addRecFolder(false")) {
          return true;
        }
        if (!btn.classList.contains("secondary")) {
          return false;
        }
        const insidePartial = Boolean(partialFieldset && partialFieldset.contains(btn));
        return partial ? insidePartial : !insidePartial;
      }
    );

    const getFolderInputs = () =>
      Array.from(
        recSetting.querySelectorAll<HTMLInputElement>(`input[name="${prefix}recFolder"]`)
      );

    while (getFolderInputs().length < presets.length) {
      if (!addButton) {
        warnings.push(`${summaryLabel}の「追加」ボタンが見つかりませんでした。`);
        break;
      }
      const beforeCount = getFolderInputs().length;
      addButton.click();
      await nextFrame();
      if (getFolderInputs().length <= beforeCount) {
        break;
      }
    }

    const folderInputs = getFolderInputs();
    const writeSelects = Array.from(
      recSetting.querySelectorAll<HTMLSelectElement>(`select[name="${prefix}writePlugIn"]`)
    );
    const recNameSelects = Array.from(
      recSetting.querySelectorAll<HTMLSelectElement>(`select[name="${prefix}recNamePlugIn"]`)
    );
    const recNameInputs = Array.from(
      recSetting.querySelectorAll<HTMLInputElement>(`input[name="${prefix}recName"]`)
    );

    const expandedFolders: string[] = [];
    for (let i = 0; i < presets.length; i++) {
      const preset = presets[i];
      if (!folderInputs[i]) {
        warnings.push(`${summaryLabel} #${i + 1} の入力欄を生成できませんでした。`);
        continue;
      }

      const expandedFolder = expandFolderTemplate(preset.recFolder, payload);
      setEmwui3InputValue(folderInputs[i], expandedFolder);

      if (preset.writePlugIn && writeSelects[i]) {
        if (!setSelectValue(writeSelects[i], preset.writePlugIn)) {
          warnings.push(
            `${summaryLabel} #${i + 1} の出力PlugIn「${preset.writePlugIn}」が選択肢に見つかりませんでした。`
          );
        }
      }

      if (preset.recNamePlugIn && recNameSelects[i]) {
        if (!setSelectValue(recNameSelects[i], preset.recNamePlugIn)) {
          warnings.push(
            `${summaryLabel} #${i + 1} のファイル名PlugIn「${preset.recNamePlugIn}」が選択肢に見つかりませんでした。`
          );
        }
      }

      if (preset.recNameOption && recNameInputs[i]) {
        setEmwui3InputValue(recNameInputs[i], preset.recNameOption);
      }

      expandedFolders.push(expandedFolder || "(デフォルト)");
    }

    if (expandedFolders.length > 0) {
      summaryItems.push(
        `${summaryLabel}: ${expandedFolders[0]}${expandedFolders.length > 1 ? ` 他${expandedFolders.length - 1}件` : ""}`
      );
    }
  }

  /**
   * EMWUI 3 のサイドパネル（#searchInfo / #recSetting）へ自動予約条件および拡張既定値を反映する
   * 自動予約無効（#disableFlag）は一切操作しない
   * @param task 取得した自動予約タスク
   * @param sidePanel 開いている #sidePanel dialog 要素
   * @param searchInfo #searchInfo コンテナ
   * @param recSetting #recSetting コンテナ
   */
  async function applyAutoReserveToEmwui3(
    task: PendingTask,
    sidePanel: HTMLDialogElement,
    searchInfo: HTMLElement,
    recSetting: HTMLElement
  ): Promise<void> {
    const { payload, settings } = task;
    const summaryItems: string[] = [];
    const warnings: string[] = [];

    // 0. 録画プリセットが指定されている場合は最初に適用（後続の個別設定を上書きされないようにする）
    if (settings.presetID !== "") {
      const presetSelect = Array.from(
        recSetting.querySelectorAll<HTMLSelectElement>("select")
      ).find(
        (sel) =>
          (sel.getAttribute("@change") || "").includes("applyPreset") ||
          !sel.getAttribute("name")
      );
      if (presetSelect) {
        if (setSelectValue(presetSelect, settings.presetID)) {
          await nextFrame();
          await delay(40);
        } else {
          warnings.push(`プリセットID「${settings.presetID}」が選択肢に見つかりませんでした。`);
        }
      }
    }

    // 1. 検索キーワード（全角括弧除去済み）
    setEmwui3InputValue(
      searchInfo.querySelector<HTMLInputElement>('input[name="andKey"]'),
      payload.keyword
    );
    summaryItems.push(`キーワード: ${payload.keyword}`);

    // 2. NOTキーワード・検索フラグ
    if (settings.notKey) {
      setEmwui3InputValue(
        searchInfo.querySelector<HTMLInputElement>('input[name="notKey"]'),
        settings.notKey
      );
    }
    setEmwui3CheckboxValue(
      searchInfo.querySelector<HTMLInputElement>('input[name="regExpFlag"]'),
      settings.regExpFlag
    );
    setEmwui3CheckboxValue(
      searchInfo.querySelector<HTMLInputElement>('input[name="aimaiFlag"]'),
      settings.aimaiFlag
    );
    setEmwui3CheckboxValue(
      searchInfo.querySelector<HTMLInputElement>('input[name="titleOnlyFlag"]'),
      settings.titleOnlyFlag
    );
    setEmwui3CheckboxValue(
      searchInfo.querySelector<HTMLInputElement>('input[name="caseFlag"]'),
      settings.caseFlag
    );

    // 3. ジャンル絞り込み（colorId === 8 の関連番組は設定に関わらずジャンル未指定）
    const contentListSelect = searchInfo.querySelector<HTMLSelectElement>(
      'select[name="contentList"]'
    );
    const notContentCheckbox = searchInfo.querySelector<HTMLInputElement>(
      'input[name="notContetFlag"]'
    );
    if (contentListSelect) {
      for (const opt of Array.from(contentListSelect.options)) {
        opt.selected = false;
      }
      setEmwui3CheckboxValue(notContentCheckbox, false);

      if (payload.colorId === 8) {
        contentListSelect.dispatchEvent(new Event("change", { bubbles: true }));
        summaryItems.push("ジャンル: 未指定（関連番組 colorId=8）");
      } else if (settings.defaultAnimeGenre) {
        for (const opt of Array.from(contentListSelect.options)) {
          if (opt.value === "2047") {
            opt.selected = true;
          }
        }
        contentListSelect.dispatchEvent(new Event("change", { bubbles: true }));
        summaryItems.push("ジャンル: アニメ／特撮");
      } else {
        contentListSelect.dispatchEvent(new Event("change", { bubbles: true }));
        summaryItems.push("ジャンル: 未指定");
      }
    }

    // 4. サービス絞り込み（放送局：複数選択および未指定に対応）
    const targetChannels: ChannelTarget[] = Array.isArray(payload.channels) ? payload.channels : [];
    const serviceSelect = searchInfo.querySelector<HTMLSelectElement>('select[name="serviceList"]');
    if (serviceSelect) {
      if (targetChannels.length === 0) {
        summaryItems.push("放送局: 指定なし");
      } else {
        const matchedOptions: HTMLOptionElement[] = [];
        const matchedSet = new Set<HTMLOptionElement>();
        const unmatchedNames: string[] = [];

        for (const target of targetChannels) {
          const { matched } = resolveServiceOptions(
            serviceSelect,
            target.channelName,
            target.areaName,
            settings.channelMappings,
            settings.serviceMatchMode,
            Boolean(settings.selectPremiumService)
          );
          if (matched.length > 0) {
            for (const opt of matched) {
              if (!matchedSet.has(opt)) {
                matchedSet.add(opt);
                matchedOptions.push(opt);
              }
            }
          } else {
            unmatchedNames.push(target.channelName);
          }
        }

        if (matchedOptions.length > 0) {
          for (const opt of Array.from(serviceSelect.options)) {
            opt.selected = matchedSet.has(opt);
          }
          serviceSelect.dispatchEvent(new Event("change", { bubbles: true }));
          matchedOptions[0].scrollIntoView({ block: "nearest" });
          const names = matchedOptions.map((opt) => (opt.textContent || "").trim());
          const preview =
            names.length <= 3
              ? names.join(", ")
              : `${names.slice(0, 2).join(", ")} 他${names.length - 2}件`;
          summaryItems.push(`放送局: ${preview}`);
        }

        for (const missingName of unmatchedNames) {
          warnings.push(
            `放送局「${missingName}」に一致するサービスが見つかりませんでした。手動で選択するか、拡張機能の設定でマッピングを登録してください。`
          );
        }
      }
    } else if (targetChannels.length > 0) {
      warnings.push("EMWUI 3 のサービス絞り込み欄が見つかりませんでした。");
    }

    // 5. 時間絞り込み（拡張既定値のみ反映）
    await applyEmwui3DateListRules(
      searchInfo,
      settings.dateListRules || [],
      Boolean(settings.notDateFlag),
      summaryItems,
      warnings
    );

    // 6. スクランブル放送・番組長・無効対象
    if (settings.freeCAFlag !== "") {
      setSelectValue(
        searchInfo.querySelector<HTMLSelectElement>('select[name="freeCAFlag"]'),
        settings.freeCAFlag
      );
    }

    if (settings.chkDurationMin !== null) {
      setEmwui3InputValue(
        searchInfo.querySelector<HTMLInputElement>('input[name="chkDurationMin"]'),
        String(settings.chkDurationMin)
      );
    }

    const durationMaxResult = resolveDurationMaxValue(settings, payload);
    if (durationMaxResult.value !== null) {
      setEmwui3InputValue(
        searchInfo.querySelector<HTMLInputElement>('input[name="chkDurationMax"]'),
        String(durationMaxResult.value)
      );
      if (durationMaxResult.summaryLabel) {
        summaryItems.push(`番組長上限: ${durationMaxResult.summaryLabel}`);
      }
    }

    setEmwui3CheckboxValue(
      searchInfo.querySelector<HTMLInputElement>("#chkRecEnd"),
      settings.chkRecEnd
    );
    if (settings.chkRecEnd) {
      await nextFrame();
      setEmwui3CheckboxValue(
        searchInfo.querySelector<HTMLInputElement>("#chkRecNoService"),
        settings.chkRecNoService
      );
      if (settings.chkRecDay !== null) {
        setEmwui3InputValue(
          searchInfo.querySelector<HTMLInputElement>('input[name="chkRecDay"]'),
          String(settings.chkRecDay)
        );
      }
    }

    // 7. 録画設定タブ（#recSetting）
    if (settings.recMode !== "") {
      if (settings.recMode === "5") {
        // EMWUI 3 では「無効」が recEnabled スイッチへ分離されている
        setEmwui3CheckboxValue(
          recSetting.querySelector<HTMLInputElement>("#recEnabled"),
          false
        );
      } else {
        setSelectValue(
          recSetting.querySelector<HTMLSelectElement>('select[name="recMode"]'),
          settings.recMode
        );
      }
    }

    applyEmwui3TriState(
      recSetting.querySelector<HTMLInputElement>("#tuijyuuFlag"),
      settings.tuijyuuFlag
    );

    if (settings.priority !== "") {
      setEmwui3InputValue(
        recSetting.querySelector<HTMLInputElement>('input[name="priority"]'),
        settings.priority
      );
    }

    applyEmwui3TriState(
      recSetting.querySelector<HTMLInputElement>("#pittariFlag"),
      settings.pittariFlag
    );

    // 録画マージン
    applyEmwui3TriState(
      recSetting.querySelector<HTMLInputElement>("#useDefMarginFlag"),
      settings.useDefMarginFlag
    );
    if (settings.useDefMarginFlag === "off") {
      await nextFrame();
      if (settings.startMargin !== null) {
        setEmwui3InputValue(
          recSetting.querySelector<HTMLInputElement>('input[name="startMargin"]'),
          String(settings.startMargin)
        );
      }
      if (settings.endMargin !== null) {
        setEmwui3InputValue(
          recSetting.querySelector<HTMLInputElement>('input[name="endMargin"]'),
          String(settings.endMargin)
        );
      }
    }

    // 指定サービス対象データ
    const serviceModeInput = recSetting.querySelector<HTMLInputElement>("#serviceMode");
    applyEmwui3TriState(serviceModeInput, settings.serviceMode);
    if (settings.serviceMode === "off" && serviceModeInput) {
      await nextFrame();
      const serviceModeFieldset = serviceModeInput.closest("fieldset");
      if (serviceModeFieldset) {
        const subCheckboxes = Array.from(
          serviceModeFieldset.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')
        ).filter((cb) => cb !== serviceModeInput);
        if (subCheckboxes[0]) {
          setEmwui3CheckboxValue(subCheckboxes[0], settings.serviceMode_1);
        }
        if (subCheckboxes[1]) {
          setEmwui3CheckboxValue(subCheckboxes[1], settings.serviceMode_2);
        }
      }
    }

    // ファイル出力
    await applyEmwui3RecFolderPresets(
      recSetting,
      false,
      settings.recFolderPresets,
      payload,
      summaryItems,
      warnings
    );

    // 部分受信サービス
    applyEmwui3TriState(
      recSetting.querySelector<HTMLInputElement>("#partialRecFlag"),
      settings.partialRecFlag
    );
    if (settings.partialRecFlag === "on") {
      await nextFrame();
      await applyEmwui3RecFolderPresets(
        recSetting,
        true,
        settings.partialRecFolderPresets,
        payload,
        summaryItems,
        warnings
      );
    }

    applyEmwui3TriState(
      recSetting.querySelector<HTMLInputElement>("#continueRecFlag"),
      settings.continueRecFlag
    );

    if (settings.tunerID !== "") {
      const tunerSelect = recSetting.querySelector<HTMLSelectElement>('select[name="tunerID"]');
      if (!setSelectValue(tunerSelect, settings.tunerID)) {
        warnings.push(`チューナーID「${settings.tunerID}」が選択肢に見つかりませんでした。`);
      }
    }

    if (settings.suspendMode !== "") {
      setSelectValue(
        recSetting.querySelector<HTMLSelectElement>('select[name="suspendMode"]'),
        settings.suspendMode
      );
    }

    if (
      settings.rebootFlag !== "default" &&
      (settings.suspendMode === "1" || settings.suspendMode === "2" || settings.suspendMode === "3")
    ) {
      applyEmwui3TriState(
        recSetting.querySelector<HTMLInputElement>("#rebootFlag"),
        settings.rebootFlag
      );
    }

    if (settings.batFilePath !== "") {
      const batSelect = recSetting.querySelector<HTMLSelectElement>('select[name="batFilePath"]');
      if (!setSelectValue(batSelect, settings.batFilePath)) {
        warnings.push(`録画後実行bat「${settings.batFilePath}」が選択肢に見つかりませんでした。`);
      }
    }

    if (settings.batFileTag !== "") {
      setEmwui3InputValue(
        recSetting.querySelector<HTMLInputElement>('input[name="batFileTag"]'),
        settings.batFileTag
      );
    }

    const shouldShowBanner = settings.showAutofillBanner !== false;

    if (settings.autoSubmit) {
      if (warnings.length > 0) {
        warnings.push("警告があるため自動「追加」はスキップしました。内容を確認してください。");
        showResultBanner("AniTime から自動入力しました", summaryItems, warnings);
        return;
      }

      const footerButtons = Array.from(
        sidePanel.querySelectorAll<HTMLButtonElement>("footer button.primary")
      );
      const submitBtn =
        footerButtons.find((btn) => (btn.getAttribute("@click") || "").includes("saveEntry")) ||
        footerButtons.find((btn) => (btn.textContent || "").includes("追加"));

      if (!submitBtn) {
        warnings.push("「追加」ボタンが見つからなかったため自動登録できませんでした。");
        showResultBanner("AniTime から自動入力しました", summaryItems, warnings);
        return;
      }

      if (shouldShowBanner) {
        showResultBanner("AniTime から自動入力しました", summaryItems, warnings);
      }

      await nextFrame();
      submitBtn.click();
      return;
    }

    if (shouldShowBanner || warnings.length > 0) {
      showResultBanner("AniTime から自動入力しました", summaryItems, warnings);
    }
  }

  /**
   * ページが従来版 EMWUI か EMWUI 3 かを自動判別して待機する
   * @param timeoutMs 最大待機ミリ秒
   * @returns 検出された種別（"legacy" | "emwui3" | null）
   */
  async function detectEmwuiVariant(timeoutMs = 5000): Promise<"legacy" | "emwui3" | null> {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      if (document.querySelector("#autoaddepg") && document.querySelector("#andKey")) {
        return "legacy";
      }
      if (
        document.querySelector("#sidePanel") &&
        document.querySelector('body[x-data^="edcbApp"]')
      ) {
        return "emwui3";
      }
      await delay(50);
    }
    return null;
  }

  /**
   * 注入時のエントリポイント：保留タスクを取得し、従来版 EMWUI / EMWUI 3 を自動判別して入力する
   */
  async function main(): Promise<void> {
    const response = (await chrome.runtime.sendMessage({
      type: "GET_PENDING_AUTO_RESERVE",
    })) as { ok?: boolean; task?: PendingTask | null } | undefined;

    if (!response?.ok || !response.task) {
      return;
    }

    const variant = await detectEmwuiVariant(5000);
    if (variant === "legacy") {
      // MDL の初期アップグレード完了を待ってから反映する
      window.requestAnimationFrame(() => {
        applyAutoReserveToForm(response.task as PendingTask);
      });
      return;
    }

    if (variant === "emwui3") {
      const task = response.task as PendingTask;
      const opened = await openEmwui3AutoAddSidePanel(8000, Boolean(task.reusedTab));
      if (!opened) {
        showResultBanner(
          "自動入力できませんでした",
          ["EMWUI 3 の EPG 自動予約サイドパネルを開けませんでした。"],
          ["拡張機能の設定で URL が /E3/#autoaddepg を指しているか確認してください。"]
        );
        return;
      }
      await applyAutoReserveToEmwui3(
        task,
        opened.sidePanel,
        opened.searchInfo,
        opened.recSetting
      );
      return;
    }

    showResultBanner(
      "自動入力できませんでした",
      ["EMWUI の自動予約フォームが見つかりませんでした。"],
      ["拡張機能の設定で EMWUI の URL が正しく設定されているか確認してください。"]
    );
  }

  void main();
})();

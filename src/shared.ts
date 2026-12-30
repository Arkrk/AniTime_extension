/**
 * 拡張機能全体（Service Worker / Options / Popup）で共有する型定義・デフォルト設定・マクロ展開・バリデーション
 */

export const STORAGE_KEY_SETTINGS = "anitime_edcb_settings_v1";
export const SESSION_PENDING_PREFIX = "pending_auto_reserve_tab_";
export const SESSION_RATE_LIMIT_KEY = "anitime_edcb_rate_limit_v1";
export const PENDING_TTL_MS = 2 * 60 * 1000;

/**
 * 3値トグル設定（EMWUI既定値のまま / ON / OFF）
 */
export type TriStateSetting = "default" | "on" | "off";

/**
 * サービス自動選択時のサブチャンネル扱い
 */
export type ServiceMatchMode = "all_subchannels" | "primary_only";

/**
 * 番組長上限（n分以下）の指定モード
 */
export type DurationMaxMode = "fixed" | "program_duration";

/**
 * EMWUI の時間絞り込みで使用する曜日ラベル
 */
export type DayOfWeekJa = "日" | "月" | "火" | "水" | "木" | "金" | "土";

/**
 * 曜日一覧定数
 */
export const DAYS_OF_WEEK_JA: readonly DayOfWeekJa[] = ["日", "月", "火", "水", "木", "金", "土"];

/**
 * 登録済み EMWUI 接続先1件の定義
 */
export interface EmwuiEndpoint {
  id: string;
  name: string;
  url: string;
}

/**
 * 時間絞り込みの既定値1件の定義（EMWUI #dateList 準拠）
 */
export interface DateListRule {
  mode: "range" | "days";
  startDayOfWeek: DayOfWeekJa;
  endDayOfWeek: DayOfWeekJa;
  days: DayOfWeekJa[];
  startTime: string;
  endTime: string;
}

/**
 * カスタム放送局マッピング1件の定義
 */
export interface ChannelMappingRule {
  sourceName: string;
  targets: string[];
}

/**
 * 録画設定「ファイル出力」の既定値1行分
 */
export interface RecFolderPresetSetting {
  recFolder: string;
  writePlugIn: string;
  recNamePlugIn: string;
  recNameOption: string;
}

/**
 * TVTest（.ch2）または EDCB（ChSet4.txt）からインポートされたサービス定義1件
 */
export interface ImportedServiceEntry {
  serviceId: string;
  serviceName: string;
  networkName: string;
  nid: number;
  tsid: number;
  sid: number;
}

/**
 * 拡張機能の保存設定（自動予約無効以外の全項目を網羅）
 */
export interface ExtensionSettings {
  emwuiEndpoints: EmwuiEndpoint[];
  activeEmwuiEndpointId: string;
  alwaysOpenNewTab: boolean;
  showAutofillBanner: boolean;
  autoSubmit: boolean;
  serviceMatchMode: ServiceMatchMode;
  selectPremiumService: boolean;
  channelMappings: ChannelMappingRule[];
  // 検索条件タブ（#search）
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
  // 録画設定タブ（#recset）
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

/**
 * 拡張機能へ渡される対象チャンネル1件の定義
 */
export interface ChannelTarget {
  channelName: string;
  areaName: string | null;
}

/**
 * 本アプリから受け取る自動予約条件ペイロード（放送曜日・放送時刻は含まない）
 */
export interface AutoReservePayload {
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

/**
 * EMWUI タブへのワンショット注入待ちデータ
 */
export interface PendingAutoReserveTask {
  createdAt: number;
  targetOrigin: string;
  reusedTab?: boolean;
  payload: AutoReservePayload;
  settings: ExtensionSettings;
}

/**
 * フォルダ名テンプレートで使用できる AniTime 独自マクロ一覧
 */
export const FOLDER_MACRO_DEFINITIONS: ReadonlyArray<{
  token: string;
  label: string;
  example: string;
}> = [
  { token: "{season}", label: "放送開始クール (YYYY年M月)", example: "2026年4月" },
  { token: "{seasonPadded}", label: "放送開始クール (YYYY年MM月)", example: "2026年04月" },
  { token: "{seasonCode}", label: "放送開始クール (YYYY-MM)", example: "2026-04" },
  { token: "{seasonCompact}", label: "放送開始クール (YYYYMM)", example: "202604" },
  { token: "{seasonJp}", label: "放送開始クール (季節)", example: "2026春" },
  { token: "{year}", label: "放送開始年 (4桁)", example: "2026" },
  { token: "{month}", label: "放送開始月", example: "4" },
  { token: "{monthPadded}", label: "放送開始月 (ゼロ埋めなし)", example: "4" },
  { token: "{title}", label: "作品名 (正規化前・Windows安全化)", example: "Re：ゼロから始める異世界生活（第4期）" },
];

/**
 * 拡張機能のデフォルト設定
 * - サブチャンネル選択方式の既定値は「メインチャンネル（先頭1件）のみ選択」
 * - ジャンルの既定値は「アニメ／特撮」ON（true）
 */
export const DEFAULT_EXTENSION_SETTINGS: ExtensionSettings = {
  emwuiEndpoints: [],
  activeEmwuiEndpointId: "",
  alwaysOpenNewTab: false,
  showAutofillBanner: true,
  autoSubmit: false,
  serviceMatchMode: "primary_only",
  selectPremiumService: false,
  channelMappings: [],
  notKey: "",
  regExpFlag: false,
  aimaiFlag: false,
  titleOnlyFlag: false,
  caseFlag: false,
  defaultAnimeGenre: true,
  dateListRules: [],
  notDateFlag: false,
  freeCAFlag: "",
  chkDurationMin: null,
  chkDurationMaxMode: "fixed",
  chkDurationMax: null,
  chkDurationMaxMultiplier: 1,
  chkRecEnd: false,
  chkRecNoService: false,
  chkRecDay: null,
  presetID: "",
  recMode: "",
  tuijyuuFlag: "default",
  priority: "",
  pittariFlag: "default",
  useDefMarginFlag: "default",
  startMargin: null,
  endMargin: null,
  serviceMode: "default",
  serviceMode_1: true,
  serviceMode_2: false,
  recFolderPresets: [],
  partialRecFlag: "default",
  partialRecFolderPresets: [],
  continueRecFlag: "default",
  tunerID: "",
  suspendMode: "",
  rebootFlag: "default",
  batFilePath: "",
  batFileTag: "",
};

/**
 * 現在アクティブな EMWUI 接続先を取得する（ID 不一致時は先頭へフォールバック）
 * @param settings 拡張機能設定
 * @returns アクティブな接続先、未登録の場合は null
 */
export function getActiveEmwuiEndpoint(settings: ExtensionSettings): EmwuiEndpoint | null {
  if (settings.emwuiEndpoints.length === 0) {
    return null;
  }
  const found = settings.emwuiEndpoints.find((ep) => ep.id === settings.activeEmwuiEndpointId);
  return found ?? settings.emwuiEndpoints[0];
}

/**
 * 開発用ローカルホスト（localhost / 127.0.0.1）を許可するかどうか（build.mjs --release 時は false）
 */
const ALLOW_LOCALHOST =
  typeof __ANITIME_ALLOW_LOCALHOST__ === "boolean" ? __ANITIME_ALLOW_LOCALHOST__ : true;

/**
 * 静的 manifest で標準許可されているオリジンか判定する
 * @param originPattern `http://.../*` 形式のオリジンパターン
 * @returns manifest.json に静的に含まれるオリジンの場合 true
 */
export function isBuiltInHostOriginPattern(originPattern: string): boolean {
  if (
    originPattern === "https://anitime.arkxv.com/*" ||
    originPattern === "https://anitime-arks-projects-b7527855.vercel.app/*"
  ) {
    return true;
  }
  if (!ALLOW_LOCALHOST) {
    return false;
  }
  return (
    originPattern === "http://localhost/*" ||
    originPattern === "https://localhost/*" ||
    originPattern === "http://127.0.0.1/*" ||
    originPattern === "https://127.0.0.1/*"
  );
}

/**
 * メッセージ送信元 URL が許可済み AniTime オリジンに一致するか厳密に判定する
 * @param rawUrl MessageSender の URL
 * @returns 許可済みオリジンの場合は true
 */
export function isAllowedAniTimeSenderUrl(rawUrl: string | undefined): boolean {
  if (!rawUrl || typeof rawUrl !== "string") {
    return false;
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }

  if (parsed.protocol === "https:") {
    if (
      parsed.hostname === "anitime.arkxv.com" ||
      parsed.hostname === "anitime-arks-projects-b7527855.vercel.app"
    ) {
      return parsed.port === "";
    }
  }

  if (ALLOW_LOCALHOST && (parsed.protocol === "http:" || parsed.protocol === "https:")) {
    if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") {
      return true;
    }
  }

  return false;
}

/**
 * 制御文字を除去し最大文字長でトリミングする
 * @param value 対象文字列
 * @param maxLength 最大文字数
 * @returns サニタイズ済み文字列
 */
export function sanitizeText(value: unknown, maxLength: number): string {
  if (typeof value !== "string") {
    return "";
  }
  return value.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, maxLength);
}

/**
 * Windows のフォルダ名に使用できない文字・末尾ドット・予約デバイス名を安全な文字列へ正規化する
 * 禁止文字（\ / : * ? " < > |）は可読性を保つため対応する全角文字へ置換する
 * @param rawName 正規化前のフォルダ名セグメント（作品名など）
 * @returns Windows フォルダ名として安全な文字列
 */
export function sanitizeWindowsFolderSegment(rawName: string): string {
  const charMap: Record<string, string> = {
    "\\": "￥",
    "/": "／",
    ":": "：",
    "*": "＊",
    "?": "？",
    "\"": "”",
    "<": "＜",
    ">": "＞",
    "|": "｜",
  };

  let sanitized = rawName
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[\\/:*?"<>|]/g, (ch) => charMap[ch] || "_")
    .trim()
    .slice(0, 150)
    .trim();

  // Windows ではフォルダ名末尾の半角ドットおよび半角スペースが禁止されているため、末尾の連続ドットを全角化する
  sanitized = sanitized.replace(/\.+$/, (dots) => "．".repeat(dots.length)).trim();

  // Windows の予約デバイス名（CON, PRN, AUX, NUL, COM1-9, LPT1-9）と完全一致する場合は末尾に _ を付与する
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i.test(sanitized)) {
    sanitized = `${sanitized}_`;
  }

  return sanitized;
}

/**
 * 月（1〜12）から日本のアニメクール季節名（冬・春・夏・秋）を返す
 * @param month 放送開始月
 * @returns 季節名文字列
 */
function getSeasonJpLabel(month: number): string {
  if (month >= 1 && month <= 3) return "冬";
  if (month >= 4 && month <= 6) return "春";
  if (month >= 7 && month <= 9) return "夏";
  return "秋";
}

/**
 * フォルダ名テンプレート内の AniTime 独自マクロ（放送開始クール・作品名）を展開する
 * - seasonJp は「2026春」形式
 * - monthPadded はゼロ埋めなし（1〜12）
 * - title には括弧除去前の rawWorkName を使用し、Windows フォルダ禁止文字のみ正規化
 * @param template ユーザーが設定したフォルダ名テンプレート
 * @param context 作品名および放送開始クール情報
 * @returns マクロ展開済みのフォルダパス
 */
export function expandFolderTemplate(
  template: string,
  context: {
    rawWorkName: string;
    seasonYear: number | null;
    seasonMonth: number | null;
  }
): string {
  const hasSeason =
    typeof context.seasonYear === "number" &&
    Number.isInteger(context.seasonYear) &&
    typeof context.seasonMonth === "number" &&
    Number.isInteger(context.seasonMonth) &&
    context.seasonMonth >= 1 &&
    context.seasonMonth <= 12;

  const yearStr = hasSeason ? String(context.seasonYear) : "";
  const monthStr = hasSeason ? String(context.seasonMonth) : "";
  const monthTwoDigit = hasSeason ? String(context.seasonMonth).padStart(2, "0") : "";
  const seasonStr = hasSeason ? `${yearStr}年${monthStr}月` : "";
  const seasonPaddedStr = hasSeason ? `${yearStr}年${monthTwoDigit}月` : "";
  const seasonCodeStr = hasSeason ? `${yearStr}-${monthTwoDigit}` : "";
  const seasonCompactStr = hasSeason ? `${yearStr}${monthTwoDigit}` : "";
  const seasonJpStr = hasSeason ? `${yearStr}${getSeasonJpLabel(context.seasonMonth as number)}` : "";
  const safeTitle = sanitizeWindowsFolderSegment(context.rawWorkName);

  const replacements: Record<string, string> = {
    "{season}": seasonStr,
    "{seasonPadded}": seasonPaddedStr,
    "{seasonCode}": seasonCodeStr,
    "{seasonCompact}": seasonCompactStr,
    "{seasonJp}": seasonJpStr,
    "{year}": yearStr,
    "{month}": monthStr,
    "{monthPadded}": monthStr,
    "{title}": safeTitle,
  };

  let expanded = template.replace(
    /\{(season|seasonPadded|seasonCode|seasonCompact|seasonJp|year|month|monthPadded|title)\}/g,
    (token) => replacements[token] ?? token
  );

  // クール未設定等で空セグメントが生じた場合、UNC先頭（\\）を維持しつつ途中の連続バックスラッシュを1つに整える
  const isUnc = expanded.startsWith("\\\\");
  const body = isUnc ? expanded.slice(2) : expanded;
  const normalizedBody = body.replace(/\\{2,}/g, "\\");
  expanded = (isUnc ? "\\\\" : "") + normalizedBody;

  return expanded.trim();
}

/**
 * EMWUI の自動予約ページ URL を検証・正規化する
 * - EMWUI 3（ハッシュ付き URL または /E3 パス）は SPA URL（#autoaddepg）として正規化する
 * - 従来版 EMWUI でベース URL（例: https://host:5500/EMWUI/）のみ指定された場合は autoaddepginfo.html を自動補完する
 * @param rawInput ユーザー入力のURL
 * @returns 正規化結果（URL・オリジン・権限パターン）またはエラー
 */
export function normalizeEmwuiAutoAddUrl(
  rawInput: string
): { ok: true; url: string; origin: string; originPattern: string } | { ok: false; error: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: "EMWUI の URL が設定されていません。" };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "EMWUI の URL 形式が正しくありません（http:// または https:// から入力してください）。" };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, error: "EMWUI の URL は http:// または https:// のみ指定できます。" };
  }

  if (parsed.username || parsed.password) {
    return {
      ok: false,
      error: "セキュリティ保護のため、ユーザー名・パスワードを含む URL は登録できません。",
    };
  }

  let pathname = parsed.pathname || "/";
  const rawHash = parsed.hash || "";
  const isE3Path = /\/e3\/?$/i.test(pathname);

  if (rawHash.length > 0 || isE3Path) {
    if (!pathname.toLowerCase().endsWith(".html") && !pathname.endsWith("/")) {
      pathname += "/";
    }
    const hash = rawHash.length > 0 ? rawHash : "#autoaddepg";
    const normalizedUrl = `${parsed.origin}${pathname}${hash}`;
    return {
      ok: true,
      url: normalizedUrl,
      origin: parsed.origin,
      originPattern: `${parsed.origin}/*`,
    };
  }

  if (!pathname.toLowerCase().endsWith(".html")) {
    if (!pathname.endsWith("/")) {
      pathname += "/";
    }
    pathname += "autoaddepginfo.html";
  }

  const normalizedUrl = `${parsed.origin}${pathname}`;
  return {
    ok: true,
    url: normalizedUrl,
    origin: parsed.origin,
    originPattern: `${parsed.origin}/*`,
  };
}

/**
 * 3値トグル設定の値をホワイトリスト検証する
 * @param value 検証対象
 * @returns 有効な TriStateSetting 値
 */
function parseTriState(value: unknown): TriStateSetting {
  return value === "on" || value === "off" || value === "default" ? value : "default";
}

/**
 * 整数値（または null）を範囲チェック付きで検証する
 * @param value 検証対象
 * @param min 最小値
 * @param max 最大値
 * @returns 妥当な整数または null
 */
function parseOptionalInt(value: unknown, min: number, max: number): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(num) || num < min || num > max) {
    return null;
  }
  return num;
}

/**
 * 番組長上限の倍率を範囲チェック付きで検証する（0.1〜10、小数2桁まで丸め）
 * @param value 検証対象
 * @returns 妥当な倍率（不正時は 1）
 */
function parseMultiplier(value: unknown): number {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num) || num < 0.1 || num > 10) {
    return 1;
  }
  return Math.round(num * 100) / 100;
}

/**
 * 曜日文字列を検証する
 * @param value 検証対象
 * @param fallback 不正時の既定値
 * @returns 有効な曜日ラベル
 */
function parseDayOfWeekJa(value: unknown, fallback: DayOfWeekJa): DayOfWeekJa {
  if (typeof value === "string" && (DAYS_OF_WEEK_JA as readonly string[]).includes(value)) {
    return value as DayOfWeekJa;
  }
  return fallback;
}

/**
 * HH:MM 形式の時刻文字列を検証・ゼロ埋め正規化する
 * @param value 検証対象
 * @param fallback 不正時の既定値
 * @returns HH:MM 形式の時刻文字列
 */
function parseTimeHHMM(value: unknown, fallback: string): string {
  if (typeof value !== "string") {
    return fallback;
  }
  const match = value.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) {
    return fallback;
  }
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return fallback;
  }
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/**
 * 登録済み EMWUI エンドポイント配列を検証・正規化する（旧 emwuiUrl からの移行も担当）
 * @param rawEndpoints 生の配列データ
 * @param legacyUrl 旧バージョンの単一 emwuiUrl（任意）
 * @returns 正規化済みエンドポイント配列
 */
export function sanitizeEmwuiEndpoints(
  rawEndpoints: unknown,
  legacyUrl?: unknown
): EmwuiEndpoint[] {
  const endpoints: EmwuiEndpoint[] = [];
  const usedIds = new Set<string>();

  if (Array.isArray(rawEndpoints)) {
    for (let i = 0; i < rawEndpoints.length; i++) {
      const item = rawEndpoints[i];
      if (typeof item !== "object" || item === null) {
        continue;
      }
      const r = item as Record<string, unknown>;
      const rawUrl = typeof r.url === "string" ? r.url.trim().slice(0, 500) : "";
      const normalized = normalizeEmwuiAutoAddUrl(rawUrl);
      if (!normalized.ok) {
        continue;
      }
      let id = sanitizeText(r.id, 64);
      if (!id || usedIds.has(id)) {
        id = `emwui-${i + 1}`;
      }
      usedIds.add(id);

      let fallbackName = "EMWUI";
      try {
        fallbackName = new URL(normalized.url).host;
      } catch {
        // ignore
      }
      const name = sanitizeText(r.name, 80) || fallbackName;
      endpoints.push({ id, name, url: normalized.url });
    }
  }

  // 旧 emwuiUrl のみが保存されていた場合は初回読込時に自動マイグレーションする
  if (endpoints.length === 0 && typeof legacyUrl === "string" && legacyUrl.trim().length > 0) {
    const normalized = normalizeEmwuiAutoAddUrl(legacyUrl);
    if (normalized.ok) {
      let fallbackName = "既定";
      try {
        fallbackName = new URL(normalized.url).host;
      } catch {
        // ignore
      }
      endpoints.push({
        id: "emwui-1",
        name: fallbackName,
        url: normalized.url,
      });
    }
  }

  return endpoints.slice(0, 20);
}

/**
 * 時間絞り込みルール配列を検証・正規化する
 * @param raw 検証対象
 * @returns 正規化済み時間絞り込みルール配列
 */
export function sanitizeDateListRules(raw: unknown): DateListRule[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const rules: DateListRule[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null) {
      continue;
    }
    const r = item as Record<string, unknown>;
    const mode = r.mode === "days" ? "days" : "range";
    const startDayOfWeek = parseDayOfWeekJa(r.startDayOfWeek, "日");
    const endDayOfWeek = parseDayOfWeekJa(r.endDayOfWeek, "土");
    const rawDays = Array.isArray(r.days) ? r.days : [];
    const days = Array.from(
      new Set(
        rawDays.filter(
          (d): d is DayOfWeekJa =>
            typeof d === "string" && (DAYS_OF_WEEK_JA as readonly string[]).includes(d)
        )
      )
    );
    const startTime = parseTimeHHMM(r.startTime, "00:00");
    const endTime = parseTimeHHMM(r.endTime, "01:00");

    if (mode === "days" && days.length === 0) {
      continue;
    }

    rules.push({
      mode,
      startDayOfWeek,
      endDayOfWeek,
      days,
      startTime,
      endTime,
    });
  }
  return rules.slice(0, 30);
}

/**
 * ファイル出力の既定値配列を検証・正規化する
 * @param raw 検証対象
 * @returns 正規化済みファイル出力設定配列
 */
export function sanitizeRecFolderPresets(raw: unknown): RecFolderPresetSetting[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const list: RecFolderPresetSetting[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null) {
      continue;
    }
    const r = item as Record<string, unknown>;
    const recFolder = sanitizeText(r.recFolder, 500);
    const writePlugIn = sanitizeText(r.writePlugIn, 120);
    const recNamePlugIn = sanitizeText(r.recNamePlugIn, 120);
    const recNameOption = sanitizeText(r.recNameOption, 300);

    // すべて空の行は保存しない
    if (!recFolder && !writePlugIn && !recNamePlugIn && !recNameOption) {
      continue;
    }
    list.push({ recFolder, writePlugIn, recNamePlugIn, recNameOption });
  }
  return list.slice(0, 10);
}

/**
 * カスタム放送局マッピング配列を検証・正規化する
 * @param raw 検証対象
 * @returns 正規化済みのマッピング配列
 */
export function sanitizeChannelMappings(raw: unknown): ChannelMappingRule[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const rules: ChannelMappingRule[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null) {
      continue;
    }
    const record = item as Record<string, unknown>;
    const sourceName = sanitizeText(record.sourceName, 100);
    if (!sourceName || !Array.isArray(record.targets)) {
      continue;
    }
    const targets = record.targets
      .map((t) => sanitizeText(t, 120))
      .filter((t) => t.length > 0)
      .slice(0, 20);
    if (targets.length > 0) {
      rules.push({ sourceName, targets });
    }
  }
  return rules.slice(0, 200);
}

/**
 * テキストエリア形式のカスタム放送局マッピングを構造化配列へ変換する
 * 1行あたり「アプリ局名 = ターゲット1, ターゲット2」形式を受け付ける
 * @param text ユーザー入力テキスト
 * @returns パース済みマッピング配列
 */
export function parseChannelMappingsText(text: string): ChannelMappingRule[] {
  const rules: ChannelMappingRule[] = [];
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }
    const sepIndex = trimmed.indexOf("=");
    if (sepIndex <= 0) {
      continue;
    }
    const sourceName = sanitizeText(trimmed.slice(0, sepIndex), 100);
    const rhs = trimmed.slice(sepIndex + 1);
    const targets = rhs
      .split(",")
      .map((part) => sanitizeText(part, 120))
      .filter((part) => part.length > 0)
      .slice(0, 20);
    if (sourceName && targets.length > 0) {
      rules.push({ sourceName, targets });
    }
  }
  return rules.slice(0, 200);
}

/**
 * 構造化カスタム放送局マッピングをテキストエリア表示用の文字列へ変換する
 * @param mappings マッピング配列
 * @returns 1行1ルールのテキスト
 */
export function formatChannelMappingsText(mappings: ChannelMappingRule[]): string {
  return mappings.map((rule) => `${rule.sourceName} = ${rule.targets.join(", ")}`).join("\n");
}

/**
 * ストレージから取得した生の設定オブジェクトを検証し、安全な ExtensionSettings へ正規化する
 * @param raw ストレージから読み込んだ値
 * @returns 正規化済み設定オブジェクト
 */
export function sanitizeSettings(raw: unknown): ExtensionSettings {
  if (typeof raw !== "object" || raw === null) {
    return {
      ...DEFAULT_EXTENSION_SETTINGS,
      emwuiEndpoints: [],
      dateListRules: [],
      recFolderPresets: [],
      partialRecFolderPresets: [],
    };
  }
  const r = raw as Record<string, unknown>;

  const emwuiEndpoints = sanitizeEmwuiEndpoints(r.emwuiEndpoints, r.emwuiUrl);
  const rawActiveId = sanitizeText(r.activeEmwuiEndpointId, 64);
  const activeEmwuiEndpointId =
    emwuiEndpoints.some((ep) => ep.id === rawActiveId)
      ? rawActiveId
      : emwuiEndpoints[0]?.id || "";

  let defaultAnimeGenre = true;
  if (typeof r.defaultAnimeGenre === "boolean") {
    defaultAnimeGenre = r.defaultAnimeGenre;
  } else if (Array.isArray(r.contentList)) {
    defaultAnimeGenre = r.contentList.includes("2047");
  }

  const freeCAFlag =
    r.freeCAFlag === "0" || r.freeCAFlag === "1" || r.freeCAFlag === "2" ? r.freeCAFlag : "";

  const recMode =
    r.recMode === "0" ||
    r.recMode === "1" ||
    r.recMode === "2" ||
    r.recMode === "3" ||
    r.recMode === "4" ||
    r.recMode === "5"
      ? r.recMode
      : "";

  const priority =
    r.priority === "1" ||
    r.priority === "2" ||
    r.priority === "3" ||
    r.priority === "4" ||
    r.priority === "5"
      ? r.priority
      : "";

  const suspendMode =
    r.suspendMode === "0" ||
    r.suspendMode === "1" ||
    r.suspendMode === "2" ||
    r.suspendMode === "3" ||
    r.suspendMode === "4"
      ? r.suspendMode
      : "";

  const presetID = typeof r.presetID === "string" && /^\d{0,5}$/.test(r.presetID.trim())
    ? r.presetID.trim()
    : "";

  const tunerID = typeof r.tunerID === "string" && /^\d{0,10}$/.test(r.tunerID.trim())
    ? r.tunerID.trim()
    : "";

  return {
    emwuiEndpoints,
    activeEmwuiEndpointId,
    alwaysOpenNewTab: Boolean(r.alwaysOpenNewTab),
    showAutofillBanner: typeof r.showAutofillBanner === "boolean" ? r.showAutofillBanner : true,
    autoSubmit: Boolean(r.autoSubmit),
    serviceMatchMode: r.serviceMatchMode === "all_subchannels" ? "all_subchannels" : "primary_only",
    selectPremiumService: Boolean(r.selectPremiumService),
    channelMappings: sanitizeChannelMappings(r.channelMappings),
    notKey: sanitizeText(r.notKey, 500),
    regExpFlag: Boolean(r.regExpFlag),
    aimaiFlag: Boolean(r.aimaiFlag),
    titleOnlyFlag: Boolean(r.titleOnlyFlag),
    caseFlag: Boolean(r.caseFlag),
    defaultAnimeGenre,
    dateListRules: sanitizeDateListRules(r.dateListRules),
    notDateFlag: Boolean(r.notDateFlag),
    freeCAFlag,
    chkDurationMin: parseOptionalInt(r.chkDurationMin, 0, 10000),
    chkDurationMaxMode: r.chkDurationMaxMode === "program_duration" ? "program_duration" : "fixed",
    chkDurationMax: parseOptionalInt(r.chkDurationMax, 0, 10000),
    chkDurationMaxMultiplier: parseMultiplier(r.chkDurationMaxMultiplier),
    chkRecEnd: Boolean(r.chkRecEnd),
    chkRecNoService: Boolean(r.chkRecNoService),
    chkRecDay: parseOptionalInt(r.chkRecDay, 0, 3650),
    presetID,
    recMode,
    tuijyuuFlag: parseTriState(r.tuijyuuFlag),
    priority,
    pittariFlag: parseTriState(r.pittariFlag),
    useDefMarginFlag: parseTriState(r.useDefMarginFlag),
    startMargin: parseOptionalInt(r.startMargin, -3600, 3600),
    endMargin: parseOptionalInt(r.endMargin, -3600, 3600),
    serviceMode: parseTriState(r.serviceMode),
    serviceMode_1: typeof r.serviceMode_1 === "boolean" ? r.serviceMode_1 : true,
    serviceMode_2: typeof r.serviceMode_2 === "boolean" ? r.serviceMode_2 : false,
    recFolderPresets: sanitizeRecFolderPresets(r.recFolderPresets),
    partialRecFlag: parseTriState(r.partialRecFlag),
    partialRecFolderPresets: sanitizeRecFolderPresets(r.partialRecFolderPresets),
    continueRecFlag: parseTriState(r.continueRecFlag),
    tunerID,
    suspendMode,
    rebootFlag: parseTriState(r.rebootFlag),
    batFilePath: sanitizeText(r.batFilePath, 300),
    batFileTag: sanitizeText(r.batFileTag, 200),
  };
}

/**
 * アプリから受信した自動予約ペイロードをホワイトリスト検証する
 * 放送曜日・放送時刻などの許可外プロパティは無視する
 * @param raw 受信データ
 * @returns 検証済みペイロード、不正な場合は null
 */
export function validateAutoReservePayload(raw: unknown): AutoReservePayload | null {
  if (typeof raw !== "object" || raw === null) {
    return null;
  }
  const r = raw as Record<string, unknown>;
  if (r.version !== 1) {
    return null;
  }

  const requestId = sanitizeText(r.requestId, 100);
  const keyword = sanitizeText(r.keyword, 300);
  const rawWorkName = sanitizeText(r.rawWorkName, 300);

  if (!requestId || !keyword) {
    return null;
  }

  const seasonYear = parseOptionalInt(r.seasonYear, 1950, 2200);
  const seasonMonth = parseOptionalInt(r.seasonMonth, 1, 12);
  const durationMinutes = parseOptionalInt(r.durationMinutes, 1, 1440);

  const channels: ChannelTarget[] = [];
  const seenChannels = new Set<string>();
  if (Array.isArray(r.channels)) {
    for (const item of r.channels) {
      if (typeof item !== "object" || item === null) {
        continue;
      }
      const rec = item as Record<string, unknown>;
      const chName = sanitizeText(rec.channelName, 120);
      if (!chName) {
        continue;
      }
      const chArea =
        rec.areaName === null || rec.areaName === undefined
          ? null
          : sanitizeText(rec.areaName, 80) || null;
      const key = `${chName}\u0000${chArea ?? ""}`;
      if (!seenChannels.has(key)) {
        seenChannels.add(key);
        channels.push({ channelName: chName, areaName: chArea });
      }
      if (channels.length >= 50) {
        break;
      }
    }
  }

  const colorId =
    typeof r.colorId === "number" && Number.isInteger(r.colorId) && r.colorId >= 0 && r.colorId <= 99
      ? r.colorId
      : null;

  return {
    version: 1,
    requestId,
    keyword,
    rawWorkName: rawWorkName || keyword,
    seasonYear: seasonYear !== null && seasonMonth !== null ? seasonYear : null,
    seasonMonth: seasonYear !== null && seasonMonth !== null ? seasonMonth : null,
    durationMinutes,
    channels,
    colorId,
  };
}

export const STORAGE_KEY_IMPORTED_SERVICES = "anitime_edcb_imported_services_v1";

/**
 * インポート済みサービス一覧を検証・正規化する
 * @param raw 検証対象
 * @returns 正規化済みサービス一覧
 */
export function sanitizeImportedServices(raw: unknown): ImportedServiceEntry[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const seen = new Set<string>();
  const list: ImportedServiceEntry[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null) {
      continue;
    }
    const r = item as Record<string, unknown>;
    const nid = typeof r.nid === "number" && Number.isInteger(r.nid) && r.nid >= 0 ? r.nid : null;
    const tsid = typeof r.tsid === "number" && Number.isInteger(r.tsid) && r.tsid >= 0 ? r.tsid : null;
    const sid = typeof r.sid === "number" && Number.isInteger(r.sid) && r.sid >= 0 ? r.sid : null;
    if (nid === null || tsid === null || sid === null) {
      continue;
    }
    const serviceId = `${nid}-${tsid}-${sid}`;
    if (seen.has(serviceId)) {
      continue;
    }
    const serviceName = sanitizeText(r.serviceName, 120);
    if (!serviceName) {
      continue;
    }
    const networkName = sanitizeText(r.networkName, 80) || "その他";
    seen.add(serviceId);
    list.push({ serviceId, serviceName, networkName, nid, tsid, sid });
    if (list.length >= 2000) {
      break;
    }
  }
  return list;
}

/**
 * インポート済みサービス一覧を chrome.storage.local から読み込む
 * @returns 正規化済みインポートサービス一覧
 */
export async function loadImportedServices(): Promise<ImportedServiceEntry[]> {
  const stored = await chrome.storage.local.get(STORAGE_KEY_IMPORTED_SERVICES);
  return sanitizeImportedServices(stored[STORAGE_KEY_IMPORTED_SERVICES]);
}

/**
 * インポート済みサービス一覧を chrome.storage.local へ保存する
 * @param services 保存するサービス一覧
 * @returns 正規化後に保存されたサービス一覧
 */
export async function saveImportedServices(
  services: ImportedServiceEntry[]
): Promise<ImportedServiceEntry[]> {
  const sanitized = sanitizeImportedServices(services);
  await chrome.storage.local.set({ [STORAGE_KEY_IMPORTED_SERVICES]: sanitized });
  return sanitized;
}

/**
 * 拡張機能の設定を chrome.storage.local から読み込む
 * @returns 正規化済み設定オブジェクト
 */
export async function loadSettings(): Promise<ExtensionSettings> {
  const stored = await chrome.storage.local.get(STORAGE_KEY_SETTINGS);
  return sanitizeSettings(stored[STORAGE_KEY_SETTINGS]);
}

/**
 * 拡張機能の設定を chrome.storage.local へ保存する
 * @param settings 保存対象の設定
 * @returns 保存された正規化済み設定
 */
export async function saveSettings(settings: ExtensionSettings): Promise<ExtensionSettings> {
  const sanitized = sanitizeSettings(settings);
  await chrome.storage.local.set({ [STORAGE_KEY_SETTINGS]: sanitized });
  return sanitized;
}

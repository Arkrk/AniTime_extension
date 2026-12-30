/**
 * 拡張機能の Background Service Worker
 * EMWUI タブの再利用・新規起動、ワンショット注入タスク管理、自動入力スクリプトの注入制御を担当する
 */

import {
  PENDING_TTL_MS,
  SESSION_PENDING_PREFIX,
  SESSION_RATE_LIMIT_KEY,
  getActiveEmwuiEndpoint,
  isAllowedAniTimeSenderUrl,
  loadSettings,
  normalizeEmwuiAutoAddUrl,
  validateAutoReservePayload,
  type PendingAutoReserveTask,
} from "./shared.js";

const MIN_REQUEST_INTERVAL_MS = 800;
const MAX_PENDING_TASKS = 5;
const RECENT_REQUEST_ID_TTL_MS = 30 * 1000;

interface RateLimitState {
  lastOpenRequestAt: number;
  recentRequestIds: Record<string, number>;
}

/**
 * タブIDに対応する session storage キーを生成する
 * @param tabId タブID
 * @returns ストレージキー文字列
 */
function pendingKey(tabId: number): string {
  return `${SESSION_PENDING_PREFIX}${tabId}`;
}

/**
 * レートリミット状態を chrome.storage.session から読み込み、期限切れ ID を整理して返す
 * Service Worker 再起動をまたいでも状態が維持されるようグローバル変数ではなく session storage を使用する
 * @param now 現在時刻（ミリ秒）
 * @returns 整理済みのレートリミット状態
 */
async function loadRateLimitState(now: number): Promise<RateLimitState> {
  const stored = await chrome.storage.session.get(SESSION_RATE_LIMIT_KEY);
  const raw = stored[SESSION_RATE_LIMIT_KEY] as Partial<RateLimitState> | undefined;
  const lastOpenRequestAt =
    typeof raw?.lastOpenRequestAt === "number" && Number.isFinite(raw.lastOpenRequestAt)
      ? raw.lastOpenRequestAt
      : 0;
  const recentRequestIds: Record<string, number> = {};

  if (raw?.recentRequestIds && typeof raw.recentRequestIds === "object") {
    for (const [id, timestamp] of Object.entries(raw.recentRequestIds)) {
      if (typeof timestamp === "number" && now - timestamp <= RECENT_REQUEST_ID_TTL_MS) {
        recentRequestIds[id] = timestamp;
      }
    }
  }

  return { lastOpenRequestAt, recentRequestIds };
}

/**
 * レートリミット状態を chrome.storage.session へ保存する
 * @param state 保存するレートリミット状態
 */
async function saveRateLimitState(state: RateLimitState): Promise<void> {
  await chrome.storage.session.set({
    [SESSION_RATE_LIMIT_KEY]: state,
  });
}

/**
 * 期限切れの保留タスクをクリーンアップし、現在有効な保留タスク件数を返す
 * @returns クリーンアップ後の有効な保留タスク数
 */
async function cleanupExpiredPendingTasks(): Promise<number> {
  const all = await chrome.storage.session.get(null);
  const now = Date.now();
  const expiredKeys: string[] = [];
  let activeCount = 0;
  for (const [key, value] of Object.entries(all)) {
    if (!key.startsWith(SESSION_PENDING_PREFIX)) {
      continue;
    }
    const task = value as PendingAutoReserveTask | undefined;
    if (!task || typeof task.createdAt !== "number" || now - task.createdAt > PENDING_TTL_MS) {
      expiredKeys.push(key);
    } else {
      activeCount += 1;
    }
  }
  if (expiredKeys.length > 0) {
    await chrome.storage.session.remove(expiredKeys);
  }
  return activeCount;
}

/**
 * 対象 URL が EMWUI 3（SPA 構成）を指しているかどうかを判定する
 * @param parsed 解析済み URL
 * @returns EMWUI 3 の場合は true
 */
function isEmwui3Url(parsed: URL): boolean {
  return parsed.hash.length > 0 || /\/e3\/?$/i.test(parsed.pathname);
}

/**
 * パス文字列の末尾スラッシュを揃えたベースディレクトリパスを返す
 * 例: "/EMWUI/autoaddepginfo.html" → "/EMWUI/"、"/E3" → "/E3/"
 * @param pathname URL の pathname
 * @returns 末尾スラッシュ付きのベースディレクトリパス
 */
function getBaseDirectoryPath(pathname: string): string {
  if (!pathname || pathname === "/") {
    return "/";
  }
  if (pathname.endsWith("/")) {
    return pathname;
  }
  const lastSlash = pathname.lastIndexOf("/");
  const lastSegment = pathname.slice(lastSlash + 1);
  if (lastSegment.includes(".")) {
    return pathname.slice(0, lastSlash + 1);
  }
  return `${pathname}/`;
}

/**
 * 接続先 URL と同一の EMWUI（EMWUI 3 / 従来の EMWUI）を開いている既存タブを優先度付きで検索する
 * - EMWUI 3: 同一 origin + 同一ベースパス（例: /E3/）のタブを対象とし、#watch（視聴ページ）は保護のため除外
 * - 従来の EMWUI: 同一 origin + 同一ベースディレクトリ（例: /EMWUI/）配下のタブを対象とする
 * @param targetUrl 正規化済みの接続先 URL
 * @param originPattern 接続先のオリジンパターン（例: https://host:5500/*）
 * @param preferredWindowId 優先するウィンドウ ID（送信元タブのウィンドウ）
 * @returns 再利用対象のタブ（見つからない場合は null）
 */
async function findReusableEmwuiTab(
  targetUrl: URL,
  originPattern: string,
  preferredWindowId?: number
): Promise<chrome.tabs.Tab | null> {
  let candidates: chrome.tabs.Tab[];
  try {
    candidates = await chrome.tabs.query({ url: originPattern });
  } catch {
    return null;
  }

  const targetIsEmwui3 = isEmwui3Url(targetUrl);
  const targetBaseDir = getBaseDirectoryPath(targetUrl.pathname);

  let bestTab: chrome.tabs.Tab | null = null;
  let bestScore = -1;

  for (const tab of candidates) {
    if (typeof tab.id !== "number" || !tab.url) {
      continue;
    }

    let parsedTab: URL;
    try {
      parsedTab = new URL(tab.url);
    } catch {
      continue;
    }

    if (parsedTab.origin !== targetUrl.origin) {
      continue;
    }

    let score = 0;

    if (targetIsEmwui3) {
      // EMWUI 3 は同一ベースパス（例: /E3/）のみ再利用対象とし、従来の EMWUI と混線させない
      if (getBaseDirectoryPath(parsedTab.pathname) !== targetBaseDir) {
        continue;
      }
      // リアルタイム視聴・録画再生ページ（#watch）は遷移で再生が停止するため除外する
      if (parsedTab.hash.toLowerCase() === "#watch") {
        continue;
      }
      // 既に自動予約ページ（#autoaddepg 等）を開いているタブを最優先
      score += parsedTab.hash === targetUrl.hash ? 30 : 10;
      if (tab.status === "complete") {
        score += 2;
      }
    } else {
      // 従来の EMWUI は同一ベースディレクトリ（例: /EMWUI/）配下のみ対象とする
      if (!parsedTab.pathname.startsWith(targetBaseDir)) {
        continue;
      }
      if (parsedTab.pathname === targetUrl.pathname) {
        score += parsedTab.search ? 15 : 30;
      } else {
        score += 10;
      }
    }

    if (typeof preferredWindowId === "number" && tab.windowId === preferredWindowId) {
      score += 5;
    }

    if (score > bestScore) {
      bestScore = score;
      bestTab = tab;
    }
  }

  return bestTab;
}

/**
 * 指定タブへ自動入力スクリプトを注入する（失敗時は保留タスクを掃除する）
 * @param tabId 注入先タブ ID
 */
async function injectAdapterScript(tabId: number): Promise<void> {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["assets/emwui-adapter.js"],
    });
  } catch (error) {
    console.warn(
      "Failed to inject emwui-adapter:",
      error instanceof Error ? error.message : String(error)
    );
    await chrome.storage.session.remove(pendingKey(tabId));
  }
}

/**
 * 自動予約リクエストを処理し、既存タブ再利用または新規タブ起動で自動入力タスクを実行する
 * @param rawPayload アプリ側から届いた生ペイロード
 * @param senderWindowId 送信元タブが属するウィンドウ ID（任意）
 * @returns 実行結果オブジェクト
 */
async function handleOpenAutoReserve(
  rawPayload: unknown,
  senderWindowId?: number
): Promise<{ ok: boolean; code?: string; message: string }> {
  const payload = validateAutoReservePayload(rawPayload);
  if (!payload) {
    return {
      ok: false,
      code: "INVALID_PAYLOAD",
      message: "自動予約の条件データが不正です。",
    };
  }

  const now = Date.now();
  const rateLimit = await loadRateLimitState(now);

  // 短時間の連打・重複リクエストを制限し、意図しない大量タブ起動や連続登録を防止する
  if (
    Object.prototype.hasOwnProperty.call(rateLimit.recentRequestIds, payload.requestId) ||
    now - rateLimit.lastOpenRequestAt < MIN_REQUEST_INTERVAL_MS
  ) {
    return {
      ok: false,
      code: "RATE_LIMITED",
      message: "連続したリクエストが検出されました。少し待ってから再度お試しください。",
    };
  }

  const activePendingCount = await cleanupExpiredPendingTasks();
  if (activePendingCount >= MAX_PENDING_TASKS) {
    return {
      ok: false,
      code: "RATE_LIMITED",
      message: "処理待ちの自動予約タスクが上限に達しています。開いているタブの処理完了後に再度お試しください。",
    };
  }

  const settings = await loadSettings();
  const activeEndpoint = getActiveEmwuiEndpoint(settings);
  const normalizedUrl = normalizeEmwuiAutoAddUrl(activeEndpoint?.url || "");
  if (!normalizedUrl.ok) {
    await chrome.runtime.openOptionsPage();
    return {
      ok: false,
      code: "EMWUI_URL_NOT_CONFIGURED",
      message: "EMWUI の URL が未設定です。拡張機能の設定画面を開きましたので、URL を登録してください。",
    };
  }

  const hasPermission = await chrome.permissions.contains({
    origins: [normalizedUrl.originPattern],
  });
  if (!hasPermission) {
    await chrome.runtime.openOptionsPage();
    return {
      ok: false,
      code: "EMWUI_PERMISSION_MISSING",
      message: "EMWUI へのアクセス権限がありません。開いた設定画面で「保存」を押して権限を許可してください。",
    };
  }

  rateLimit.lastOpenRequestAt = now;
  rateLimit.recentRequestIds[payload.requestId] = now;
  await saveRateLimitState(rateLimit);

  const targetUrl = new URL(normalizedUrl.url);
  const targetIsEmwui3 = isEmwui3Url(targetUrl);

  // 「常に新しいタブで開く」が OFF の場合は既存タブを再利用する
  const reusableTab = settings.alwaysOpenNewTab
    ? null
    : await findReusableEmwuiTab(targetUrl, normalizedUrl.originPattern, senderWindowId);

  if (reusableTab && typeof reusableTab.id === "number") {
    const tabId = reusableTab.id;
    const isLoaded = reusableTab.status === "complete";
    const task: PendingAutoReserveTask = {
      createdAt: Date.now(),
      targetOrigin: normalizedUrl.origin,
      reusedTab: isLoaded,
      payload,
      settings,
    };

    await chrome.storage.session.set({
      [pendingKey(tabId)]: task,
    });

    if (typeof reusableTab.windowId === "number") {
      try {
        await chrome.windows.update(reusableTab.windowId, { focused: true });
      } catch {
        // ウィンドウの前面化に失敗してもタブ操作自体は継続する
      }
    }

    if (targetIsEmwui3) {
      let needsHashUpdate = true;
      if (reusableTab.url) {
        try {
          const parsedTab = new URL(reusableTab.url);
          needsHashUpdate =
            parsedTab.hash !== targetUrl.hash || parsedTab.search.length > 0;
        } catch {
          needsHashUpdate = true;
        }
      }

      if (needsHashUpdate) {
        await chrome.tabs.update(tabId, { url: normalizedUrl.url, active: true });
      } else {
        await chrome.tabs.update(tabId, { active: true });
      }

      // EMWUI 3 の読み込み済みタブでは SPA 遷移/同一ハッシュのため onUpdated(complete) が発火しないので即時注入する
      if (isLoaded) {
        await injectAdapterScript(tabId);
      }
    } else {
      // 従来の EMWUI は前回の入力値・完了画面が残っている可能性があるため新規フォームへ遷移または再読み込みする
      if (reusableTab.url === normalizedUrl.url) {
        await chrome.tabs.update(tabId, { active: true });
        await chrome.tabs.reload(tabId);
      } else {
        await chrome.tabs.update(tabId, { url: normalizedUrl.url, active: true });
      }
    }

    return {
      ok: true,
      message: "EDCBの自動予約画面を開きました",
    };
  }

  const createdTab = await chrome.tabs.create({
    url: normalizedUrl.url,
    active: true,
  });

  if (typeof createdTab.id !== "number") {
    return {
      ok: false,
      code: "TAB_CREATE_FAILED",
      message: "EMWUI のタブを開けませんでした。",
    };
  }

  const task: PendingAutoReserveTask = {
    createdAt: Date.now(),
    targetOrigin: normalizedUrl.origin,
    reusedTab: false,
    payload,
    settings,
  };

  await chrome.storage.session.set({
    [pendingKey(createdTab.id)]: task,
  });

  return {
    ok: true,
    message: "EDCBの自動予約画面を開きました",
  };
}

/**
 * 保留中タスクを取得し、直ちにセッションストレージから削除する（ワンショット消費）
 * 送信元 URL が取得できない場合やオリジン不一致の場合は安全側（null）に倒す
 * @param tabId 要求元タブID
 * @param senderUrl 要求元タブのURL
 * @returns 保留タスク、該当なしまたはオリジン不一致の場合は null
 */
async function consumePendingTask(
  tabId: number,
  senderUrl?: string
): Promise<PendingAutoReserveTask | null> {
  const key = pendingKey(tabId);
  const stored = await chrome.storage.session.get(key);
  const task = stored[key] as PendingAutoReserveTask | undefined;
  if (!task) {
    return null;
  }

  await chrome.storage.session.remove(key);

  if (Date.now() - task.createdAt > PENDING_TTL_MS) {
    return null;
  }

  if (!senderUrl) {
    return null;
  }

  try {
    const parsed = new URL(senderUrl);
    if (parsed.origin !== task.targetOrigin) {
      return null;
    }
  } catch {
    return null;
  }

  return task;
}

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status !== "complete") {
    return;
  }

  void (async () => {
    const key = pendingKey(tabId);
    const stored = await chrome.storage.session.get(key);
    const task = stored[key] as PendingAutoReserveTask | undefined;
    if (!task) {
      return;
    }

    if (Date.now() - task.createdAt > PENDING_TTL_MS) {
      await chrome.storage.session.remove(key);
      return;
    }

    if (!tab.url) {
      return;
    }

    let tabOrigin = "";
    try {
      tabOrigin = new URL(tab.url).origin;
    } catch {
      return;
    }

    // 想定した EMWUI オリジンと完全一致する場合のみ自動入力スクリプトを注入する
    if (tabOrigin !== task.targetOrigin) {
      return;
    }

    await injectAdapterScript(tabId);
  })();
});

chrome.tabs.onRemoved.addListener((tabId) => {
  void chrome.storage.session.remove(pendingKey(tabId));
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== "object") {
    return false;
  }
  // 同一拡張機能からのメッセージかつトップレベルフレームからの送信のみ許可する
  if (sender.id && sender.id !== chrome.runtime.id) {
    return false;
  }
  if (typeof sender.frameId === "number" && sender.frameId !== 0) {
    return false;
  }

  const msg = message as Record<string, unknown>;

  if (msg.type === "OPEN_AUTO_RESERVE") {
    const senderUrl = sender.url || sender.tab?.url;
    if (!isAllowedAniTimeSenderUrl(senderUrl)) {
      sendResponse({
        ok: false,
        code: "UNAUTHORIZED_SENDER",
        message: "許可されていない送信元からの自動予約リクエストを拒否しました。",
      });
      return false;
    }
    void (async () => {
      try {
        const result = await handleOpenAutoReserve(msg.payload, sender.tab?.windowId);
        sendResponse(result);
      } catch (error) {
        sendResponse({
          ok: false,
          code: "UNEXPECTED_ERROR",
          message:
            error instanceof Error
              ? error.message
              : "自動予約処理中に予期しないエラーが発生しました。",
        });
      }
    })();
    return true;
  }

  if (msg.type === "GET_PENDING_AUTO_RESERVE") {
    const tabId = sender.tab?.id;
    if (typeof tabId !== "number") {
      sendResponse({ ok: false, task: null });
      return false;
    }
    void (async () => {
      try {
        const task = await consumePendingTask(tabId, sender.url || sender.tab?.url);
        sendResponse({ ok: Boolean(task), task });
      } catch {
        sendResponse({ ok: false, task: null });
      }
    })();
    return true;
  }

  return false;
});

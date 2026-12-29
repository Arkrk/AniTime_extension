/**
 * 拡張機能の Background Service Worker
 * EMWUI タブ起動、ワンショット注入タスク管理、自動入力スクリプトの注入制御を担当する
 */

import {
  PENDING_TTL_MS,
  SESSION_PENDING_PREFIX,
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

let lastOpenRequestAt = 0;
const recentRequestIds = new Map<string, number>();

/**
 * 期限切れの直近リクエスト ID 記録を削除する
 * @param now 現在時刻（ミリ秒）
 */
function pruneRecentRequestIds(now: number): void {
  for (const [id, timestamp] of recentRequestIds.entries()) {
    if (now - timestamp > RECENT_REQUEST_ID_TTL_MS) {
      recentRequestIds.delete(id);
    }
  }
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
 * タブIDに対応する session storage キーを生成する
 * @param tabId タブID
 * @returns ストレージキー文字列
 */
function pendingKey(tabId: number): string {
  return `${SESSION_PENDING_PREFIX}${tabId}`;
}

/**
 * 自動予約リクエストを処理し、EMWUI タブを起動して注入タスクを予約する
 * @param rawPayload アプリ側から届いた生ペイロード
 * @returns 実行結果オブジェクト
 */
async function handleOpenAutoReserve(
  rawPayload: unknown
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
  pruneRecentRequestIds(now);

  // 短時間の連打・重複リクエストを制限し、意図しない大量タブ起動や連続登録を防止する
  if (recentRequestIds.has(payload.requestId) || now - lastOpenRequestAt < MIN_REQUEST_INTERVAL_MS) {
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

  lastOpenRequestAt = now;
  recentRequestIds.set(payload.requestId, now);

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
      await chrome.storage.session.remove(key);
    }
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
    void handleOpenAutoReserve(msg.payload).then(sendResponse);
    return true;
  }

  if (msg.type === "GET_PENDING_AUTO_RESERVE") {
    const tabId = sender.tab?.id;
    if (typeof tabId !== "number") {
      sendResponse({ ok: false, task: null });
      return false;
    }
    void consumePendingTask(tabId, sender.url || sender.tab?.url).then((task) => {
      sendResponse({ ok: Boolean(task), task });
    });
    return true;
  }

  return false;
});

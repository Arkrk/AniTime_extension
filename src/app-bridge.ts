/**
 * AniTime ページ上で動作する Content Script
 * window.postMessage で受け取った自動予約リクエストを検証し、Background Service Worker へ中継する
 */
(() => {
  const BRIDGE_FLAG = "__ANITIME_EDCB_BRIDGE_INSTALLED__";
  const win = window as unknown as Record<string, unknown>;
  if (win[BRIDGE_FLAG]) {
    return;
  }
  win[BRIDGE_FLAG] = true;

  const SOURCE_APP = "anitime-app";
  const SOURCE_EXTENSION = "anitime-edcb-extension";
  const TYPE_OPEN = "ANITIME_EDCB_OPEN_AUTO_RESERVE";
  const TYPE_ACK = "ANITIME_EDCB_ACK";
  const TYPE_ERROR = "ANITIME_EDCB_ERROR";

  /**
   * 本アプリページへ応答メッセージを安全に返送する
   * @param type 応答種別（ACK または ERROR）
   * @param requestId リクエスト照合ID
   * @param message ユーザー向けメッセージ
   * @param code 任意のエラーコード
   */
  function postResponse(
    type: typeof TYPE_ACK | typeof TYPE_ERROR,
    requestId: string,
    message: string,
    code?: string
  ): void {
    window.postMessage(
      {
        source: SOURCE_EXTENSION,
        type,
        requestId,
        code,
        message,
      },
      window.location.origin
    );
  }

  /**
   * ページからの postMessage イベントを検証して Background へ転送する
   * @param event MessageEvent
   */
  async function handleWindowMessage(event: MessageEvent): Promise<void> {
    // 同一ウィンドウかつ同一オリジンからのメッセージのみ受け入れる
    if (event.source !== window || event.origin !== window.location.origin) {
      return;
    }

    const data = event.data as Record<string, unknown> | null;
    if (!data || typeof data !== "object") {
      return;
    }
    if (data.source !== SOURCE_APP || data.type !== TYPE_OPEN) {
      return;
    }

    const payload = data.payload as Record<string, unknown> | null;
    if (!payload || typeof payload !== "object" || typeof payload.requestId !== "string") {
      return;
    }
    const requestId = payload.requestId;

    try {
      const response = (await chrome.runtime.sendMessage({
        type: "OPEN_AUTO_RESERVE",
        payload,
      })) as { ok?: boolean; code?: string; message?: string } | undefined;

      if (response?.ok) {
        postResponse(TYPE_ACK, requestId, response.message || "EDCBの自動予約画面を開きました");
      } else {
        postResponse(
          TYPE_ERROR,
          requestId,
          response?.message || "EDCB自動予約画面の起動に失敗しました。",
          response?.code
        );
      }
    } catch {
      postResponse(
        TYPE_ERROR,
        requestId,
        "拡張機能との通信に失敗しました。ページを再読み込みしてお試しください。",
        "BRIDGE_ERROR"
      );
    }
  }

  window.addEventListener("message", (event) => {
    void handleWindowMessage(event);
  });
})();

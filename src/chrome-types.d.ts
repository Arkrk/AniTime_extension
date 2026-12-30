/**
 * 外部パッケージを増やさずに Manifest V3 拡張機能を型安全に記述するための最小 Chrome API 型定義
 */

declare const __ANITIME_ALLOW_LOCALHOST__: boolean | undefined;

declare namespace chrome {
  namespace runtime {
    interface MessageSender {
      id?: string;
      frameId?: number;
      tab?: tabs.Tab;
      url?: string;
      origin?: string;
    }

    const id: string;
    const lastError: { message?: string } | undefined;

    function sendMessage<T = unknown>(message: unknown): Promise<T>;
    function openOptionsPage(): Promise<void>;
    function getManifest(): { version: string; name?: string };

    const onMessage: {
      addListener(
        callback: (
          message: unknown,
          sender: MessageSender,
          sendResponse: (response?: unknown) => void
        ) => boolean | void
      ): void;
    };

    const onInstalled: {
      addListener(callback: () => void): void;
    };

    const onStartup: {
      addListener(callback: () => void): void;
    };
  }

  namespace storage {
    interface StorageArea {
      get(keys?: string | string[] | Record<string, unknown> | null): Promise<Record<string, unknown>>;
      set(items: Record<string, unknown>): Promise<void>;
      remove(keys: string | string[]): Promise<void>;
    }

    interface StorageChange {
      oldValue?: unknown;
      newValue?: unknown;
    }

    const sync: StorageArea;
    const local: StorageArea;
    const session: StorageArea;

    const onChanged: {
      addListener(
        callback: (
          changes: Record<string, StorageChange>,
          areaName: "sync" | "local" | "session" | "managed"
        ) => void
      ): void;
      removeListener(
        callback: (
          changes: Record<string, StorageChange>,
          areaName: "sync" | "local" | "session" | "managed"
        ) => void
      ): void;
    };
  }

  namespace permissions {
    interface Permissions {
      origins?: string[];
      permissions?: string[];
    }

    function contains(permissions: Permissions): Promise<boolean>;
    function request(permissions: Permissions): Promise<boolean>;
    function remove(permissions: Permissions): Promise<boolean>;
    function getAll(): Promise<Permissions>;
  }

  namespace tabs {
    interface Tab {
      id?: number;
      windowId?: number;
      url?: string;
      status?: string;
      active?: boolean;
    }

    interface TabChangeInfo {
      status?: string;
      url?: string;
    }

    function create(createProperties: { url?: string; active?: boolean }): Promise<Tab>;
    function update(
      tabId: number,
      updateProperties: { url?: string; active?: boolean }
    ): Promise<Tab>;
    function reload(tabId: number): Promise<void>;
    function query(queryInfo: {
      active?: boolean;
      currentWindow?: boolean;
      url?: string | string[];
    }): Promise<Tab[]>;

    const onUpdated: {
      addListener(callback: (tabId: number, changeInfo: TabChangeInfo, tab: Tab) => void): void;
    };

    const onRemoved: {
      addListener(callback: (tabId: number) => void): void;
    };
  }

  namespace windows {
    function update(
      windowId: number,
      updateInfo: { focused?: boolean }
    ): Promise<unknown>;
  }

  namespace scripting {
    interface RegisteredContentScript {
      id: string;
      matches?: string[];
      js?: string[];
      runAt?: "document_start" | "document_end" | "document_idle";
      persistAcrossSessions?: boolean;
    }

    function executeScript(injection: {
      target: { tabId: number };
      files: string[];
    }): Promise<unknown[]>;

    function getRegisteredContentScripts(filter?: { ids?: string[] }): Promise<RegisteredContentScript[]>;
    function registerContentScripts(scripts: RegisteredContentScript[]): Promise<void>;
    function unregisterContentScripts(filter?: { ids?: string[] }): Promise<void>;
  }
}

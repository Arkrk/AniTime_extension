# AniTime EDCB 自動予約連携（Chromium 拡張機能） — Agent Guidelines

このリポジトリは、AniTime から EDCB Material WebUI（**EMWUI 3** および **従来の EMWUI**）のキーワード自動予約フォームを自動入力する Manifest V3 ブラウザ拡張機能です。

## 必須参照スキル

このリポジトリで実装・修正・レビューを行う際は、以下のローカルスキルを必ず参照し、指針に従って作業してください。

1. **Chrome Extensions (Manifest V3)**: `.agents/skills/chrome-extensions/SKILL.md`
   - 関連リファレンス: `.agents/skills/chrome-extensions/references/extensions/` 配下（`permissions.md`, `service-worker.md`, `tab-management.md`, `message-passing.md`, `content-scripts.md`, `popup-ui.md`, `storage.md`, `csp-sandbox.md` 等）
   - 必ず守る主な原則：
     - Manifest V3 API のみ使用（MV2 API・インラインスクリプト・`eval()` 禁止）
     - Service Worker（`src/background.ts`）にグローバル変数の状態を保持しない（一時状態は `chrome.storage.session`、永続設定は `chrome.storage.local` を使用）
     - 非同期処理は `.then()` チェーンではなく `async / await` で統一し、すべての `chrome.*` 呼び出しに適切なエラーハンドリングを行う
     - `chrome.runtime.onMessage` の非同期応答では IIFE + `return true` を使用する
     - 権限は最小権限を維持する（`optional_host_permissions` で登録済み接続先オリジンのみ要求し、不要になった権限は回収する）
     - `chrome.windows.query()` は存在しないため使わず、`getAll` / `getLastFocused` / `getCurrent` / `update` を使用する

2. **Modern Web Guidance**: `.agents/skills/modern-web-guidance/SKILL.md`
   - HTML / CSS / クライアントサイド JS・UI（フォーム、スイッチ、ダイアログ、アクセシビリティ、アニメーション、日付・配列操作、DOM 操作等）を追加・変更する前に、スキルの手順に従ってガイドを検索・取得し、モダン標準と適切なフォールバック方針を適用すること：
     - 検索: `npx -y modern-web-guidance@latest search "<query>" --skill-version 2026_12_03-43a3eefc`
     - 取得: `npx -y modern-web-guidance@latest retrieve "<id>"`
   - ターゲットブラウザは Chromium 120+（`tsconfig.json`: `ES2023`、`build.mjs`: `chrome120`）。`toSorted()`・`Object.hasOwn()`・`TextDecoder`・Shadow DOM・`prefers-reduced-motion`・WCAG 準拠のラベル関連付け（`htmlFor` / `aria-describedby` / 適切なライブリージョン）を優先する。

## プロジェクト固有ルール

- **用語**: 旧版 EMWUI を「EMWUI 2」と呼ばないこと。コード・コメント・UI・ドキュメントでは **「従来の EMWUI」**（または「従来版 EMWUI」）と **「EMWUI 3」** を使用する。
- **JSDoc**: TypeScript のすべての関数に日本語の JSDoc コメントを付与する。
- **セキュリティ**:
  - `innerHTML` / `outerHTML` / `insertAdjacentHTML` / `document.write` / `dangerouslySetInnerHTML` / `alert` / `confirm` / `prompt` を使用しない。
  - 外部ページへ注入する通知 UI は Shadow DOM 内で安全な DOM API（`textContent` / `createElement` / `createElementNS`）のみを用いて構築する。
  - `background.ts` でのメッセージ受信時は送信元 ID・トップレベルフレーム・許可オリジンを厳密に検証し、情報欠落時は fail-close とする。
- **配布とローカル開発の分離**:
  - `npm run build`：開発ビルド（`localhost` / `127.0.0.1` 許可あり）を `dist/` へ出力
  - `npm run build:release`：リリースビルド（`localhost` / `127.0.0.1` を `dist/manifest.json` およびランタイム検証の両方から除外）を `dist/` へ出力
  - `npm run generate-map`：ローカルで `channels/*.tsv` を更新したときのみ実行して `src/generated/anitime-service-map.ts` を再生成（`channels/` は Git 追跡対象外）

## ディレクトリ構成

- `src/app-bridge.ts`: AniTime ページ上で `window.postMessage` を検証・中継する Content Script
- `src/background.ts`: Service Worker（タブ再利用/起動・レート制限・ワンショット注入制御）
- `src/emwui-adapter.ts`: 従来の EMWUI / EMWUI 3 両対応の自動入力＆通知バナー注入スクリプト
- `src/shared.ts`: 設定・ペイロード・マクロ展開・バリデーションの単一ソース
- `src/ui/`: Options 画面（`OptionsApp.tsx`）・Popup 画面（`PopupApp.tsx`）・各 Sheet コンポーネント
- `public/`: `manifest.json`・`options.html`・`popup.html`・`icons/`
- `build.mjs`: esbuild + Tailwind CSS v4 ビルドスクリプト

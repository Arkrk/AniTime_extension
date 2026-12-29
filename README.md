# AniTime EDCB 自動予約連携（Chromium 拡張機能）

[AniTime](https://anitime.arkxv.com/) の番組表から **「EDCBで自動予約」** を選択すると、EDCB Material WebUI（**EMWUI 3** / **従来の EMWUI**）のキーワード自動予約画面を自動で開き、検索条件と録画設定を自動入力するブラウザ拡張機能です。

## 前提条件

- 録画予約ソフトの **EDCB（EpgDataCap_Bon）** および **EDCB Material WebUI（EMWUI）** が導入済みの録画環境が必要です。
- **EMWUI 3**（`/E3/#autoaddepg`）および **従来の EMWUI**（`/EMWUI/autoaddepginfo.html`）に対応しています。

## インストール方法

1. [Releases](https://github.com/Arkrk/AniTime_extension/releases/latest) から最新の zip ファイルをダウンロードして解凍します。
2. Chromium 系ブラウザで拡張機能の管理画面を開きます（Chrome: `chrome://extensions/`、Edge: `edge://extensions/`）。
3. 右上の **「デベロッパー モード」** を ON にします。
4. **「パッケージ化されていない拡張機能を読み込む」** をクリックし、解凍したフォルダ（`manifest.json` が入っているフォルダ）を選択します。

## 初期設定

1. ツールバーの拡張機能アイコンから **「設定画面を開く」** を押します。
2. **EMWUI 接続先** に「EPG自動予約」ページの URL を設定します。
   - EMWUI 3 の例: `https://{tailnet-name}.ts.net:5500/E3/#autoaddepg`
   - 従来の EMWUI の例: `http://192.168.x.x:5510/EMWUI/autoaddepginfo.html`
3. 必要に応じて設定項目をカスタマイズします。
4. **「設定を保存」** をクリックし、表示された権限ダイアログで EMWUI へのアクセスを許可します。

## ビルド

```bash
npm install

# 開発ビルド（localhost / 127.0.0.1 を許可した dist/ を生成）
npm run build

# リリースビルド（localhost / 127.0.0.1 を除外した dist/ を生成）
npm run build:release

# （ローカルで channels/*.tsv を更新した場合のみ）サービス ID マップを再生成
npm run generate-map
```

生成された `dist/` フォルダをブラウザの「パッケージ化されていない拡張機能を読み込む」から直接読み込めます。

## 自動リリース

`public/manifest.json` と `package.json` の `version` を更新して `v*` タグを push すると、`.github/workflows/release.yml` が `npm run build:release` を実行し、配布用 zip を自動で GitHub Releases に公開します。

```bash
git tag v0.1.0
git push origin v0.1.0
```

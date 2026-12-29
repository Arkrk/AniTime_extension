import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionDir = path.resolve(__dirname, "..");
const channelsDir = path.join(extensionDir, "channels");
const outputPath = path.join(extensionDir, "src", "generated", "anitime-service-map.ts");

/**
 * 比較用にラベルを正規化する（NFKC・小文字・空白除去・記号統一）
 * @param {string} value
 * @returns {string}
 */
function normalizeLabel(value) {
  return value
    .normalize("NFKC")
    .replace(/[‐‑‒–—―−－]/g, "-")
    .replace(/[～〜~]/g, "~")
    .replace(/[\s\u3000]+/g, "")
    .toLowerCase();
}

/**
 * TSV ファイルを読み込み、録画対象の通常映像サービス（サービス種別=1, 部分受信=0）を返す
 * @param {string} filename
 * @param {"uhf" | "bs" | "cs" | "premium"} kind
 */
async function loadVideoServices(filename, kind) {
  const raw = await fs.readFile(path.join(channelsDir, filename), "utf-8");
  const lines = raw.trim().split(/\r?\n/);
  const rows = [];
  for (const line of lines.slice(1)) {
    if (!line.trim()) continue;
    const cols = line.split("\t");
    if (cols.length < 10) continue;
    const [serviceName, networkName, nidStr, tsidStr, sidStr, , , , typeStr, partialStr] = cols;
    const nid = Number(nidStr);
    const tsid = Number(tsidStr);
    const sid = Number(sidStr);
    const serviceType = Number(typeStr);
    const partial = Number(partialStr);
    if (serviceType !== 1 || partial !== 0) continue;
    if (!Number.isInteger(nid) || !Number.isInteger(tsid) || !Number.isInteger(sid)) continue;
    rows.push({
      kind,
      serviceName: serviceName.trim(),
      normalizedServiceName: normalizeLabel(serviceName),
      networkName: networkName.trim(),
      normalizedNetworkName: normalizeLabel(networkName),
      nid,
      tsid,
      sid,
      serviceId: `${nid}-${tsid}-${sid}`,
    });
  }
  return rows;
}

/**
 * AniTime 全59チャンネルの厳密な照合ルール（TSV の種別・NID・サービス名・ネットワーク名に基づく）
 * 各ルールは AniTime DB に存在するチャンネルおよび全国 NHK のみを対象とする
 */
const ANITIME_CHANNEL_MATCH_RULES = [
  // --- 関東広域圏 ---
  { name: "TOKYO MX1", match: (r) => r.kind === "uhf" && r.nid === 32391 && r.normalizedServiceName === "tokyomx1" },
  { name: "TOKYO MX2", match: (r) => r.kind === "uhf" && r.nid === 32391 && r.normalizedServiceName === "tokyomx2" },
  { name: "テレビ東京", match: (r) => r.kind === "uhf" && r.nid === 32742 },
  { name: "TBSテレビ", match: (r) => r.kind === "uhf" && r.nid === 32739 },
  { name: "テレビ朝日", match: (r) => r.kind === "uhf" && r.nid === 32741 },
  { name: "日本テレビ", match: (r) => r.kind === "uhf" && r.nid === 32738 },
  { name: "フジテレビ", match: (r) => r.kind === "uhf" && r.nid === 32740 },
  { name: "とちぎテレビ", match: (r) => r.kind === "uhf" && r.nid === 32311 },
  { name: "群馬テレビ", match: (r) => r.kind === "uhf" && r.nid === 32359 },
  { name: "テレビ神奈川", match: (r) => r.kind === "uhf" && r.nid === 32375 },
  { name: "テレビ埼玉", match: (r) => r.kind === "uhf" && r.nid === 32295 },
  { name: "千葉テレビ", match: (r) => r.kind === "uhf" && r.nid === 32327 },

  // --- 全国（全国のNHK総合・NHK Eテレ） ---
  { name: "NHK総合", match: (r) => r.kind === "uhf" && r.normalizedServiceName.startsWith("nhk総合") },
  { name: "NHK Eテレ", match: (r) => r.kind === "uhf" && r.normalizedServiceName.startsWith("nhkeテレ") },

  // --- BS ---
  { name: "BS11", match: (r) => r.kind === "bs" && r.sid === 211 },
  { name: "BS日テレ", match: (r) => r.kind === "bs" && r.tsid === 16592 },
  { name: "BS朝日", match: (r) => r.kind === "bs" && r.tsid === 16400 },
  { name: "BSフジ", match: (r) => r.kind === "bs" && r.tsid === 16593 },
  { name: "BSテレ東", match: (r) => r.kind === "bs" && r.tsid === 16402 },
  { name: "BS-TBS", match: (r) => r.kind === "bs" && r.tsid === 16401 },
  { name: "BS12 トゥエルビ", match: (r) => r.kind === "bs" && r.sid === 222 },
  { name: "BSよしもと", match: (r) => r.kind === "bs" && r.sid === 265 },
  { name: "BS松竹東急", match: (r) => r.kind === "bs" && r.sid === 260 },

  // --- 近畿広域圏 ---
  { name: "サンテレビ", match: (r) => r.kind === "uhf" && r.nid === 32086 },
  { name: "KBS京都", match: (r) => r.kind === "uhf" && r.nid === 32102 },
  { name: "テレビ大阪", match: (r) => r.kind === "uhf" && r.nid === 32118 },
  { name: "MBS", match: (r) => r.kind === "uhf" && r.nid === 32722 },
  { name: "ABCテレビ", match: (r) => r.kind === "uhf" && r.nid === 32723 },
  { name: "読売テレビ", match: (r) => r.kind === "uhf" && r.nid === 32725 },
  { name: "関西テレビ", match: (r) => r.kind === "uhf" && r.nid === 32724 },
  { name: "BBCびわ湖放送", match: (r) => r.kind === "uhf" && r.nid === 32038 },
  { name: "テレビ和歌山", match: (r) => r.kind === "uhf" && r.nid === 32070 },
  { name: "奈良テレビ", match: (r) => r.kind === "uhf" && r.nid === 32054 },

  // --- 中京広域圏 ---
  { name: "テレビ愛知", match: (r) => r.kind === "uhf" && r.nid === 32230 },
  { name: "CBCテレビ", match: (r) => r.kind === "uhf" && r.nid === 32707 },
  { name: "メ～テレ", match: (r) => r.kind === "uhf" && r.nid === 32708 },
  { name: "中京テレビ", match: (r) => r.kind === "uhf" && r.nid === 32709 },
  { name: "東海テレビ", match: (r) => r.kind === "uhf" && r.nid === 32706 },
  { name: "岐阜放送", match: (r) => r.kind === "uhf" && r.nid === 32134 },
  { name: "三重テレビ", match: (r) => r.kind === "uhf" && r.nid === 32150 },

  // --- 専門チャンネル（BS/CS110 および スカパー！プレミアム） ---
  { name: "AT-X", match: (r) => (r.kind === "cs" || r.kind === "premium") && r.normalizedServiceName === "at-x" },
  { name: "アニマックス", match: (r) => (r.kind === "bs" && r.sid === 236) || (r.kind === "premium" && r.normalizedServiceName === "アニマックス") },
  { name: "WOWOWプライム", match: (r) => (r.kind === "bs" && r.sid === 191) || (r.kind === "premium" && r.normalizedServiceName === "wowowプライム") },
  { name: "テレ朝チャンネル1", match: (r) => (r.kind === "cs" || r.kind === "premium") && r.normalizedServiceName === "テレ朝チャンネル1" },
  { name: "チャンネルNECO", match: (r) => (r.kind === "cs" || r.kind === "premium") && r.normalizedServiceName === "映画・chneco" },
  { name: "キッズステーション", match: (r) => (r.kind === "cs" || r.kind === "premium") && r.normalizedServiceName === "キッズステーション" },
  { name: "カートゥーン ネットワーク", match: (r) => (r.kind === "cs" || r.kind === "premium") && r.normalizedServiceName === "カートゥーン" },
  { name: "ファミリー劇場", match: (r) => (r.kind === "cs" || r.kind === "premium") && r.normalizedServiceName === "ファミリー劇場" },
  { name: "ディズニー・チャンネル", match: (r) => (r.kind === "bs" && r.sid === 256) || (r.kind === "premium" && r.normalizedServiceName === "ディズニーch") },

  // --- 北海道 ---
  { name: "テレビ北海道", match: (r) => r.kind === "uhf" && r.nid === 32694 },
  { name: "HBC北海道放送", match: (r) => r.kind === "uhf" && r.nid === 32690 },
  { name: "HTB北海道テレビ", match: (r) => r.kind === "uhf" && r.nid === 32692 },
  { name: "札幌テレビ", match: (r) => r.kind === "uhf" && r.nid === 32691 },
  { name: "北海道文化放送", match: (r) => r.kind === "uhf" && r.nid === 32693 },

  // --- 福岡県 ---
  { name: "TVQ九州放送", match: (r) => r.kind === "uhf" && r.nid === 31877 },
  { name: "RKB毎日放送", match: (r) => r.kind === "uhf" && r.nid === 31875 },
  { name: "KBC九州朝日放送", match: (r) => r.kind === "uhf" && r.nid === 31874 },
  { name: "FBS福岡放送", match: (r) => r.kind === "uhf" && r.nid === 31876 },
  { name: "テレビ西日本", match: (r) => r.kind === "uhf" && r.nid === 31878 },
];

/**
 * 4つのTSVから AniTime 全59チャンネルの確定 NID-TSID-SID マップを生成する
 */
async function main() {
  const [uhf, bs, cs, premium] = await Promise.all([
    loadVideoServices("uhf.tsv", "uhf"),
    loadVideoServices("bs.tsv", "bs"),
    loadVideoServices("cs.tsv", "cs"),
    loadVideoServices("premium-service.tsv", "premium"),
  ]);
  const allServices = [...uhf, ...bs, ...cs, ...premium];

  const entries = {};
  for (const rule of ANITIME_CHANNEL_MATCH_RULES) {
    const matched = allServices.filter(rule.match);
    const standardIds = [];
    const premiumIds = [];
    for (const row of matched) {
      if (row.kind === "premium") {
        if (!premiumIds.includes(row.serviceId)) premiumIds.push(row.serviceId);
      } else {
        if (!standardIds.includes(row.serviceId)) standardIds.push(row.serviceId);
      }
    }
    if (standardIds.length === 0 && premiumIds.length === 0) {
      throw new Error(`No TSV services matched for AniTime channel: ${rule.name}`);
    }
    const key = normalizeLabel(rule.name);
    entries[key] = { standardIds, premiumIds };
  }

  const lines = [
    "/**",
    " * 自動生成ファイル（extension/scripts/generate-anitime-service-map.mjs により生成）",
    " * extension/channels/*.tsv のうち、AniTime マスタ全59チャンネル（全国NHK含む）の",
    " * 通常映像サービス（サービス種別=1・部分受信=0）の NID-TSID-SID マップ",
    " */",
    "",
    "export interface AniTimeServiceIdEntry {",
    "  /** 地デジ・BS・CS110 側の確定 NID-TSID-SID 一覧 */",
    "  standardIds: readonly string[];",
    "  /** スカパー！プレミアムサービス（NID=10）側の確定 NID-TSID-SID 一覧 */",
    "  premiumIds: readonly string[];",
    "}",
    "",
    "export const ANITIME_SERVICE_ID_MAP: Readonly<Record<string, AniTimeServiceIdEntry>> = {",
  ];

  for (const [key, value] of Object.entries(entries)) {
    lines.push(
      `  ${JSON.stringify(key)}: { standardIds: ${JSON.stringify(value.standardIds)}, premiumIds: ${JSON.stringify(value.premiumIds)} },`
    );
  }
  lines.push("};", "");

  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, lines.join("\n"), "utf-8");

  const totalStandard = Object.values(entries).reduce((sum, e) => sum + e.standardIds.length, 0);
  const totalPremium = Object.values(entries).reduce((sum, e) => sum + e.premiumIds.length, 0);
  console.log(
    `Generated ${path.relative(extensionDir, outputPath)}: ${Object.keys(entries).length} AniTime channels (${totalStandard} standard IDs, ${totalPremium} premium IDs)`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

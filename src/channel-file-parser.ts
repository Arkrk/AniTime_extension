/**
 * TVTest（.ch2）および EDCB（ChSet4.txt）のチャンネルスキャン結果パーサー
 * BOM / UTF-16LE / UTF-16BE / UTF-8 / Shift_JIS を自動判別し、映像サービス（NID-TSID-SID）を抽出する
 */
import type { ImportedServiceEntry } from "./shared";

/**
 * チャンネルスキャンファイル1件あたりの最大許可サイズ（5MB）
 */
export const MAX_CHANNEL_FILE_BYTES = 5 * 1024 * 1024;

export type ChannelScanFileFormat = "ch2" | "chset4" | "unknown";

export interface ParseChannelScanResult {
  format: ChannelScanFileFormat;
  services: ImportedServiceEntry[];
}

/**
 * バイナリデータから文字コード（UTF-16LE / UTF-16BE / UTF-8 / Shift_JIS）を自動判別してデコードする
 * @param buffer 読み込んだファイルの ArrayBuffer
 * @returns デコードされた文字列（先頭 BOM 除去済み）
 */
export function decodeChannelFileBuffer(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);

  // UTF-16LE BOM (FF FE)
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder("utf-16le").decode(bytes.subarray(2));
  }

  // UTF-16BE BOM (FE FF)
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder("utf-16be").decode(bytes.subarray(2));
  }

  // UTF-8 BOM (EF BB BF)
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder("utf-8").decode(bytes.subarray(3));
  }

  // BOM 無しの場合は厳格 UTF-8 を試行し、失敗時に Shift_JIS へフォールバックする
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("shift_jis").decode(bytes);
  }
}

/**
 * NID と補助ラベルから表示用のネットワーク種別名を推定する
 * @param nid ネットワーク ID
 * @param fallbackLabel ファイル内の空間名またはネットワーク名
 * @returns 表示用ネットワーク名
 */
export function inferNetworkLabelFromNid(nid: number, fallbackLabel?: string): string {
  if (nid === 4) {
    return "BS";
  }
  if (nid === 6) {
    return "CS1";
  }
  if (nid === 7) {
    return "CS2";
  }
  if (nid === 10) {
    return "スカパー！";
  }
  if (nid >= 30000) {
    return "地デジ";
  }
  const trimmed = fallbackLabel?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : "その他";
}

/**
 * TVTest の .ch2 テキストを解析し、映像サービス（サービスタイプ=1）を抽出する
 * 列順: 名称,チューニング空間,チャンネル,リモコン番号,サービスタイプ,サービスID,ネットワークID,TSID,状態
 * @param text デコード済みテキスト
 * @returns 抽出されたサービス一覧
 */
export function parseCh2Text(text: string): ImportedServiceEntry[] {
  const spaceNames = new Map<number, string>();
  const seen = new Set<string>();
  const services: ImportedServiceEntry[] = [];

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) {
      continue;
    }

    if (line.startsWith(";")) {
      const spaceMatch = line.match(/^;#SPACE\(\s*(\d+)\s*,\s*([^)]+)\s*\)/i);
      if (spaceMatch) {
        spaceNames.set(Number(spaceMatch[1]), spaceMatch[2].trim());
      }
      continue;
    }

    const cols = line.split(",");
    if (cols.length < 8) {
      continue;
    }

    const serviceName = cols[0].trim();
    const spaceIndex = Number(cols[1].trim());
    const serviceType = Number(cols[4].trim());
    const sid = Number(cols[5].trim());
    const nid = Number(cols[6].trim());
    const tsid = Number(cols[7].trim());

    // 通常映像サービス（サービスタイプ = 1）のみ対象とする
    if (
      !serviceName ||
      serviceType !== 1 ||
      !Number.isInteger(nid) ||
      !Number.isInteger(tsid) ||
      !Number.isInteger(sid) ||
      nid < 0 ||
      tsid < 0 ||
      sid < 0
    ) {
      continue;
    }

    const serviceId = `${nid}-${tsid}-${sid}`;
    if (seen.has(serviceId)) {
      continue;
    }
    seen.add(serviceId);

    services.push({
      serviceId,
      serviceName,
      networkName: inferNetworkLabelFromNid(nid, spaceNames.get(spaceIndex)),
      nid,
      tsid,
      sid,
    });
  }

  return services;
}

/**
 * EDCB の ChSet4.txt テキストを解析し、通常映像サービス（サービスタイプ=1・部分受信=0）を抽出する
 * 列順: Ch名\tサービス名\tネットワーク名\tSpace\tCh\tONID\tTSID\tSID\tServiceType\tPartialFlag\tUseViewFlag\tRemoconID
 * @param text デコード済みテキスト
 * @returns 抽出されたサービス一覧
 */
export function parseChSet4Text(text: string): ImportedServiceEntry[] {
  const seen = new Set<string>();
  const services: ImportedServiceEntry[] = [];

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/^\uFEFF/, "").trim();
    if (!line || line.startsWith(";")) {
      continue;
    }

    const cols = line.split("\t");
    if (cols.length < 10) {
      continue;
    }

    const serviceName = cols[1].trim();
    const rawNetworkName = cols[2].trim();
    const nid = Number(cols[5].trim());
    const tsid = Number(cols[6].trim());
    const sid = Number(cols[7].trim());
    const serviceType = Number(cols[8].trim());
    const partialFlag = Number(cols[9].trim());

    // 通常映像サービス（サービスタイプ = 1 かつ 部分受信 = 0）のみ対象とする
    if (
      !serviceName ||
      serviceType !== 1 ||
      partialFlag !== 0 ||
      !Number.isInteger(nid) ||
      !Number.isInteger(tsid) ||
      !Number.isInteger(sid) ||
      nid < 0 ||
      tsid < 0 ||
      sid < 0
    ) {
      continue;
    }

    const serviceId = `${nid}-${tsid}-${sid}`;
    if (seen.has(serviceId)) {
      continue;
    }
    seen.add(serviceId);

    services.push({
      serviceId,
      serviceName,
      networkName: inferNetworkLabelFromNid(nid, rawNetworkName),
      nid,
      tsid,
      sid,
    });
  }

  return services;
}

/**
 * ファイル内容（および拡張子ヒント）から .ch2 / ChSet4.txt を自動判別してパースする
 * @param buffer ファイルの ArrayBuffer
 * @param fileName ファイル名（任意）
 * @returns 判別されたフォーマットとサービス一覧
 */
export function parseChannelScanFile(
  buffer: ArrayBuffer,
  fileName = ""
): ParseChannelScanResult {
  if (buffer.byteLength === 0 || buffer.byteLength > MAX_CHANNEL_FILE_BYTES) {
    return { format: "unknown", services: [] };
  }

  const text = decodeChannelFileBuffer(buffer);
  const lowerName = fileName.toLowerCase();

  // タブ区切り行の有無・拡張子から優先フォーマットを判定する
  const hasTabLines = text.split(/\r?\n/).some((line) => line.split("\t").length >= 10);
  const looksLikeCh2 =
    lowerName.endsWith(".ch2") ||
    text.includes("TVTest") ||
    text.includes(";#SPACE(");

  if (hasTabLines && !looksLikeCh2) {
    const chset4 = parseChSet4Text(text);
    if (chset4.length > 0) {
      return { format: "chset4", services: chset4 };
    }
  }

  if (looksLikeCh2) {
    const ch2 = parseCh2Text(text);
    if (ch2.length > 0) {
      return { format: "ch2", services: ch2 };
    }
  }

  // 自動フォールバック判定
  const chset4Fallback = parseChSet4Text(text);
  if (chset4Fallback.length > 0) {
    return { format: "chset4", services: chset4Fallback };
  }

  const ch2Fallback = parseCh2Text(text);
  if (ch2Fallback.length > 0) {
    return { format: "ch2", services: ch2Fallback };
  }

  return { format: "unknown", services: [] };
}

/**
 * 既存のインポート済みサービス一覧に新しいサービス一覧をマージする（serviceId で重複除去）
 * @param existing 既存サービス一覧
 * @param incoming 新規インポート分
 * @returns マージ後のサービス一覧
 */
export function mergeImportedServices(
  existing: ImportedServiceEntry[],
  incoming: ImportedServiceEntry[]
): ImportedServiceEntry[] {
  const byId = new Map<string, ImportedServiceEntry>();
  for (const item of existing) {
    byId.set(item.serviceId, item);
  }
  for (const item of incoming) {
    byId.set(item.serviceId, item);
  }
  return Array.from(byId.values());
}

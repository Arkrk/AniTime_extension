/**
 * AniTime のチャンネル・エリアマスタ定義（extension/channels.md 準拠）
 * 拡張機能の設定画面で本体アプリと同じエリア別チャンネル選択 UI を提供するために使用する
 */

export interface AniTimeAreaMaster {
  id: number;
  name: string;
  order: number;
}

export interface AniTimeChannelMaster {
  id: number;
  name: string;
  areaId: number;
  order: number;
}

export interface GroupedAniTimeChannels {
  areaId: number;
  areaName: string;
  order: number;
  channels: AniTimeChannelMaster[];
}

export const ANITIME_AREAS: readonly AniTimeAreaMaster[] = [
  { id: 1, name: "関東広域圏", order: 1 },
  { id: 8, name: "全国", order: 2 },
  { id: 4, name: "BS", order: 3 },
  { id: 2, name: "近畿広域圏", order: 4 },
  { id: 3, name: "中京広域圏", order: 5 },
  { id: 5, name: "専門チャンネル", order: 6 },
  { id: 6, name: "北海道", order: 7 },
  { id: 7, name: "福岡県", order: 8 },
];

export const ANITIME_CHANNELS: readonly AniTimeChannelMaster[] = [
  // 関東広域圏 (areaId: 1)
  { id: 2, name: "TOKYO MX1", areaId: 1, order: 1 },
  { id: 4, name: "テレビ東京", areaId: 1, order: 2 },
  { id: 7, name: "TBSテレビ", areaId: 1, order: 3 },
  { id: 9, name: "テレビ朝日", areaId: 1, order: 4 },
  { id: 10, name: "日本テレビ", areaId: 1, order: 5 },
  { id: 11, name: "フジテレビ", areaId: 1, order: 6 },
  { id: 31, name: "とちぎテレビ", areaId: 1, order: 7 },
  { id: 30, name: "群馬テレビ", areaId: 1, order: 8 },
  { id: 27, name: "テレビ神奈川", areaId: 1, order: 9 },
  { id: 28, name: "テレビ埼玉", areaId: 1, order: 10 },
  { id: 29, name: "千葉テレビ", areaId: 1, order: 11 },
  { id: 51, name: "TOKYO MX2", areaId: 1, order: 14 },

  // 全国 (areaId: 8)
  { id: 66, name: "NHK総合", areaId: 8, order: 1 },
  { id: 67, name: "NHK Eテレ", areaId: 8, order: 2 },

  // BS (areaId: 4)
  { id: 3, name: "BS11", areaId: 4, order: 1 },
  { id: 6, name: "BS日テレ", areaId: 4, order: 2 },
  { id: 8, name: "BS朝日", areaId: 4, order: 3 },
  { id: 13, name: "BSフジ", areaId: 4, order: 4 },
  { id: 12, name: "BSテレ東", areaId: 4, order: 5 },
  { id: 21, name: "BS-TBS", areaId: 4, order: 6 },
  { id: 37, name: "BS12 トゥエルビ", areaId: 4, order: 7 },
  { id: 38, name: "BSよしもと", areaId: 4, order: 8 },
  { id: 68, name: "BS松竹東急", areaId: 4, order: 9 },

  // 近畿広域圏 (areaId: 2)
  { id: 17, name: "サンテレビ", areaId: 2, order: 1 },
  { id: 16, name: "KBS京都", areaId: 2, order: 2 },
  { id: 20, name: "テレビ大阪", areaId: 2, order: 3 },
  { id: 14, name: "MBS", areaId: 2, order: 4 },
  { id: 15, name: "ABCテレビ", areaId: 2, order: 5 },
  { id: 19, name: "読売テレビ", areaId: 2, order: 6 },
  { id: 18, name: "関西テレビ", areaId: 2, order: 7 },
  { id: 34, name: "BBCびわ湖放送", areaId: 2, order: 8 },
  { id: 32, name: "テレビ和歌山", areaId: 2, order: 9 },
  { id: 33, name: "奈良テレビ", areaId: 2, order: 10 },

  // 中京広域圏 (areaId: 3)
  { id: 22, name: "テレビ愛知", areaId: 3, order: 1 },
  { id: 23, name: "CBCテレビ", areaId: 3, order: 2 },
  { id: 24, name: "メ～テレ", areaId: 3, order: 3 },
  { id: 25, name: "中京テレビ", areaId: 3, order: 4 },
  { id: 26, name: "東海テレビ", areaId: 3, order: 5 },
  { id: 35, name: "岐阜放送", areaId: 3, order: 6 },
  { id: 36, name: "三重テレビ", areaId: 3, order: 7 },

  // 専門チャンネル (areaId: 5)
  { id: 5, name: "AT-X", areaId: 5, order: 1 },
  { id: 46, name: "アニマックス", areaId: 5, order: 2 },
  { id: 45, name: "WOWOWプライム", areaId: 5, order: 3 },
  { id: 47, name: "テレ朝チャンネル1", areaId: 5, order: 4 },
  { id: 48, name: "チャンネルNECO", areaId: 5, order: 5 },
  { id: 49, name: "キッズステーション", areaId: 5, order: 6 },
  { id: 50, name: "カートゥーン ネットワーク", areaId: 5, order: 7 },
  { id: 69, name: "ファミリー劇場", areaId: 5, order: 8 },
  { id: 70, name: "ディズニー・チャンネル", areaId: 5, order: 9 },

  // 北海道 (areaId: 6)
  { id: 52, name: "テレビ北海道", areaId: 6, order: 1 },
  { id: 53, name: "HBC北海道放送", areaId: 6, order: 2 },
  { id: 54, name: "HTB北海道テレビ", areaId: 6, order: 3 },
  { id: 55, name: "札幌テレビ", areaId: 6, order: 4 },
  { id: 56, name: "北海道文化放送", areaId: 6, order: 5 },

  // 福岡県 (areaId: 7)
  { id: 59, name: "TVQ九州放送", areaId: 7, order: 1 },
  { id: 60, name: "RKB毎日放送", areaId: 7, order: 2 },
  { id: 61, name: "KBC九州朝日放送", areaId: 7, order: 3 },
  { id: 62, name: "FBS福岡放送", areaId: 7, order: 4 },
  { id: 63, name: "テレビ西日本", areaId: 7, order: 5 },
];

/**
 * AniTime のチャンネルマスタをエリアの order 順・チャンネルの order 順でグルーピングして返す
 * @returns エリア別に整理されたチャンネル一覧
 */
export function getGroupedAniTimeChannels(): GroupedAniTimeChannels[] {
  const areaMap = new Map<number, AniTimeAreaMaster>();
  for (const area of ANITIME_AREAS) {
    areaMap.set(area.id, area);
  }

  const groups = new Map<number, GroupedAniTimeChannels>();
  for (const channel of ANITIME_CHANNELS) {
    const area = areaMap.get(channel.areaId);
    const areaName = area?.name ?? "その他";
    const areaOrder = area?.order ?? 9999;

    let group = groups.get(channel.areaId);
    if (!group) {
      group = {
        areaId: channel.areaId,
        areaName,
        order: areaOrder,
        channels: [],
      };
      groups.set(channel.areaId, group);
    }
    group.channels.push(channel);
  }

  return Array.from(groups.values())
    .map((group) => ({
      ...group,
      channels: group.channels.toSorted((a, b) => a.order - b.order),
    }))
    .toSorted((a, b) => a.order - b.order);
}

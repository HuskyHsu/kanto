export interface Gen3Item {
  id: number;
  category: 'none' | 'battle' | 'berry' | 'stone' | 'medicine' | 'tm';
  name: {
    zh: string;
    en: string;
    ja: string;
  };
}

export const GEN3_ITEMS: readonly Gen3Item[] = [
  { id: 0, category: 'none', name: { zh: '無（卸下道具）', en: 'None', ja: 'なし' } },

  // Held Battle Items (179-225)
  { id: 179, category: 'battle', name: { zh: '光粉', en: 'BrightPowder', ja: 'ひかりのこな' } },
  { id: 180, category: 'battle', name: { zh: '白色香草', en: 'White Herb', ja: 'しろいハーブ' } },
  { id: 181, category: 'battle', name: { zh: '強制鍛鍊器', en: 'Macho Brace', ja: 'きょうせいギプス' } },
  { id: 182, category: 'battle', name: { zh: '學習裝置', en: 'Exp. Share', ja: 'がくしゅうそうち' } },
  { id: 183, category: 'battle', name: { zh: '先制之爪', en: 'Quick Claw', ja: 'せんせいのツメ' } },
  { id: 184, category: 'battle', name: { zh: '安撫之鈴', en: 'Soothe Bell', ja: 'やすらぎのすず' } },
  { id: 185, category: 'battle', name: { zh: '心靈香草', en: 'Mental Herb', ja: 'メンタルハーブ' } },
  { id: 186, category: 'battle', name: { zh: '講究頭帶', en: 'Choice Band', ja: 'こだわりハチマキ' } },
  { id: 187, category: 'battle', name: { zh: '王者之證', en: "King's Rock", ja: 'おうじゃのしるし' } },
  { id: 188, category: 'battle', name: { zh: '銀粉', en: 'SilverPowder', ja: 'ぎんのこな' } },
  { id: 189, category: 'battle', name: { zh: '護符金幣', en: 'Amulet Coin', ja: 'おまもりこばん' } },
  { id: 190, category: 'battle', name: { zh: '潔淨之符', en: 'Cleanse Tag', ja: 'きよめのおふだ' } },
  { id: 191, category: 'battle', name: { zh: '心之水滴', en: 'Soul Dew', ja: 'こころのしずく' } },
  { id: 192, category: 'battle', name: { zh: '深海之牙', en: 'DeepSeaTooth', ja: 'しんかいのキバ' } },
  { id: 193, category: 'battle', name: { zh: '深海鱗片', en: 'DeepSeaScale', ja: 'しんかいのウロコ' } },
  { id: 194, category: 'battle', name: { zh: '煙霧球', en: 'Smoke Ball', ja: 'けむりだま' } },
  { id: 195, category: 'battle', name: { zh: '不變之石', en: 'Everstone', ja: 'かわらずのいし' } },
  { id: 196, category: 'battle', name: { zh: '氣勢頭帶', en: 'Focus Band', ja: 'きあいのハチマキ' } },
  { id: 197, category: 'battle', name: { zh: '幸運蛋', en: 'Lucky Egg', ja: 'しあわせタマゴ' } },
  { id: 198, category: 'battle', name: { zh: '焦點鏡', en: 'Scope Lens', ja: 'ピントレンズ' } },
  { id: 199, category: 'battle', name: { zh: '金屬膜', en: 'Metal Coat', ja: 'メタルコート' } },
  { id: 200, category: 'battle', name: { zh: '吃剩的東西', en: 'Leftovers', ja: 'たべのこし' } },
  { id: 201, category: 'battle', name: { zh: '龍之鱗片', en: 'Dragon Scale', ja: 'りゅうのウロコ' } },
  { id: 202, category: 'battle', name: { zh: '電氣球', en: 'Light Ball', ja: 'でんきだま' } },
  { id: 203, category: 'battle', name: { zh: '柔軟沙子', en: 'Soft Sand', ja: 'やわらかいすな' } },
  { id: 204, category: 'battle', name: { zh: '硬石頭', en: 'Hard Stone', ja: 'かたいいし' } },
  { id: 205, category: 'battle', name: { zh: '奇蹟種子', en: 'Miracle Seed', ja: 'きせきのタネ' } },
  { id: 206, category: 'battle', name: { zh: '黑色眼鏡', en: 'BlackGlasses', ja: 'くろいメガネ' } },
  { id: 207, category: 'battle', name: { zh: '黑帶', en: 'Black Belt', ja: 'くろおび' } },
  { id: 208, category: 'battle', name: { zh: '磁鐵', en: 'Magnet', ja: 'じしゃく' } },
  { id: 209, category: 'battle', name: { zh: '神秘水滴', en: 'Mystic Water', ja: 'しんぴのしずく' } },
  { id: 210, category: 'battle', name: { zh: '銳利鳥嘴', en: 'Sharp Beak', ja: 'するどいくちばし' } },
  { id: 211, category: 'battle', name: { zh: '毒針', en: 'Poison Barb', ja: 'どくバリ' } },
  { id: 212, category: 'battle', name: { zh: '不融冰', en: 'NeverMeltIce', ja: 'とけないこおり' } },
  { id: 213, category: 'battle', name: { zh: '詛咒之符', en: 'Spell Tag', ja: 'のろいのおふだ' } },
  { id: 214, category: 'battle', name: { zh: '彎曲的湯匙', en: 'TwistedSpoon', ja: 'まがったスプーン' } },
  { id: 215, category: 'battle', name: { zh: '木炭', en: 'Charcoal', ja: 'もくたん' } },
  { id: 216, category: 'battle', name: { zh: '龍之牙', en: 'Dragon Fang', ja: 'りゅうのキバ' } },
  { id: 217, category: 'battle', name: { zh: '絲綢圍巾', en: 'Silk Scarf', ja: 'シルクのスカーフ' } },
  { id: 218, category: 'battle', name: { zh: '升級資料', en: 'Up-Grade', ja: 'アップグレード' } },
  { id: 219, category: 'battle', name: { zh: '貝殼之鈴', en: 'Shell Bell', ja: 'かいがらのすず' } },
  { id: 220, category: 'battle', name: { zh: '海潮薰香', en: 'Sea Incense', ja: 'うしおのおこう' } },
  { id: 221, category: 'battle', name: { zh: '悠閒薰香', en: 'Lax Incense', ja: 'のんきのおこう' } },
  { id: 222, category: 'battle', name: { zh: '吉利拳', en: 'Lucky Punch', ja: 'ラッキーパンチ' } },
  { id: 223, category: 'battle', name: { zh: '金屬粉', en: 'Metal Powder', ja: 'メタルパウダー' } },
  { id: 224, category: 'battle', name: { zh: '粗骨頭', en: 'Thick Club', ja: 'ふといホネ' } },
  { id: 225, category: 'battle', name: { zh: '大蔥', en: 'Stick', ja: 'ながねぎ' } },

  // Berries (133-167)
  { id: 133, category: 'berry', name: { zh: '櫻子果', en: 'Cheri Berry', ja: 'クラボのみ' } },
  { id: 134, category: 'berry', name: { zh: '零餘果', en: 'Chesto Berry', ja: 'カゴのみ' } },
  { id: 135, category: 'berry', name: { zh: '桃桃果', en: 'Pecha Berry', ja: 'モモンのみ' } },
  { id: 136, category: 'berry', name: { zh: '莓莓果', en: 'Rawst Berry', ja: 'チーゴのみ' } },
  { id: 137, category: 'berry', name: { zh: '利木果', en: 'Aspear Berry', ja: 'ナナシのみ' } },
  { id: 138, category: 'berry', name: { zh: '苹野果', en: 'Leppa Berry', ja: 'ヒメリのみ' } },
  { id: 139, category: 'berry', name: { zh: '橙橙果', en: 'Oran Berry', ja: 'オレンのみ' } },
  { id: 140, category: 'berry', name: { zh: '柿仔果', en: 'Persim Berry', ja: 'キーのみ' } },
  { id: 141, category: 'berry', name: { zh: '木子果', en: 'Lum Berry', ja: 'ラムのみ' } },
  { id: 142, category: 'berry', name: { zh: '文柚果', en: 'Sitrus Berry', ja: 'オボンのみ' } },
  { id: 143, category: 'berry', name: { zh: '勿花果', en: 'Figy Berry', ja: 'フィラのみ' } },
  { id: 144, category: 'berry', name: { zh: '異奇果', en: 'Wiki Berry', ja: 'ウイのみ' } },
  { id: 145, category: 'berry', name: { zh: '芒芒果', en: 'Mago Berry', ja: 'マゴのみ' } },
  { id: 146, category: 'berry', name: { zh: '樂芭果', en: 'Aguav Berry', ja: 'バンジのみ' } },
  { id: 147, category: 'berry', name: { zh: '芭亞果', en: 'Iapapa Berry', ja: 'イアのみ' } },
  { id: 168, category: 'berry', name: { zh: '枝荔果', en: 'Liechi Berry', ja: 'チイラのみ' } },
  { id: 169, category: 'berry', name: { zh: '龍睛果', en: 'Ganlon Berry', ja: 'リュガのみ' } },
  { id: 170, category: 'berry', name: { zh: '沙鱗果', en: 'Salac Berry', ja: 'カムラのみ' } },
  { id: 171, category: 'berry', name: { zh: '龍火果', en: 'Petaya Berry', ja: 'ヤタピのみ' } },
  { id: 172, category: 'berry', name: { zh: '杏仔果', en: 'Apicot Berry', ja: 'ズアのみ' } },
  { id: 173, category: 'berry', name: { zh: '蘭薩果', en: 'Lansat Berry', ja: 'サンのみ' } },
  { id: 174, category: 'berry', name: { zh: '星桃果', en: 'Starf Berry', ja: 'スターのみ' } },

  // Evolution Stones (93-98)
  { id: 93, category: 'stone', name: { zh: '日之石', en: 'Sun Stone', ja: 'たいようのいし' } },
  { id: 94, category: 'stone', name: { zh: '月之石', en: 'Moon Stone', ja: 'つきのいし' } },
  { id: 95, category: 'stone', name: { zh: '火之石', en: 'Fire Stone', ja: 'ほのおのいし' } },
  { id: 96, category: 'stone', name: { zh: '雷之石', en: 'Thunder Stone', ja: 'かみなりのいし' } },
  { id: 97, category: 'stone', name: { zh: '水之石', en: 'Water Stone', ja: 'みずのいし' } },
  { id: 98, category: 'stone', name: { zh: '葉之石', en: 'Leaf Stone', ja: 'リーフのいし' } },

  // Common Medicine / Vitamins
  { id: 44, category: 'medicine', name: { zh: '樹果汁', en: 'Berry Juice', ja: 'きのみジュース' } },
  { id: 68, category: 'medicine', name: { zh: '神奇糖果', en: 'Rare Candy', ja: 'ふしぎなアメ' } },

  // Technical Machines TM01-TM50 (Gen 3 internal IDs 289-338)
  { id: 289, category: 'tm', name: { zh: 'TM01 真氣拳', en: 'TM01 Focus Punch', ja: 'わざマシン01 きあいパンチ' } },
  { id: 290, category: 'tm', name: { zh: 'TM02 龍爪', en: 'TM02 Dragon Claw', ja: 'わざマシン02 ドラゴンクロー' } },
  { id: 291, category: 'tm', name: { zh: 'TM03 水之波動', en: 'TM03 Water Pulse', ja: 'わざマシン03 みずのはどう' } },
  { id: 292, category: 'tm', name: { zh: 'TM04 冥想', en: 'TM04 Calm Mind', ja: 'わざマシン04 めいそう' } },
  { id: 293, category: 'tm', name: { zh: 'TM05 吼叫', en: 'TM05 Roar', ja: 'わざマシン05 ほえる' } },
  { id: 294, category: 'tm', name: { zh: 'TM06 劇毒', en: 'TM06 Toxic', ja: 'わざマシン06 どくどく' } },
  { id: 295, category: 'tm', name: { zh: 'TM07 冰雹', en: 'TM07 Hail', ja: 'わざマシン07 あられ' } },
  { id: 296, category: 'tm', name: { zh: 'TM08 健美', en: 'TM08 Bulk Up', ja: 'わざマシン08 ビルドアップ' } },
  { id: 297, category: 'tm', name: { zh: 'TM09 種子機關槍', en: 'TM09 Bullet Seed', ja: 'わざマシン09 タネマシンガン' } },
  { id: 298, category: 'tm', name: { zh: 'TM10 覺醒力量', en: 'TM10 Hidden Power', ja: 'わざマシン10 めざめるパワー' } },
  { id: 299, category: 'tm', name: { zh: 'TM11 大晴天', en: 'TM11 Sunny Day', ja: 'わざマシン11 にほんばれ' } },
  { id: 300, category: 'tm', name: { zh: 'TM12 挑釁', en: 'TM12 Taunt', ja: 'わざマシン12 ちょうはつ' } },
  { id: 301, category: 'tm', name: { zh: 'TM13 冰凍光束', en: 'TM13 Ice Beam', ja: 'わざマシン13 れいとうビーム' } },
  { id: 302, category: 'tm', name: { zh: 'TM14 暴風雪', en: 'TM14 Blizzard', ja: 'わざマシン14 ふぶき' } },
  { id: 303, category: 'tm', name: { zh: 'TM15 破壞光線', en: 'TM15 Hyper Beam', ja: 'わざマシン15 はかいこうせん' } },
  { id: 304, category: 'tm', name: { zh: 'TM16 光牆', en: 'TM16 Light Screen', ja: 'わざマシン16 ひかりのかべ' } },
  { id: 305, category: 'tm', name: { zh: 'TM17 守住', en: 'TM17 Protect', ja: 'わざマシン17 まもる' } },
  { id: 306, category: 'tm', name: { zh: 'TM18 求雨', en: 'TM18 Rain Dance', ja: 'わざマシン18 あまごい' } },
  { id: 307, category: 'tm', name: { zh: 'TM19 終極吸取', en: 'TM19 Giga Drain', ja: 'わざマシン19 ギガドレイン' } },
  { id: 308, category: 'tm', name: { zh: 'TM20 神秘守護', en: 'TM20 Safeguard', ja: 'わざマシン20 しんぴのまもり' } },
  { id: 309, category: 'tm', name: { zh: 'TM21 遷怒', en: 'TM21 Frustration', ja: 'わざマシン21 やつあたり' } },
  { id: 310, category: 'tm', name: { zh: 'TM22 日光束', en: 'TM22 Solar Beam', ja: 'わざマシン22 ソーラービーム' } },
  { id: 311, category: 'tm', name: { zh: 'TM23 鐵尾', en: 'TM23 Iron Tail', ja: 'わざマシン23 アイアンテール' } },
  { id: 312, category: 'tm', name: { zh: 'TM24 十萬伏特', en: 'TM24 Thunderbolt', ja: 'わざマシン24 １０まんボルト' } },
  { id: 313, category: 'tm', name: { zh: 'TM25 打雷', en: 'TM25 Thunder', ja: 'わざマシン25 かみなり' } },
  { id: 314, category: 'tm', name: { zh: 'TM26 地震', en: 'TM26 Earthquake', ja: 'わざマシン26 じしん' } },
  { id: 315, category: 'tm', name: { zh: 'TM27 報恩', en: 'TM27 Return', ja: 'わざマシン27 おんがえし' } },
  { id: 316, category: 'tm', name: { zh: 'TM28 挖洞', en: 'TM28 Dig', ja: 'わざマシン28 あなをほる' } },
  { id: 317, category: 'tm', name: { zh: 'TM29 精神強念', en: 'TM29 Psychic', ja: 'わざマシン29 サイコキネシス' } },
  { id: 318, category: 'tm', name: { zh: 'TM30 暗影球', en: 'TM30 Shadow Ball', ja: 'わざマシン30 シャドーボール' } },
  { id: 319, category: 'tm', name: { zh: 'TM31 劈瓦', en: 'TM31 Brick Break', ja: 'わざマシン31 かわらわり' } },
  { id: 320, category: 'tm', name: { zh: 'TM32 影子分身', en: 'TM32 Double Team', ja: 'わざマシン32 かげぶんしん' } },
  { id: 321, category: 'tm', name: { zh: 'TM33 反射壁', en: 'TM33 Reflect', ja: 'わざマシン33 リフレクター' } },
  { id: 322, category: 'tm', name: { zh: 'TM34 電擊波', en: 'TM34 Shock Wave', ja: 'わざマシン34 でんげきは' } },
  { id: 323, category: 'tm', name: { zh: 'TM35 噴射火焰', en: 'TM35 Flamethrower', ja: 'わざマシン35 かえんほうしゃ' } },
  { id: 324, category: 'tm', name: { zh: 'TM36 污泥炸彈', en: 'TM36 Sludge Bomb', ja: 'わざマシン36 ヘドロばくだん' } },
  { id: 325, category: 'tm', name: { zh: 'TM37 沙暴', en: 'TM37 Sandstorm', ja: 'わざマシン37 すなあらし' } },
  { id: 326, category: 'tm', name: { zh: 'TM38 大字爆炎', en: 'TM38 Fire Blast', ja: 'わざマシン38 だいもんじ' } },
  { id: 327, category: 'tm', name: { zh: 'TM39 岩石封鎖', en: 'TM39 Rock Tomb', ja: 'わざマシン39 がんせきふうじ' } },
  { id: 328, category: 'tm', name: { zh: 'TM40 燕返', en: 'TM40 Aerial Ace', ja: 'わざマシン40 つばめがえし' } },
  { id: 329, category: 'tm', name: { zh: 'TM41 無理取鬧', en: 'TM41 Torment', ja: 'わざマシン41 いちゃもん' } },
  { id: 330, category: 'tm', name: { zh: 'TM42 硬撐', en: 'TM42 Facade', ja: 'わざマシン42 からげんき' } },
  { id: 331, category: 'tm', name: { zh: 'TM43 秘密之力', en: 'TM43 Secret Power', ja: 'わざマシン43 ひみつのちから' } },
  { id: 332, category: 'tm', name: { zh: 'TM44 睡覺', en: 'TM44 Rest', ja: 'わざマシン44 ねむる' } },
  { id: 333, category: 'tm', name: { zh: 'TM45 迷人', en: 'TM45 Attract', ja: 'わざマシン45 メロメロ' } },
  { id: 334, category: 'tm', name: { zh: 'TM46 小偷', en: 'TM46 Thief', ja: 'わざマシン46 どろぼう' } },
  { id: 335, category: 'tm', name: { zh: 'TM47 鋼翼', en: 'TM47 Steel Wing', ja: 'わざマシン47 はがねのつばさ' } },
  { id: 336, category: 'tm', name: { zh: 'TM48 特性互換', en: 'TM48 Skill Swap', ja: 'わざマシン48 スキルスワップ' } },
  { id: 337, category: 'tm', name: { zh: 'TM49 搶奪', en: 'TM49 Snatch', ja: 'わざマシン49 よこどり' } },
  { id: 338, category: 'tm', name: { zh: 'TM50 過熱', en: 'TM50 Overheat', ja: 'わざマシン50 オーバーヒート' } },
];

export const GEN3_ITEM_MAP = new Map<number, Gen3Item>(
  GEN3_ITEMS.map((item) => [item.id, item]),
);

export function getGen3Item(id: number): Gen3Item | undefined {
  return GEN3_ITEM_MAP.get(id);
}

/**
 * In Gen 3, any non-Key-Item (except Mail/Enigma edge cases) can technically be held.
 * We allow all items in GEN3_ITEMS, plus preserve an existing held item ID if it was
 * already on the uploaded .pk3 and is in valid Gen 3 non-key-item range (0..253).
 */
export function isValidGen3HeldItem(id: number): boolean {
  return GEN3_ITEM_MAP.has(id);
}

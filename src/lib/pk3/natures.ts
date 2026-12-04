export interface NatureInfo {
  zh: string;
  en: string;
  ja: string;
  up?: 'atk' | 'def' | 'spe' | 'spa' | 'spd';
  down?: 'atk' | 'def' | 'spe' | 'spa' | 'spd';
}

export const GEN3_NATURES: readonly NatureInfo[] = [
  { zh: '勤奮', en: 'Hardy', ja: 'がんばりや' },
  { zh: '怕寂寞', en: 'Lonely', ja: 'さみしがり', up: 'atk', down: 'def' },
  { zh: '勇敢', en: 'Brave', ja: 'ゆうかん', up: 'atk', down: 'spe' },
  { zh: '固執', en: 'Adamant', ja: 'いじっぱり', up: 'atk', down: 'spa' },
  { zh: '頑皮', en: 'Naughty', ja: 'やんちゃ', up: 'atk', down: 'spd' },
  { zh: '大膽', en: 'Bold', ja: 'ずぶとい', up: 'def', down: 'atk' },
  { zh: '坦率', en: 'Docile', ja: 'すなお' },
  { zh: '悠閒', en: 'Relaxed', ja: 'のんき', up: 'def', down: 'spe' },
  { zh: '淘氣', en: 'Impish', ja: 'わんぱく', up: 'def', down: 'spa' },
  { zh: '樂天', en: 'Lax', ja: 'のうてんき', up: 'def', down: 'spd' },
  { zh: '膽小', en: 'Timid', ja: 'おくびょう', up: 'spe', down: 'atk' },
  { zh: '急躁', en: 'Hasty', ja: 'せっかち', up: 'spe', down: 'def' },
  { zh: '認真', en: 'Serious', ja: 'まじめ' },
  { zh: '爽朗', en: 'Jolly', ja: 'ようき', up: 'spe', down: 'spa' },
  { zh: '天真', en: 'Naive', ja: 'むじゃき', up: 'spe', down: 'spd' },
  { zh: '內斂', en: 'Modest', ja: 'ひかえめ', up: 'spa', down: 'atk' },
  { zh: '慢吞吞', en: 'Mild', ja: 'おっとり', up: 'spa', down: 'def' },
  { zh: '冷靜', en: 'Quiet', ja: 'れいせい', up: 'spa', down: 'spe' },
  { zh: '害羞', en: 'Bashful', ja: 'てれや' },
  { zh: '馬虎', en: 'Rash', ja: 'うっかりや', up: 'spa', down: 'spd' },
  { zh: '溫和', en: 'Calm', ja: 'おだやか', up: 'spd', down: 'atk' },
  { zh: '溫順', en: 'Gentle', ja: 'おとなしい', up: 'spd', down: 'def' },
  { zh: '自大', en: 'Sassy', ja: 'なまいき', up: 'spd', down: 'spe' },
  { zh: '慎重', en: 'Careful', ja: 'しんちょう', up: 'spd', down: 'spa' },
  { zh: '浮躁', en: 'Quirky', ja: 'きまぐれ' },
];

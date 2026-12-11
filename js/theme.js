// 顏色、字形、屬性符號。畫面只吃這裡的色票。

export const FONT = '"PingFang TC", "Noto Sans TC", "Microsoft JhengHei", "Segoe UI", sans-serif';

export const INK = {
  text: '#f4f1ea',
  muted: '#9aa3b2',
  dim: '#6d7686',
  danger: '#e07a7a',
  heal: '#b6ffd6',
  shield: '#b9dcff',
};

export const ATTRS = {
  red: { id: 'red', label: '火', role: '攻擊', symbol: '攻', hex: 0xe23d3d },
  blue: { id: 'blue', label: '水', role: '防禦', symbol: '防', hex: 0x3a7de0 },
  green: { id: 'green', label: '木', role: '回復', symbol: '回', hex: 0x2fbf71 },
  yellow: { id: 'yellow', label: '光', role: '特殊', symbol: '特', hex: 0xf5c518 },
  purple: { id: 'purple', label: '闇', role: '特殊', symbol: '暗', hex: 0xa05cff },
};

export const COLOR_IDS = Object.keys(ATTRS);

export const RARITY_COLOR = {
  N: '#b7bec9',
  R: '#7ec8ff',
  SR: '#d39bff',
  SSR: '#ffc14a',
  UR: '#ff8a3d',
  LR: '#5ee0ff',
};

export const RARITY_HEX = {
  N: 0xb7bec9,
  R: 0x7ec8ff,
  SR: 0xd39bff,
  SSR: 0xffc14a,
  UR: 0xff8a3d,
  LR: 0x5ee0ff,
};

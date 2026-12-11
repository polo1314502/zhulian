// 想改規則時，先看這個檔。存檔後重新整理頁面即可。

// 只有這些 Google 帳號可以進入。比對時不分大小寫。
export const ALLOWED_EMAILS = ['polo1314502@gmail.com'];

// Google Cloud「網頁應用程式」用戶端 ID。這是公開值，不要把用戶端密鑰放進這個網站。
// 已授權的 JavaScript 來源要包含實際網址，例如 http://localhost:8080 與部署後的 https 來源。
export const GOOGLE_CLIENT_ID = '758009150700-ugo99j89t1qqn46c9atlnt9pp7hudues.apps.googleusercontent.com';

export const GAME_VERSION = '1.0.0';
export const GAME_W = 390;
export const GAME_H = 844;

// 每回合可拖曳的秒數。設為 0 表示不限時，放開且有交換才結算。
export const MOVE_SECONDS = 10;

export const START_TICKETS = 8;
// 每個篇章固定四戰。打完第 4 戰後這篇從頭再來，其他篇不動。
export const CHAPTER_FIGHTS = 4;

// 稀有度機率，請維持合計 100。由稀有到常見檢查，沒列到的比例算進 R。
export const GACHA_RATES = { LR: 6, UR: 40, SSR: 24, SR: 18, R: 12 };

// 抽到已有的卡時，不新增一張，改依模板攻擊力加成。稀有度愈高，加成愈多。
export const DUPE_ATK = { N: 0.04, R: 0.06, SR: 0.1, SSR: 0.15, UR: 0.22, LR: 0.32 };

export function rateLabel() {
  const rates = GACHA_RATES;
  return `R${rates.R}%  SR${rates.SR}%  SSR${rates.SSR}%  UR${rates.UR}%  LR${rates.LR}%`;
}

// 打贏各篇第 4 戰（頭目，含之後的＋1）時多給 1 張抽卡券。
export function ticketReward(stage) {
  const safe = Math.max(1, Math.floor(Number(stage) || 1));
  return 1 + (safe % CHAPTER_FIGHTS === 0 ? 1 : 0);
}

export const STAGE = {
  hpStep: 0.16,
  atkStep: 0.055,
};

// 戰鬥數字。調高 orbFactor 會讓每一消都更痛。
export const COMBAT = {
  orbFactor: 0.45,
  extraOrbBonus: 0.15,
  comboStep: 0.25,
  groupStep: 0.1,
  greenHealRatio: 0.7,
  greenDamageRatio: 0.45,
  blueShieldRatio: 0.35,
  yellowDamageRatio: 1.25,
  purpleDamageRatio: 1.1,
  advantage: 1.5,
  disadvantage: 0.75,
  neutralFallbackAtk: 28,
  baseHp: 860,
  blueHpRatio: 0.9,
  otherHpRatio: 0.22,
};

// 第 superTurn 回合起可放必殺，第 ultraTurn 回合起可放超必殺。每名角色各一次。
// 傷害 = 攻擊 × 倍率 × 屬性克制；攻擊被動會再乘上去。
export const SPECIAL = {
  superTurn: 3,
  ultraTurn: 5,
  superRatio: 2.2,
  ultraRatio: 3.8,
};

export function boardSpec(key) {
  if (key === '7x6') return { cols: 7, rows: 6, label: '7×6' };
  return { cols: 6, rows: 5, label: '6×5' };
}

// 角色模板與抽卡。卡池依篇章分開，技能種類：atk、heal、shield、combo、first。
import { DUPE_ATK, GACHA_RATES } from '../config.js';
import { CARDS } from './cards.js';

export const SAGAS = [
  { id: 'saiyan', name: '賽亞人篇', blurb: '拉帝茲、那巴與貝吉塔' },
  { id: 'namek', name: '那美克星篇', blurb: '基紐特戰隊與弗利沙' },
  { id: 'cell', name: '人造人沙魯篇', blurb: '人造人與沙魯' },
  { id: 'buu', name: '魔人布歐篇', blurb: '魔人布歐與融合' },
];

export const SAGA_IDS = SAGAS.map((saga) => saga.id);

// 開局三張 N。不進卡池，抽卡仍可能另抽到同名的高稀有度卡。
export const STARTERS = [
  {
    id: 'n-krillin',
    name: '克林',
    attr: 'yellow',
    atk: 78,
    rarity: 'N',
    skillType: 'atk',
    skillValue: 0.08,
    skill: '光彈：光珠傷害 +8%。',
    super: '擴散能量波',
    ultra: '',
    saga: 'saiyan',
    card: 'art/1019530-card.png',
    icon: 'art/1019530-icon.png',
  },
  {
    id: 'n-piccolo',
    name: '比克',
    attr: 'purple',
    atk: 78,
    rarity: 'N',
    skillType: 'atk',
    skillValue: 0.08,
    skill: '暗擊：闇珠傷害 +8%。',
    super: '地獄地帶手榴彈',
    ultra: '',
    saga: 'saiyan',
    card: 'art/1009230-card.png',
    icon: 'art/1009230-icon.png',
  },
  {
    id: 'n-tien',
    name: '天津飯',
    attr: 'purple',
    atk: 78,
    rarity: 'N',
    skillType: 'atk',
    skillValue: 0.08,
    skill: '暗擊：闇珠傷害 +8%。',
    super: '激烈迴旋鶴擊',
    ultra: '',
    saga: 'saiyan',
    card: 'art/1024730-card.png',
    icon: 'art/1024730-icon.png',
  },
];

export const ROSTER = CARDS;

const RANK = { LR: 6, UR: 5, SSR: 4, SR: 3, R: 2, N: 1 };
const RARITY_ORDER = ['LR', 'UR', 'SSR', 'SR', 'R', 'N'];

export function sagaById(id) {
  return SAGAS.find((saga) => saga.id === id) || SAGAS[0];
}

export function cardsInSaga(sagaId) {
  return ROSTER.filter((unit) => unit.saga === sagaId);
}

export function templateById(id) {
  return ROSTER.find((unit) => unit.id === id) || STARTERS.find((unit) => unit.id === id) || null;
}

export function displayName(unit) {
  const custom = String(unit?.customName || '').trim();
  return custom || unit?.name || '未命名';
}

export function specialText(unit) {
  const tmpl = templateById(unit?.templateId) || {};
  const supers = String(unit?.super || tmpl.super || '').trim();
  const ultra = String(unit?.ultra || tmpl.ultra || '').trim();
  const lines = [];
  if (supers) lines.push(`必殺：${supers}`);
  if (ultra) lines.push(`超必殺：${ultra}`);
  return lines.join('\n');
}

export function createInstance(tmpl, uid) {
  return {
    uid: uid || `u${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    templateId: tmpl.id,
    name: tmpl.name,
    customName: '',
    attr: tmpl.attr,
    atk: tmpl.atk,
    rarity: tmpl.rarity,
    skill: tmpl.skill,
    skillType: tmpl.skillType,
    skillValue: tmpl.skillValue,
    super: tmpl.super || '',
    ultra: tmpl.ultra || '',
    saga: tmpl.saga || '',
    card: tmpl.card || '',
    icon: tmpl.icon || '',
    plus: 0,
  };
}

export function dupeGain(baseAtk, rarity) {
  const rate = DUPE_ATK[rarity] ?? DUPE_ATK.R;
  return Math.max(1, Math.round((Number(baseAtk) || 1) * rate));
}

// 已有同一張卡時強化原卡。隊伍裡的那張優先。加成用模板攻擊力，不會愈強化愈膨脹。
export function absorbPull(owned, team, pulled) {
  const list = Array.isArray(owned) ? owned : [];
  const matches = [];
  list.forEach((unit, index) => {
    if (unit?.templateId && unit.templateId === pulled?.templateId) matches.push(index);
  });
  if (!matches.length) {
    return { owned: [...list, pulled], dupe: false, unit: pulled, before: pulled?.atk || 0, gain: 0 };
  }
  const onTeam = matches.find((index) => team?.includes(list[index].uid));
  const index = onTeam ?? matches[0];
  const current = list[index];
  const base = Number(templateById(current.templateId)?.atk) || Number(current.atk) || 1;
  const gain = dupeGain(base, current.rarity);
  const next = {
    ...current,
    atk: Math.round(Number(current.atk) || 0) + gain,
    plus: (Number(current.plus) || 0) + 1,
  };
  const copy = list.slice();
  copy[index] = next;
  return { owned: copy, dupe: true, unit: next, before: current.atk, gain };
}

export function rollRarity(rng = Math.random) {
  const roll = rng() * 100;
  let cursor = 0;
  for (const rarity of RARITY_ORDER) {
    cursor += GACHA_RATES[rarity] || 0;
    if (roll < cursor) return rarity;
  }
  return 'R';
}

export function pullCharacter(rng = Math.random, sagaId = SAGAS[0].id) {
  const rarity = rollRarity(rng);
  const sagaCards = cardsInSaga(sagaId);
  const pool = pickPool(sagaCards.length ? sagaCards : ROSTER, rarity);
  const index = Math.floor(rng() * pool.length);
  return createInstance(pool[index] || ROSTER[0]);
}

export function sortUnits(units) {
  return [...units].sort((a, b) => (
    (RANK[b.rarity] - RANK[a.rarity])
    || (b.atk - a.atk)
    || a.name.localeCompare(b.name, 'zh-Hant')
  ));
}

function pickPool(cards, rarity) {
  const exact = cards.filter((unit) => unit.rarity === rarity);
  if (exact.length) return exact;
  const start = Math.max(0, RARITY_ORDER.indexOf(rarity));
  for (let i = start + 1; i < RARITY_ORDER.length; i += 1) {
    const next = cards.filter((unit) => unit.rarity === RARITY_ORDER[i]);
    if (next.length) return next;
  }
  // 這個篇章沒有更常見的卡時，改抽最接近的更高稀有度。
  for (let i = start - 1; i >= 0; i -= 1) {
    const next = cards.filter((unit) => unit.rarity === RARITY_ORDER[i]);
    if (next.length) return next;
  }
  return cards;
}

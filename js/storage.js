// localStorage 存檔：角色、抽卡券、各篇進度、各篇隊伍、音效、盤面大小。
import { CHAPTER_FIGHTS, START_TICKETS } from './config.js';
import { SAGA_IDS, STARTERS, createInstance, sortUnits } from './data/roster.js';

const KEY = 'zhulian_save_v1';
const ATTRS = new Set(['red', 'blue', 'green', 'yellow', 'purple']);
const RARITIES = new Set(['N', 'R', 'SR', 'SSR', 'UR', 'LR']);
const SKILLS = new Set(['atk', 'heal', 'shield', 'combo', 'first']);

let state = null;

export function emptyTeams() {
  return {
    saiyan: [null, null, null],
    namek: [null, null, null],
    cell: [null, null, null],
    buu: [null, null, null],
  };
}

export function emptyStages() {
  return { saiyan: 1, namek: 1, cell: 1, buu: 1 };
}

export function freshState() {
  const owned = STARTERS.map((tmpl) => createInstance(tmpl));
  const teams = emptyTeams();
  teams.saiyan = owned.map((unit) => unit.uid);
  return {
    v: 1,
    tickets: START_TICKETS,
    lastFreePull: '',
    owned,
    teams,
    stages: emptyStages(),
    battleSaga: 'saiyan',
    wins: 0,
    losses: 0,
    sound: true,
    board: '6x5',
  };
}

export function normalize(raw) {
  if (!raw || typeof raw !== 'object') return freshState();
  const owned = Array.isArray(raw.owned) ? raw.owned.map(cleanUnit).filter(Boolean) : [];
  const seen = new Set();
  const unique = [];
  owned.forEach((unit) => {
    if (seen.has(unit.uid)) return;
    seen.add(unit.uid);
    unique.push(unit);
  });
  const tickets = Number(raw.tickets);
  return {
    v: 1,
    tickets: Number.isFinite(tickets) ? Math.max(0, Math.floor(tickets)) : 0,
    lastFreePull: typeof raw.lastFreePull === 'string' ? raw.lastFreePull : '',
    owned: unique,
    teams: cleanTeams(raw, unique),
    stages: cleanStages(raw),
    battleSaga: SAGA_IDS.includes(raw.battleSaga) ? raw.battleSaga : 'saiyan',
    wins: Math.max(0, Math.floor(Number(raw.wins) || 0)),
    losses: Math.max(0, Math.floor(Number(raw.losses) || 0)),
    sound: raw.sound !== false,
    board: raw.board === '7x6' ? '7x6' : '6x5',
  };
}

export function getState() {
  if (!state) state = load();
  return state;
}

export function update(mutator) {
  const current = getState();
  mutator(current);
  state = normalize(current);
  persist(state);
  return state;
}

export function resetState() {
  state = freshState();
  persist(state);
  return state;
}

export function teamSlots(current = getState(), saga = 'saiyan') {
  const ids = current.teams?.[saga] || [null, null, null];
  return ids.map((uid) => current.owned.find((unit) => unit.uid === uid) || null);
}

export function readyTeam(current = getState(), saga = current.battleSaga || 'saiyan') {
  return teamSlots(current, saga).filter(Boolean);
}

export function allTeamUids(current = getState()) {
  return SAGA_IDS.flatMap((id) => (current.teams?.[id] || []).filter(Boolean));
}

export function sortedOwned(current = getState()) {
  return sortUnits(current.owned);
}

export function todayKey(date = new Date()) {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) {
      const created = freshState();
      persist(created);
      return created;
    }
    return normalize(JSON.parse(raw));
  } catch {
    return freshState();
  }
}

function persist(next) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

function cleanUnit(unit) {
  if (!unit || typeof unit !== 'object') return null;
  if (!ATTRS.has(unit.attr) || !RARITIES.has(unit.rarity)) return null;
  const atk = Number(unit.atk);
  if (!Number.isFinite(atk)) return null;
  const skillValue = Number(unit.skillValue);
  return {
    uid: String(unit.uid || `u${Math.random().toString(36).slice(2, 9)}`),
    templateId: String(unit.templateId || ''),
    name: String(unit.name || '未命名').slice(0, 48),
    customName: String(unit.customName || '').trim().slice(0, 8),
    attr: unit.attr,
    atk: Math.max(1, Math.round(atk)),
    rarity: unit.rarity,
    skill: String(unit.skill || ''),
    super: String(unit.super || '').slice(0, 80),
    ultra: String(unit.ultra || '').slice(0, 80),
    skillType: SKILLS.has(unit.skillType) ? unit.skillType : 'atk',
    skillValue: Number.isFinite(skillValue) ? skillValue : 0,
    plus: Math.max(0, Math.floor(Number(unit.plus) || 0)),
    saga: typeof unit.saga === 'string' ? unit.saga.slice(0, 16) : '',
    card: artPath(unit.card),
    icon: artPath(unit.icon),
  };
}

function cleanTeams(raw, owned) {
  const teams = emptyTeams();
  const used = new Set();
  const queue = [];
  if (raw?.teams && typeof raw.teams === 'object') {
    SAGA_IDS.forEach((id) => {
      const list = Array.isArray(raw.teams[id]) ? raw.teams[id] : [];
      list.slice(0, 3).forEach((uid, index) => queue.push({ listed: id, index, uid }));
    });
  } else if (Array.isArray(raw?.team)) {
    raw.team.slice(0, 3).forEach((uid, index) => queue.push({ listed: null, index, uid }));
  }
  const claim = (entry, keepIndex) => {
    if (!entry.uid || used.has(entry.uid)) return;
    const unit = owned.find((item) => item.uid === entry.uid);
    if (!unit || !teams[unit.saga]) return;
    const slots = teams[unit.saga];
    const home = entry.listed == null || entry.listed === unit.saga;
    if (keepIndex && home && slots[entry.index] == null) {
      slots[entry.index] = entry.uid;
      used.add(entry.uid);
      return;
    }
    if (keepIndex) return;
    const hole = slots.indexOf(null);
    if (hole < 0) return;
    slots[hole] = entry.uid;
    used.add(entry.uid);
  };
  queue.forEach((entry) => claim(entry, true));
  queue.forEach((entry) => claim(entry, false));
  return teams;
}

function cleanStages(raw) {
  const stages = emptyStages();
  if (raw?.stages && typeof raw.stages === 'object') {
    SAGA_IDS.forEach((id) => {
      const value = Number(raw.stages[id]);
      stages[id] = Number.isFinite(value) ? Math.max(1, Math.floor(value)) : 1;
    });
    return stages;
  }
  const stage = Number(raw?.stage);
  if (!Number.isFinite(stage)) return stages;
  const cleared = Math.max(0, Math.floor(stage) - 1);
  const span = CHAPTER_FIGHTS * SAGA_IDS.length;
  const loops = Math.floor(cleared / span);
  const into = cleared % span;
  SAGA_IDS.forEach((id, index) => {
    const done = Math.max(0, Math.min(CHAPTER_FIGHTS, into - index * CHAPTER_FIGHTS));
    stages[id] = loops * CHAPTER_FIGHTS + done + 1;
  });
  return stages;
}

function artPath(value) {
  const text = String(value || '');
  if (text.includes('..')) return '';
  const fresh = /^art\/\d+-(?:card|icon)\.png$/.test(text);
  const legacy = /^cards\/\d{2}_[^/]+\/(?:卡片|小icon)\/[^/]+\.png$/.test(text);
  if (!fresh && !legacy) return '';
  return text;
}

// 把一次連消換成傷害、回復、護盾。純計算，方便單獨測試。
import { COMBAT, SPECIAL } from './config.js';

export const STRONG_AGAINST = {
  red: 'green',
  green: 'blue',
  blue: 'red',
  yellow: 'purple',
  purple: 'yellow',
};

export function weaknessOf(attr) {
  return Object.keys(STRONG_AGAINST).find((key) => STRONG_AGAINST[key] === attr) || null;
}

// 四篇的打法。加成來自隊伍顏色怎麼配、這一回合消哪一色，不是把敵人血量整表加大。
export const TACTICS = {
  counter: { name: '猛攻', line: '打克制色，同色兩人打弱點更痛' },
  endure: { name: '持久', line: '敵人每回合變強，木加水能減傷' },
  chain: { name: '連鎖', line: '第三消起更痛，同色兩人連消更強' },
  shift: { name: '換色', line: '別連續打同色，三色較不受罰' },
};

export const SAGA_TACTIC = {
  saiyan: 'counter',
  namek: 'endure',
  cell: 'chain',
  buu: 'shift',
};

export function tacticForSaga(sagaId) {
  return SAGA_TACTIC[sagaId] || 'counter';
}

export function teamShape(team) {
  const units = team.filter(Boolean);
  if (units.length < 3) return '隊伍未滿';
  const attrs = units.map((unit) => unit.attr);
  const kinds = new Set(attrs);
  if (kinds.size === 1) return '同色三連';
  if (kinds.size === 3) return '三色輪替';
  return '同色一對';
}

export function elementMultiplier(attack, defense) {
  if (STRONG_AGAINST[attack] === defense) return COMBAT.advantage;
  if (STRONG_AGAINST[defense] === attack) return COMBAT.disadvantage;
  return 1;
}

export function playerMaxHp(team) {
  const bonus = team.filter(Boolean).reduce((sum, unit) => {
    const ratio = unit.attr === 'blue' ? COMBAT.blueHpRatio : COMBAT.otherHpRatio;
    return sum + Math.round(unit.atk * ratio);
  }, 0);
  return COMBAT.baseHp + bonus;
}

export function summarizeTurn(steps, team, enemyAttr, options = {}) {
  const combos = [];
  let totalDamage = 0;
  let totalHeal = 0;
  let totalShield = 0;
  let maxCombo = 0;

  steps.forEach((step) => {
    if (!step.matches?.length) return;
    maxCombo = Math.max(maxCombo, step.combo);
    const groups = step.matches.length;
    let damage = 0;
    let heal = 0;
    let shield = 0;
    const parts = step.matches.map((match) => {
      const part = scoreMatch(match, step.combo, groups, team, enemyAttr, options);
      damage += part.damage;
      heal += part.heal;
      shield += part.shield;
      return part;
    });
    combos.push({ combo: step.combo, damage, heal, shield, parts });
    totalDamage += damage;
    totalHeal += heal;
    totalShield += shield;
  });

  return { combos, totalDamage, totalHeal, totalShield, maxCombo };
}

export function leadColor(summary) {
  const totals = {};
  (summary?.combos || []).forEach((combo) => {
    (combo.parts || []).forEach((part) => {
      totals[part.color] = (totals[part.color] || 0) + part.damage;
    });
  });
  let best = '';
  let bestN = 0;
  Object.entries(totals).forEach(([color, amount]) => {
    if (amount > bestN) {
      best = color;
      bestN = amount;
    }
  });
  return bestN > 0 ? best : '';
}

export function enemyStrike(atk, turn, tactic, team) {
  let hit = Math.max(0, Math.round(Number(atk) || 0));
  if (tactic !== 'endure') return hit;
  const step = Math.max(0, Math.floor(Number(turn) || 1) - 1);
  hit = Math.round(hit * (1 + 0.1 * step));
  const attrs = new Set(team.filter(Boolean).map((unit) => unit.attr));
  if (attrs.has('green') && attrs.has('blue')) hit = Math.round(hit * 0.85);
  return hit;
}

function modsFor(team, color) {
  const mods = { atkMul: 1, healMul: 1, shieldMul: 1, comboAdd: 0, firstMul: 1 };
  team.filter(Boolean).forEach((unit) => {
    const value = Number(unit.skillValue) || 0;
    if (unit.skillType === 'combo') mods.comboAdd += value;
    if (unit.skillType === 'first') mods.firstMul += value;
    if (unit.attr !== color) return;
    if (unit.skillType === 'atk') mods.atkMul += value;
    if (unit.skillType === 'heal') mods.healMul += value;
    if (unit.skillType === 'shield') mods.shieldMul += value;
  });
  return mods;
}

function counterElement(color, enemyAttr, team) {
  const element = elementMultiplier(color, enemyAttr);
  if (element <= 1) return element * 0.8;
  const focused = team.filter((unit) => unit && STRONG_AGAINST[unit.attr] === enemyAttr).length;
  return focused >= 2 ? 1.9 : 1.7;
}

function chainMultiplier(color, combo, team) {
  const stacked = team.filter((unit) => unit && unit.attr === color).length;
  let mul = combo <= 1 ? 0.8 : combo === 2 ? 1 : 1.25;
  if (stacked >= 2 && combo >= 3) mul *= 1.1;
  return mul;
}

function shiftMultiplier(color, lastColor, team) {
  if (!lastColor || color !== lastColor) return 1;
  const kinds = new Set(team.filter(Boolean).map((unit) => unit.attr));
  return kinds.size >= 3 ? 0.82 : 0.6;
}

function scoreMatch(match, combo, groups, team, enemyAttr, options = {}) {
  const color = match.color;
  const count = match.count || match.cells?.length || 0;
  const mods = modsFor(team, color);
  const tactic = options.tactic || '';
  const atkSum = team
    .filter((unit) => unit && unit.attr === color)
    .reduce((sum, unit) => sum + unit.atk, 0);
  const base = atkSum > 0 ? atkSum : COMBAT.neutralFallbackAtk;
  const sizeBonus = 1 + Math.max(0, count - 3) * COMBAT.extraOrbBonus;
  const comboFactor = 1 + Math.max(0, combo - 1) * (COMBAT.comboStep + mods.comboAdd);
  const groupFactor = 1 + Math.max(0, groups - 1) * COMBAT.groupStep;
  const first = combo === 1 ? mods.firstMul : 1;
  const element = tactic === 'counter'
    ? counterElement(color, enemyAttr, team)
    : elementMultiplier(color, enemyAttr);
  let rule = 1;
  if (tactic === 'chain') rule = chainMultiplier(color, combo, team);
  if (tactic === 'shift') rule = shiftMultiplier(color, options.lastColor || '', team);
  const raw = base * count * COMBAT.orbFactor * sizeBonus * comboFactor * groupFactor;

  let damage = 0;
  let heal = 0;
  let shield = 0;
  if (color === 'green') {
    heal = raw * COMBAT.greenHealRatio * mods.healMul;
    damage = raw * COMBAT.greenDamageRatio * mods.atkMul * element * first * rule;
  } else if (color === 'blue') {
    damage = raw * mods.atkMul * element * first * rule;
    shield = raw * COMBAT.blueShieldRatio * mods.shieldMul;
  } else if (color === 'yellow') {
    damage = raw * COMBAT.yellowDamageRatio * mods.atkMul * element * first * rule;
  } else if (color === 'purple') {
    damage = raw * COMBAT.purpleDamageRatio * mods.atkMul * element * first * rule;
  } else {
    damage = raw * mods.atkMul * element * first * rule;
  }
  if (tactic === 'endure') {
    heal *= 1.2;
    shield *= 1.2;
  }
  if (tactic === 'shift' || tactic === 'chain') {
    heal *= rule;
    shield *= rule;
  }

  return {
    color,
    count,
    damage: Math.max(count > 0 ? 1 : 0, Math.round(damage)),
    heal: Math.max(0, Math.round(heal)),
    shield: Math.max(0, Math.round(shield)),
  };
}

export function availableSpecial(unit, turn, spent = {}) {
  const turnNo = Math.floor(Number(turn) || 0);
  const used = spent || {};
  const superName = String(unit?.super || '').trim();
  const ultraName = String(unit?.ultra || '').trim();
  if (turnNo >= SPECIAL.superTurn && !used.super) {
    return { kind: 'super', name: superName || '必殺' };
  }
  if (turnNo >= SPECIAL.ultraTurn && ultraName && !used.ultra) {
    return { kind: 'ultra', name: ultraName };
  }
  return null;
}

export function specialBadge(unit, turn, spent = {}) {
  const next = availableSpecial(unit, turn, spent);
  if (next?.kind === 'ultra') return { text: '超必殺', ready: true, kind: 'ultra' };
  if (next?.kind === 'super') return { text: '必殺', ready: true, kind: 'super' };
  const turnNo = Math.floor(Number(turn) || 0);
  const ultraName = String(unit?.ultra || '').trim();
  if (!spent?.super && turnNo < SPECIAL.superTurn) {
    return { text: `第${SPECIAL.superTurn}回`, ready: false, kind: 'wait' };
  }
  if (ultraName && !spent?.ultra && turnNo < SPECIAL.ultraTurn) {
    return { text: `第${SPECIAL.ultraTurn}回`, ready: false, kind: 'wait' };
  }
  return { text: '已放', ready: false, kind: 'spent' };
}

export function specialDamage(unit, enemyAttr, kind, options = {}) {
  const ratio = kind === 'ultra' ? SPECIAL.ultraRatio : SPECIAL.superRatio;
  const skill = unit?.skillType === 'atk' ? 1 + (Number(unit.skillValue) || 0) : 1;
  const team = options.team || [unit];
  const tactic = options.tactic || '';
  const element = tactic === 'counter'
    ? counterElement(unit?.attr, enemyAttr, team)
    : elementMultiplier(unit?.attr, enemyAttr);
  const rule = tactic === 'shift'
    ? shiftMultiplier(unit?.attr, options.lastColor || '', team)
    : 1;
  const raw = (Number(unit?.atk) || 0) * ratio * skill * element * rule;
  return Math.max(1, Math.round(raw));
}

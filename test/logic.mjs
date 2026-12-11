// 盤面與傷害的回歸測試：node test/logic.mjs
import { Board, dragSwap, resolveBoard } from '../js/board.js';
import { availableSpecial, enemyStrike, playerMaxHp, specialBadge, specialDamage, summarizeTurn, elementMultiplier } from '../js/battle-calc.js';
import { SPECIAL, ticketReward } from '../js/config.js';
import { enemyForChapter } from '../js/data/enemies.js';
import { existsSync } from 'node:fs';
import { CARDS } from '../js/data/cards.js';
import { absorbPull, cardsInSaga, createInstance, dupeGain, pullCharacter, SAGAS, specialText, templateById } from '../js/data/roster.js';
import { freshState, normalize } from '../js/storage.js';
import { COLOR_IDS } from '../js/theme.js';
import { artUrl } from '../js/ui.js';
import { claimsProblem, verifyGoogleCredential } from '../js/auth.js';

function assert(condition, message) {
  if (!condition) throw new Error(message || 'assertion failed');
}

function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function colorsOf(board) {
  const counts = {};
  for (let r = 0; r < board.rows; r += 1) {
    for (let c = 0; c < board.cols; c += 1) {
      const color = board.get(r, c)?.color;
      if (!color) continue;
      counts[color] = (counts[color] || 0) + 1;
    }
  }
  return counts;
}

const team = [
  { attr: 'red', atk: 100, skillType: 'atk', skillValue: 0 },
  { attr: 'blue', atk: 100, skillType: 'shield', skillValue: 0 },
  { attr: 'yellow', atk: 100, skillType: 'atk', skillValue: 0 },
];

const red = (enemy, combo = 1, count = 3) => summarizeTurn(
  [{ combo, matches: [{ color: 'red', count }] }],
  team,
  enemy,
);

assert(elementMultiplier('red', 'green') === 1.5, 'advantage');
assert(elementMultiplier('red', 'blue') === 0.75, 'disadvantage');
assert(elementMultiplier('red', 'yellow') === 1, 'neutral');
assert(red('green').totalDamage > red('red').totalDamage, 'advantage hurts more');
assert(red('blue').totalDamage < red('red').totalDamage, 'disadvantage hurts less');
assert(red('red', 2).totalDamage > red('red', 1).totalDamage, 'combo scales');
assert(red('red', 1, 5).totalDamage > red('red', 1, 3).totalDamage, 'more orbs scale');

const yellow = summarizeTurn([{ combo: 1, matches: [{ color: 'yellow', count: 3 }] }], team, 'red');
assert(yellow.totalDamage > red('red').totalDamage, 'light hits harder');

const blue = summarizeTurn([{ combo: 1, matches: [{ color: 'blue', count: 3 }] }], team, 'red');
assert(blue.totalShield > 0, 'water grants shield');
assert(blue.totalDamage > red('red').totalDamage, 'water beats fire');

const greenTeam = [
  { attr: 'green', atk: 100, skillType: 'heal', skillValue: 0 },
  { attr: 'red', atk: 80, skillType: 'atk', skillValue: 0 },
  { attr: 'blue', atk: 80, skillType: 'shield', skillValue: 0 },
];
const green = summarizeTurn([{ combo: 1, matches: [{ color: 'green', count: 3 }] }], greenTeam, 'red');
assert(green.totalHeal > green.totalDamage, 'wood heals more than it hurts');

const plain = summarizeTurn([{ combo: 1, matches: [{ color: 'red', count: 3 }] }], team, 'yellow');
const boosted = summarizeTurn(
  [{ combo: 1, matches: [{ color: 'red', count: 3 }] }],
  [{ attr: 'red', atk: 100, skillType: 'atk', skillValue: 0.5 }, team[1], team[2]],
  'yellow',
);
assert(boosted.totalDamage > plain.totalDamage, 'atk skill');

const withFirst = [
  team[0],
  team[1],
  { attr: 'yellow', atk: 100, skillType: 'first', skillValue: 1 },
];
const firstHit = summarizeTurn([{ combo: 1, matches: [{ color: 'red', count: 3 }] }], withFirst, 'yellow');
const laterHit = summarizeTurn([{ combo: 2, matches: [{ color: 'red', count: 3 }] }], withFirst, 'yellow');
const laterPlain = summarizeTurn([{ combo: 2, matches: [{ color: 'red', count: 3 }] }], team, 'yellow');
assert(firstHit.totalDamage > plain.totalDamage, 'first skill boosts the first clear');
assert(laterHit.totalDamage === laterPlain.totalDamage, 'first skill ignores later combos');

const one = summarizeTurn([{ combo: 1, matches: [{ color: 'red', count: 3 }] }], team, 'yellow');
const two = summarizeTurn(
  [{ combo: 1, matches: [{ color: 'red', count: 3 }, { color: 'purple', count: 3 }] }],
  team,
  'yellow',
);
assert(two.totalDamage > one.totalDamage, 'two groups deal more');

const fallback = summarizeTurn([{ combo: 1, matches: [{ color: 'purple', count: 3 }] }], team, 'red');
assert(fallback.totalDamage > 0, 'unmatched color still deals damage');

for (const key of ['6x5', '7x6']) {
  const [cols, rows] = key === '7x6' ? [7, 6] : [6, 5];
  for (let seed = 1; seed <= 40; seed += 1) {
    const board = new Board({ cols, rows, colors: COLOR_IDS, rng: mulberry32(seed) });
    board.fill();
    assert(board.findMatches().length === 0, `opening match ${key} ${seed}`);
    const before = colorsOf(board);
    const start = board.get(0, 0).uid;
    const moved = dragSwap(board, { r: 0, c: 0 }, { r: Math.min(2, rows - 1), c: Math.min(3, cols - 1) });
    assert(board.get(moved.end.r, moved.end.c).uid === start, 'drag keeps the held orb');
    const after = colorsOf(board);
    assert(COLOR_IDS.every((color) => (after[color] || 0) === (before[color] || 0)), 'drag keeps every orb');
    resolveBoard(board);
    assert(board.findMatches().length === 0, `leftover match ${key} ${seed}`);
  }
}

const shape = new Board({ cols: 4, rows: 3, colors: COLOR_IDS, rng: () => 0 });
const bead = (color) => shape.make(color);
shape.grid = [
  [bead('red'), bead('red'), bead('red'), bead('blue')],
  [bead('red'), bead('green'), bead('green'), bead('yellow')],
  [bead('red'), bead('green'), bead('yellow'), bead('purple')],
];
const ell = shape.findMatches();
assert(ell.length === 1 && ell[0].count === 5, `L shape ${ell.map((g) => g.count).join(',')}`);

const column = new Board({ cols: 1, rows: 5, colors: ['red'], rng: () => 0 });
column.grid = [[column.make('red')], [null], [column.make('green')], [null], [column.make('blue')]];
column.applyGravity();
assert(column.grid[4][0].color === 'blue', 'gravity bottom');
assert(column.grid[3][0].color === 'green', 'gravity mid');
assert(column.grid[2][0].color === 'red', 'gravity top of stack');
assert(column.grid[0][0] === null && column.grid[1][0] === null, 'gravity leaves gaps on top');

const chain = new Board({ cols: 6, rows: 5, colors: COLOR_IDS, rng: () => 0 });
const orb = (color) => chain.make(color);
chain.grid = [
  [orb('red'), orb('blue'), orb('green'), orb('purple'), orb('red'), orb('blue')],
  [orb('red'), orb('green'), orb('blue'), orb('red'), orb('green'), orb('purple')],
  [orb('yellow'), orb('yellow'), orb('yellow'), orb('blue'), orb('purple'), orb('red')],
  [orb('red'), orb('purple'), orb('green'), orb('purple'), orb('blue'), orb('green')],
  [orb('blue'), orb('red'), orb('blue'), orb('green'), orb('yellow'), orb('purple')],
];
const opening = chain.findMatches();
assert(opening.length === 1 && opening[0].color === 'yellow' && opening[0].count === 3, 'scripted opening');
const steps = resolveBoard(chain);
assert(steps.length >= 2, `expected a cascade, got ${steps.length}`);
assert(steps[0].clearedUids.length === 3, 'first clear is three orbs');
assert(chain.findMatches().length === 0, 'cascade ends stable');

const diagonal = new Board({ cols: 3, rows: 3, colors: COLOR_IDS, rng: () => 0 });
const d = (color) => diagonal.make(color);
diagonal.grid = [
  [d('red'), d('green'), d('red')],
  [d('green'), d('red'), d('green')],
  [d('red'), d('green'), d('red')],
];
assert(diagonal.findMatches().length === 0, 'diagonal does not match');

const save = freshState();
assert(save.owned.length === 3 && save.owned.every((unit) => unit.plus === 0 && unit.rarity === 'N'), 'n starters');
assert(save.owned.every((unit) => unit.atk < 120 && unit.templateId.startsWith('n-')), 'starters stay weak');
assert(save.owned.map((unit) => unit.name).join(',') === '克林,比克,天津飯', save.owned.map((unit) => unit.name).join(','));
assert(save.tickets === 8, 'tickets');
assert(save.teams.saiyan.every((uid) => save.owned.some((unit) => unit.uid === uid)), 'saiyan team linked');
assert(save.teams.namek.every((slot) => slot === null) && save.teams.buu.every((slot) => slot === null), 'other teams empty');
assert(playerMaxHp(save.owned) < 1000, 'n starters are frail');
assert(save.owned.every((unit) => existsSync(unit.card) && existsSync(unit.icon)), 'starter art');
const cleaned = normalize({
  owned: save.owned,
  team: ['missing', save.teams.saiyan[1], null],
  tickets: 4.8,
  board: '7x6',
});
assert(cleaned.teams.saiyan[0] === null && cleaned.teams.saiyan[1] === save.teams.saiyan[1], 'bad slot dropped');
assert(cleaned.teams.namek.every((slot) => slot === null), 'legacy team stays in its saga');
assert(cleaned.tickets === 4 && cleaned.board === '7x6', 'save normalized');
assert(cleaned.owned[1].icon.startsWith('art/'), 'starter art kept');
const mid = normalize({ owned: [], stage: 7, team: [] });
assert(mid.stages.saiyan === 5 && mid.stages.namek === 3 && mid.stages.cell === 1 && mid.stages.buu === 1, 'linear stage splits');
const restarted = normalize({ owned: [], stage: 17, team: [] });
assert(restarted.stages.saiyan === 5 && restarted.stages.buu === 5, 'full clear restarts every chapter');
const namekOnly = createInstance(cardsInSaga('namek')[0], 'nk');
const moved = normalize({
  owned: [namekOnly],
  teams: { saiyan: ['nk', null, null] },
});
assert(moved.teams.saiyan[0] === null && moved.teams.namek[0] === 'nk', 'card joins its own chapter team');

let cursor = 0;
const rolls = [0.01, 0];
const top = pullCharacter(() => rolls[Math.min(cursor++, rolls.length - 1)]);
assert(top.rarity === 'LR', top.rarity);
assert(top.saga === 'saiyan', top.saga);
assert(pullCharacter(() => 0.5).rarity === 'UR', 'saiyan ssr band falls to ur');
assert(pullCharacter(() => 0.99).rarity === 'UR', 'saiyan common falls to ur');
assert(pullCharacter(() => 0.5, 'namek').rarity === 'SSR', 'namek ssr');
assert(pullCharacter(() => 0.99, 'namek').rarity === 'R', 'namek common');
assert(SAGAS.length === 4, 'four pools');
SAGAS.forEach((saga) => {
  const cards = cardsInSaga(saga.id);
  assert(cards.length > 0, saga.id);
  assert(cards.some((card) => card.rarity === 'LR'), `${saga.id} lr`);
  assert(new Set(cards.map((card) => card.name)).size === cards.length, `${saga.id} unique names`);
  const unit = pullCharacter(() => 0.5, saga.id);
  assert(unit.saga === saga.id, unit.saga);
  assert(existsSync(unit.card), unit.card);
  assert(existsSync(unit.icon), unit.icon);
});
const kept = normalize({ owned: [top], team: [top.uid, null, null], tickets: 2 });
assert(kept.owned[0].name === top.name && kept.owned[0].rarity === 'LR', 'lr kept');
assert(kept.teams.saiyan[0] === top.uid && kept.teams.cell.every((slot) => slot === null), 'pulled card files by saga');
assert(kept.owned[0].card === top.card, 'card path kept');
const legacy = normalize({
  owned: [{
    uid: 'old',
    templateId: 'flame_n',
    name: '赤焰新兵',
    attr: 'red',
    atk: 92,
    rarity: 'N',
    skill: '火焰',
    skillType: 'atk',
    skillValue: 0.08,
  }],
  team: ['old', null, null],
});
assert(legacy.owned.length === 1 && legacy.owned[0].name === '赤焰新兵', 'old save');

const first = enemyForChapter('saiyan', 1);
assert(first.name === '栽培曼' && first.saga === 'saiyan' && first.hp === 700 && first.tactic === 'counter', `${first.name} ${first.hp}`);
assert(first.icon.startsWith('art/'), 'enemy art');
assert(existsSync(first.icon), first.icon);
assert(enemyForChapter('saiyan', 4).name === '貝吉塔（大猿）' && enemyForChapter('saiyan', 4).fight === 4, 'saiyan boss');
assert(enemyForChapter('namek', 1).name === '基烏伊' && enemyForChapter('namek', 1).hp === 900 && enemyForChapter('namek', 1).tactic === 'endure', 'namek starts at its own pace');
assert(enemyForChapter('cell', 4).name === '完全體沙魯' && enemyForChapter('cell', 4).tactic === 'chain', 'cell boss');
assert(enemyForChapter('buu', 4).name === '小布歐' && enemyForChapter('buu', 4).tactic === 'shift', 'buu boss');
assert(enemyForChapter('saiyan', 5).name === '栽培曼＋1' && enemyForChapter('saiyan', 5).hp > first.hp, 'chapter loops alone');
assert(ticketReward(1) === 1 && ticketReward(4) === 2 && ticketReward(8) === 2, 'boss ticket');

const goku = CARDS.find((card) => card.id === '1022780');
assert(goku.super === '龜派氣功' && goku.ultra === '悟空的靜怒', `${goku.super} / ${goku.ultra}`);
assert(specialText({ templateId: '1022780' }) === '必殺：龜派氣功\n超必殺：悟空的靜怒', 'special text');
assert(CARDS.every((card) => !/[A-Za-z]{4,}/.test(`${card.super}${card.ultra}`)), 'attack names translated');
const android = CARDS.find((card) => card.name === '人造人17號');
const androidUrl = artUrl(android.card);
assert(androidUrl === 'art/1003790-card.png', androidUrl);
assert(!androidUrl.includes('#') && !androidUrl.includes('%'), androidUrl);
assert(artUrl('cards/03_人造人沙魯篇/小icon/1001830_SSR_STR_Android_#19.png') === 'art/1001830-icon.png', 'legacy icon');
assert(existsSync(android.card), android.card);
assert(existsSync(android.icon), android.icon);
assert(existsSync(CARDS.find((card) => card.name === '人造人19號').card), 'android 19 file');
assert(CARDS.every((card) => !card.card.includes('#') && existsSync(card.card) && existsSync(card.icon)), 'every portrait exists');
assert(pullCharacter(() => 0.01).super, 'pulled card keeps super');

assert(dupeGain(100, 'LR') > dupeGain(100, 'UR'), 'lr dupe');
assert(dupeGain(100, 'UR') > dupeGain(100, 'SSR'), 'ur dupe');
assert(dupeGain(100, 'SSR') > dupeGain(100, 'SR'), 'ssr dupe');
assert(dupeGain(100, 'SR') > dupeGain(100, 'R'), 'sr dupe');
assert(dupeGain(100, 'R') > dupeGain(100, 'N'), 'r dupe');
const krillin = createInstance(templateById('1019530'), 'k1');
const added = absorbPull([], [], krillin);
assert(added.owned.length === 1 && added.dupe === false, 'new card kept');
const again = absorbPull(added.owned, [], createInstance(templateById('1019530'), 'k2'));
assert(again.owned.length === 1 && again.unit.uid === 'k1' && again.dupe === true, 'dupe merges');
assert(again.gain === dupeGain(krillin.atk, 'LR') && again.unit.atk === krillin.atk + again.gain, 'lr gain');
assert(again.unit.plus === 1, 'first plus');
const third = absorbPull(again.owned, [], createInstance(templateById('1019530'), 'k3'));
assert(third.unit.plus === 2 && third.unit.atk === again.unit.atk + again.gain, 'flat dupe gain');
const bench = createInstance(templateById('1019530'), 'bench');
const field = { ...bench, uid: 'field' };
const picked = absorbPull([bench, field], ['field'], createInstance(templateById('1019530'), 'new'));
assert(picked.unit.uid === 'field' && picked.owned[0].plus === 0 && picked.owned[1].plus === 1, 'team copy enhanced');
const savedPlus = normalize({ owned: [third.unit], team: [third.unit.uid, null, null], tickets: 1 });
assert(savedPlus.owned[0].plus === 2 && savedPlus.owned[0].atk === third.unit.atk, 'plus kept');
assert(savedPlus.teams.saiyan[0] === third.unit.uid, 'plus card stays on its team');

const fighter = {
  attr: 'red',
  atk: 100,
  skillType: 'atk',
  skillValue: 0,
  super: '龜派氣功',
  ultra: '悟空的靜怒',
};
assert(SPECIAL.superTurn === 3 && SPECIAL.ultraTurn === 5, 'special turns');
assert(availableSpecial(fighter, 2, {}) === null, 'before super');
assert(availableSpecial(fighter, 3, {}).name === '龜派氣功', 'super unlock');
assert(availableSpecial(fighter, 5, {}).kind === 'super', 'unused super comes first');
assert(availableSpecial(fighter, 5, { super: true }).kind === 'ultra', 'ultra unlock');
assert(availableSpecial(fighter, 4, { super: true }) === null, 'ultra waits for turn 5');
assert(availableSpecial({ ...fighter, ultra: '  ' }, 5, { super: true }) === null, 'blank ultra');
assert(availableSpecial({ ...fighter, super: '' }, 3, {}).name === '必殺', 'fallback super name');
assert(availableSpecial(fighter, 6, { super: true, ultra: true }) === null, 'both spent');
assert(specialBadge(fighter, 1, {}).text === '第3回' && specialBadge(fighter, 1, {}).ready === false, 'badge locked');
assert(specialBadge(fighter, 3, {}).text === '必殺', 'badge super');
assert(specialBadge(fighter, 5, { super: true }).text === '超必殺', 'badge ultra');
assert(specialBadge(fighter, 4, { super: true }).text === '第5回', 'badge waits for ultra');
const plainHit = specialDamage(fighter, 'yellow', 'super');
const advHit = specialDamage(fighter, 'green', 'super');
const weakHit = specialDamage(fighter, 'blue', 'super');
assert(advHit > plainHit && plainHit > weakHit, `special elements ${advHit} ${plainHit} ${weakHit}`);
assert(specialDamage(fighter, 'yellow', 'ultra') > plainHit, 'ultra hits harder');
assert(specialDamage({ ...fighter, skillValue: 0.5 }, 'yellow', 'super') > plainHit, 'atk skill boosts special');
assert(specialDamage({ ...fighter, skillType: 'heal', skillValue: 1 }, 'yellow', 'super') === plainHit, 'heal skill ignores special');

const pair = [
  { attr: 'red', atk: 50, skillType: 'atk', skillValue: 0 },
  { attr: 'red', atk: 50, skillType: 'atk', skillValue: 0 },
  { attr: 'blue', atk: 100, skillType: 'shield', skillValue: 0 },
];
const single = [
  { attr: 'red', atk: 100, skillType: 'atk', skillValue: 0 },
  { attr: 'yellow', atk: 100, skillType: 'atk', skillValue: 0 },
  { attr: 'blue', atk: 100, skillType: 'shield', skillValue: 0 },
];
const redHit = (group, tactic) => summarizeTurn(
  [{ combo: 1, matches: [{ color: 'red', count: 3 }] }],
  group,
  'green',
  tactic ? { tactic } : {},
);
assert(redHit(pair, 'counter').totalDamage > redHit(single, 'counter').totalDamage, 'two counters beat one with the same attack');
assert(redHit(pair, 'counter').totalDamage > redHit(pair).totalDamage, 'counter tactic rewards the weakness');
const off = summarizeTurn([{ combo: 1, matches: [{ color: 'blue', count: 3 }] }], pair, 'green', { tactic: 'counter' });
const offPlain = summarizeTurn([{ combo: 1, matches: [{ color: 'blue', count: 3 }] }], pair, 'green');
assert(off.totalDamage < offPlain.totalDamage, 'off-color is worse under counter');

const chained = [
  { attr: 'red', atk: 80, skillType: 'atk', skillValue: 0 },
  { attr: 'red', atk: 80, skillType: 'atk', skillValue: 0 },
  { attr: 'green', atk: 80, skillType: 'heal', skillValue: 0 },
];
const chainOpen = summarizeTurn([{ combo: 1, matches: [{ color: 'red', count: 3 }] }], chained, 'yellow', { tactic: 'chain' });
const chainLate = summarizeTurn([{ combo: 3, matches: [{ color: 'red', count: 3 }] }], chained, 'yellow', { tactic: 'chain' });
const chainPlain = summarizeTurn([{ combo: 1, matches: [{ color: 'red', count: 3 }] }], chained, 'yellow');
assert(chainOpen.totalDamage < chainPlain.totalDamage, 'chain softens the first clear');
assert(chainLate.totalDamage > chainOpen.totalDamage * 1.5, 'chain pays off on combo 3');

const rainbow = [
  { attr: 'red', atk: 100, skillType: 'atk', skillValue: 0 },
  { attr: 'blue', atk: 100, skillType: 'shield', skillValue: 0 },
  { attr: 'green', atk: 100, skillType: 'heal', skillValue: 0 },
];
const narrow = [
  { attr: 'red', atk: 100, skillType: 'atk', skillValue: 0 },
  { attr: 'yellow', atk: 100, skillType: 'atk', skillValue: 0 },
  { attr: 'yellow', atk: 100, skillType: 'atk', skillValue: 0 },
];
const repeat = (group) => summarizeTurn(
  [{ combo: 1, matches: [{ color: 'red', count: 3 }] }],
  group,
  'yellow',
  { tactic: 'shift', lastColor: 'red' },
);
assert(repeat(rainbow).totalDamage > repeat(narrow).totalDamage, 'three colors soften a repeat');
const switched = summarizeTurn(
  [{ combo: 1, matches: [{ color: 'blue', count: 3 }] }],
  rainbow,
  'yellow',
  { tactic: 'shift', lastColor: 'red' },
);
const bluePlain = summarizeTurn([{ combo: 1, matches: [{ color: 'blue', count: 3 }] }], rainbow, 'yellow');
assert(switched.totalDamage === bluePlain.totalDamage, 'a new color is not punished');

assert(enemyStrike(100, 1, 'endure', rainbow) === 85, 'wood and water reduce the hit');
assert(enemyStrike(100, 1, 'endure', narrow) === 100, 'no ramp on the first turn');
assert(enemyStrike(100, 6, 'endure', narrow) === 150, 'enemy ramps');
assert(enemyStrike(100, 6, 'endure', rainbow) === 128, 'sustain team softens the ramp');
assert(enemyStrike(100, 6, 'counter', narrow) === 100, 'other tactics do not ramp');
const healed = summarizeTurn([{ combo: 1, matches: [{ color: 'green', count: 3 }] }], rainbow, 'red', { tactic: 'endure' });
const healedPlain = summarizeTurn([{ combo: 1, matches: [{ color: 'green', count: 3 }] }], rainbow, 'red');
assert(healed.totalHeal > healedPlain.totalHeal, 'endure heals more');
assert(cardsInSaga('saiyan').every((card) => card.rarity !== 'N'), 'starters stay out of the pool');

const gateNow = 1_700_000_000_000;
const gateOk = {
  iss: 'https://accounts.google.com',
  aud: 'client',
  exp: gateNow / 1000 + 600,
  email: 'Polo1314502@gmail.com',
  email_verified: true,
};
assert(claimsProblem(gateOk, { clientId: 'client', allowedEmails: ['polo1314502@gmail.com'], now: gateNow }) === '', 'allowed google account');
assert(claimsProblem({ ...gateOk, email: 'other@gmail.com' }, { clientId: 'client', allowedEmails: ['polo1314502@gmail.com'], now: gateNow }) === '這個 Google 帳號不能進入', 'other account stays out');
assert(claimsProblem({ ...gateOk, exp: gateNow / 1000 - 5 }, { clientId: 'client', allowedEmails: ['polo1314502@gmail.com'], now: gateNow }).includes('過期'), 'expired login');
assert(claimsProblem({ ...gateOk, email_verified: false }, { clientId: 'client', allowedEmails: ['polo1314502@gmail.com'], now: gateNow }).includes('尚未驗證'), 'unverified email');
const forged = await verifyGoogleCredential(`${Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url')}.${Buffer.from(JSON.stringify(gateOk)).toString('base64url')}.x`);
assert(forged.ok === false, 'unsigned token is rejected');

console.log(`logic ok  red-vs-green ${red('green').totalDamage}  wood-heal ${green.totalHeal}`);

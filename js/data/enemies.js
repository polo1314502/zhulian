// 四個篇章各四戰。每一篇自己累積進度，打完該篇第 4 戰後這篇從頭再來。
import { tacticForSaga } from '../battle-calc.js';
import { CHAPTER_FIGHTS, STAGE } from '../config.js';
import { sagaById, templateById } from './roster.js';

const CHAPTERS = [
  {
    saga: 'saiyan',
    fights: [
      ['1033700', 700, 42],
      ['1024060', 860, 52],
      ['1009290', 980, 60],
      ['4023520', 1200, 70],
    ],
  },
  {
    saga: 'namek',
    fights: [
      ['1029590', 900, 56],
      ['1001050', 1040, 64],
      ['1022990', 1180, 72],
      ['1015570', 1420, 82],
    ],
  },
  {
    saga: 'cell',
    fights: [
      ['1001830', 1100, 66],
      ['1008800', 1280, 76],
      ['1015130', 1420, 84],
      ['1034120', 1680, 94],
    ],
  },
  {
    saga: 'buu',
    fights: [
      ['1018690', 1300, 78],
      ['1010980', 1480, 86],
      ['1026430', 1680, 96],
      ['1034150', 1900, 108],
    ],
  },
];

export const ENEMIES = CHAPTERS.flatMap((chapter) => {
  if (chapter.fights.length !== CHAPTER_FIGHTS) {
    throw new Error(`chapter ${chapter.saga} needs ${CHAPTER_FIGHTS} fights`);
  }
  return chapter.fights.map(([id, hp, atk], index) => {
    const card = templateById(id);
    if (!card) throw new Error(`missing enemy card ${id}`);
    return {
      templateId: card.id,
      name: card.name,
      attr: card.attr,
      hp,
      atk,
      saga: chapter.saga,
      tactic: tacticForSaga(chapter.saga),
      fight: index + 1,
      fights: chapter.fights.length,
      icon: card.icon,
      card: card.card,
    };
  });
});

export function enemyForChapter(sagaId, stage) {
  const fights = ENEMIES.filter((enemy) => enemy.saga === sagaId);
  if (!fights.length) throw new Error(`missing chapter ${sagaId}`);
  const safe = Math.max(1, Math.floor(Number(stage) || 1));
  const index = (safe - 1) % fights.length;
  const loop = Math.floor((safe - 1) / fights.length);
  const base = fights[index];
  const saga = sagaById(base.saga);
  const hpScale = 1 + (safe - 1) * STAGE.hpStep;
  const atkScale = 1 + (safe - 1) * STAGE.atkStep;
  return {
    id: base.templateId,
    templateId: base.templateId,
    attr: base.attr,
    saga: base.saga,
    sagaName: saga.name,
    tactic: base.tactic,
    fight: base.fight,
    fights: base.fights,
    loop,
    stage: safe,
    name: loop > 0 ? `${base.name}＋${loop}` : base.name,
    hp: Math.max(1, Math.round(base.hp * hpScale)),
    atk: Math.max(1, Math.round(base.atk * atkScale)),
    icon: base.icon,
    card: base.card,
  };
}

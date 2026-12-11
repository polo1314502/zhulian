// 四個篇章分開挑戰。每一篇用自己的隊伍。
import { GAME_W } from '../config.js';
import { TACTICS } from '../battle-calc.js';
import { enemyForChapter } from '../data/enemies.js';
import { SAGAS } from '../data/roster.js';
import { Phaser } from '../phaser.js';
import { getState, readyTeam, update } from '../storage.js';
import { INK } from '../theme.js';
import { button, paintBackground, text } from '../ui.js';

export class ChapterScene extends Phaser.Scene {
  constructor() {
    super('Chapter');
  }

  create() {
    const state = getState();
    paintBackground(this);
    button(this, 56, 36, 84, 42, '返回', () => this.scene.start('Menu'));
    text(this, GAME_W / 2 + 16, 36, '篇章挑戰', 22, INK.text, 0.5, 0.5, true);
    text(this, GAME_W / 2, 74, '每篇只能帶該篇的 3 名角色', 13, INK.muted);

    SAGAS.forEach((saga, index) => {
      const enemy = enemyForChapter(saga.id, state.stages[saga.id]);
      const tactic = TACTICS[enemy.tactic];
      const ready = readyTeam(state, saga.id).length;
      const top = 108 + index * 172;
      const panel = this.add.graphics();
      panel.fillStyle(0x1c2230, 1);
      panel.fillRoundedRect(16, top, GAME_W - 32, 160, 14);
      const chapter = enemy.loop ? `${saga.name}＋${enemy.loop}` : saga.name;
      text(this, 32, top + 24, `${chapter}　${enemy.fight}/${enemy.fights}`, 16, INK.text, 0, 0.5, true);
      text(this, GAME_W - 32, top + 24, `隊伍 ${ready}/3`, 13, ready === 3 ? INK.text : INK.danger, 1, 0.5);
      text(this, 32, top + 54, enemy.name, 15, INK.text, 0, 0.5);
      text(this, 32, top + 80, `${tactic.name}：${tactic.line}`, 13, INK.muted, 0, 0.5);
      button(
        this,
        GAME_W - 86,
        top + 122,
        124,
        44,
        ready === 3 ? '挑戰' : '去編成',
        () => this.pick(saga.id, ready === 3),
        ready === 3 ? 'primary' : 'secondary',
      );
    });
  }

  pick(saga, ready) {
    if (!ready) {
      this.scene.start('Team', { saga });
      return;
    }
    update((state) => { state.battleSaga = saga; });
    this.scene.start('Battle', { saga });
  }
}

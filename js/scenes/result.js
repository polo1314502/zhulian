// 勝敗結算。獎勵已在戰鬥結束時寫入存檔。
import { GAME_W } from '../config.js';
import { Phaser } from '../phaser.js';
import { INK } from '../theme.js';
import { button, createOrb, paintBackground, text, unitPortrait } from '../ui.js';

export class ResultScene extends Phaser.Scene {
  constructor() {
    super('Result');
  }

  init(data) {
    this.result = data || {};
  }

  create() {
    const result = this.result;
    if (result.win == null) {
      this.scene.start('Menu');
      return;
    }
    paintBackground(this);
    const title = result.win ? '勝利' : '失敗';
    const titleColor = result.win ? '#ffc14a' : INK.danger;
    text(this, GAME_W / 2, 120, title, 48, titleColor, 0.5, 0.5, true);
    const marker = createOrb(this, result.win ? 'yellow' : 'purple', 36, GAME_W / 2, 210);
    if (result.enemyIcon) {
      unitPortrait(
        this,
        { icon: result.enemyIcon, templateId: result.enemyId },
        GAME_W / 2,
        210,
        72,
        72,
        { depth: 4, hide: marker },
      );
    }
    const chapter = result.sagaName
      ? `${result.loop ? `${result.sagaName}＋${result.loop}` : result.sagaName} ${result.fight}/${result.fights}`
      : `第 ${result.stage} 關`;
    const lines = [
      result.enemyName || '',
      chapter,
      `造成傷害 ${result.damage || 0}`,
      `回復 ${result.heal || 0}`,
      `最高 ${result.maxCombo || 0} Combo`,
      `${result.turns || 0} 回合`,
      result.win ? `獲得抽卡券 × ${result.tickets || 0}` : '沒有獲得抽卡券',
    ].join('\n');
    const body = text(this, GAME_W / 2, 280, lines, 18, INK.text, 0.5, 0);
    body.setLineSpacing(8);

    if (result.win) {
      button(this, GAME_W / 2, 640, 260, 58, '下一關', () => this.scene.start('Battle', { saga: result.saga }), 'primary');
    } else {
      button(this, GAME_W / 2, 640, 260, 58, '再戰', () => this.scene.start('Battle', { saga: result.saga }), 'primary');
    }
    button(this, GAME_W / 2, 716, 260, 54, '回主選單', () => this.scene.start('Menu'));
  }
}

// 主選單：出戰、抽卡、隊伍、設定。
import { GAME_VERSION, GAME_W } from '../config.js';
import { Phaser } from '../phaser.js';
import { Audio } from '../audio.js';
import { SAGAS } from '../data/roster.js';
import { getState, readyTeam } from '../storage.js';
import { COLOR_IDS, INK } from '../theme.js';
import { button, createOrb, paintBackground, soundToggle, text } from '../ui.js';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create() {
    const state = getState();
    Audio.setEnabled(state.sound);
    paintBackground(this);
    text(this, GAME_W / 2, 128, '珠連戰記', 40, INK.text, 0.5, 0.5, true);
    text(this, GAME_W / 2, 176, '拖曳珠子　連消制敵', 16, INK.muted);
    COLOR_IDS.forEach((color, index) => {
      createOrb(this, color, 16, GAME_W / 2 - 80 + index * 40, 224);
    });
    button(this, GAME_W / 2, 318, 280, 58, '出戰', () => this.scene.start('Chapter'), 'primary');
    button(this, GAME_W / 2, 392, 280, 58, '抽卡', () => this.scene.start('Gacha'));
    button(this, GAME_W / 2, 466, 280, 58, '隊伍編成', () => this.scene.start('Team'));
    button(this, GAME_W / 2, 540, 280, 58, '設定', () => this.scene.start('Settings'));
    soundToggle(this, GAME_W - 52, 36);
    text(this, GAME_W / 2, 620, '各篇章只能帶該篇的角色', 15, INK.muted);
    const ready = SAGAS.filter((saga) => readyTeam(state, saga.id).length === 3).length;
    text(this, GAME_W / 2, 700, `可挑戰 ${ready}/4 篇　　勝 ${state.wins}　敗 ${state.losses}`, 16, INK.text);
    text(this, GAME_W / 2, 732, `抽卡券 ${state.tickets}　　收藏 ${state.owned.length}`, 16, INK.muted);
    text(this, GAME_W / 2, 802, `v${GAME_VERSION}`, 12, INK.dim);
  }
}

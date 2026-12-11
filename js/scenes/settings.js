// 音效、盤面大小、操作說明、清除存檔。
import { GAME_W, MOVE_SECONDS, boardSpec } from '../config.js';
import { Phaser } from '../phaser.js';
import { Audio } from '../audio.js';
import { getState, resetState, update } from '../storage.js';
import { FONT, INK } from '../theme.js';
import { button, paintBackground, text } from '../ui.js';

const HELP = [
  '操作',
  '按住珠子拖到相鄰格，含斜角。',
  '放開後，橫向或直向 3 顆以上會消除。',
  '珠子落下若再連線，會計入連鎖。',
  '只點一下、沒有交換，不會結束回合。',
  '',
  '珠子',
  '火：傷害',
  '水：傷害，並獲得護盾',
  '木：回復，並造成少量傷害',
  '光、闇：傷害較高',
  '',
  '克制',
  '火克木，木克水，水克火。',
  '光與闇互相克制。',
  '克制 1.5 倍，被克 0.75 倍。',
  '',
  '篇章',
  '四篇分開打，隊伍只能放該篇角色。',
  '賽亞人：打克制色，同色兩人更痛。',
  '那美克：敵人每回合變強，木加水能減傷。',
  '沙魯：第三消起更痛，同色連消更強。',
  '布歐：別連續打同色，三色較不受罰。',
  '',
  MOVE_SECONDS > 0 ? `每回合有 ${MOVE_SECONDS} 秒。時間到也會結算。` : '目前沒有回合時間限制。',
].join('\n');

export class SettingsScene extends Phaser.Scene {
  constructor() {
    super('Settings');
  }

  create() {
    paintBackground(this);
    button(this, 56, 36, 84, 42, '返回', () => this.scene.start('Menu'));
    text(this, GAME_W / 2 + 16, 36, '設定', 22, INK.text, 0.5, 0.5, true);

    const sound = button(this, GAME_W / 2, 100, 260, 50, soundLabel(), () => {
      update((state) => { state.sound = !state.sound; });
      Audio.setEnabled(getState().sound);
      sound.setLabel(soundLabel());
    });

    const board = button(this, GAME_W / 2, 164, 260, 50, boardLabel(), () => {
      update((state) => { state.board = state.board === '7x6' ? '6x5' : '7x6'; });
      board.setLabel(boardLabel());
      this.note.setText('盤面於下一場戰鬥生效');
    });

    this.note = text(this, GAME_W / 2, 214, ' ', 13, INK.muted);
    const help = this.add.text(28, 228, HELP, {
      fontFamily: FONT,
      fontSize: '14px',
      color: INK.muted,
      lineSpacing: 3,
      wordWrap: { width: GAME_W - 56, useAdvancedWrap: true },
    });
    help.setOrigin(0, 0);

    let armed = false;
    const reset = button(this, GAME_W / 2, 742, 260, 50, '清除存檔', () => {
      if (!armed) {
        armed = true;
        reset.setLabel('再按一次，確認清除');
        this.time.delayedCall(4000, () => {
          if (!this.sys.isActive()) return;
          armed = false;
          reset.setLabel('清除存檔');
        });
        return;
      }
      resetState();
      this.scene.start('Menu');
    });
    text(this, GAME_W / 2, 788, '清除後回到 3 張 N 卡與抽卡券', 12, INK.dim);
    text(this, GAME_W / 2, 814, '允許的帳號在 js/config.js', 12, INK.dim);
  }
}

function soundLabel() {
  return getState().sound ? '音效：開' : '音效：關';
}

function boardLabel() {
  return `盤面 ${boardSpec(getState().board).label}`;
}

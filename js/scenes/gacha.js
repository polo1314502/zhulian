// 抽卡：四個篇章卡池。消耗抽卡券，或每日一次免費。
import { GAME_W, rateLabel } from '../config.js';
import { Phaser } from '../phaser.js';
import { Audio } from '../audio.js';
import { absorbPull, cardsInSaga, displayName, pullCharacter, SAGAS, sagaById, specialText } from '../data/roster.js';
import { allTeamUids, getState, todayKey, update } from '../storage.js';
import { ATTRS, INK, RARITY_COLOR, RARITY_HEX } from '../theme.js';
import { button, createOrb, paintBackground, text, unitPortrait } from '../ui.js';

const CARD_W = 180;
const CARD_H = 240;

export class GachaScene extends Phaser.Scene {
  constructor() {
    super('Gacha');
  }

  create() {
    paintBackground(this);
    button(this, 56, 36, 84, 42, '返回', () => this.scene.start('Menu'));
    text(this, GAME_W / 2 + 20, 36, '抽卡', 22, INK.text, 0.5, 0.5, true);
    this.pulling = false;
    this.reveal = null;
    this.saga = SAGAS[0].id;
    this.widgets = [];
    this.refresh();
  }

  refresh() {
    this.widgets.forEach((widget) => widget.destroy());
    this.widgets = [];
    const state = getState();
    const freeReady = state.lastFreePull !== todayKey();
    this.widgets.push(text(this, GAME_W / 2, 86, `抽卡券 ${state.tickets}`, 18, INK.text));

    if (!this.reveal) {
      this.widgets.push(text(this, GAME_W / 2, 114, rateLabel(), 12, INK.muted));
      SAGAS.forEach((saga, index) => {
        const col = index % 2;
        const row = Math.floor(index / 2);
        const x = col === 0 ? GAME_W / 2 - 90 : GAME_W / 2 + 90;
        const y = 172 + row * 56;
        this.widgets.push(button(
          this,
          x,
          y,
          168,
          46,
          saga.name,
          () => {
            this.saga = saga.id;
            this.refresh();
          },
          saga.id === this.saga ? 'primary' : 'secondary',
        ));
      });
      const saga = sagaById(this.saga);
      this.widgets.push(text(this, GAME_W / 2, 300, saga.name, 22, INK.text, 0.5, 0.5, true));
      this.widgets.push(text(
        this,
        GAME_W / 2,
        334,
        `${saga.blurb}　${cardsInSaga(saga.id).length} 張`,
        14,
        INK.muted,
      ));
      this.widgets.push(text(this, GAME_W / 2, 420, '花 1 張券抽卡。重複的卡會強化原卡', 15, INK.dim));
      const paid = button(this, GAME_W / 2, 620, 260, 58, '抽一次', () => this.pull(false), 'primary');
      paid.setEnabled(state.tickets > 0);
      const free = button(this, GAME_W / 2, 694, 260, 52, freeReady ? '每日免費' : '今日已免費', () => this.pull(true));
      free.setEnabled(freeReady);
      this.widgets.push(paid, free, text(this, GAME_W / 2, 760, freeReady ? '每天可免費抽 1 次' : '免費次數明天恢復', 14, INK.dim));
      return;
    }

    const unit = this.reveal;
    const saga = sagaById(unit.saga);
    this.widgets.push(text(this, GAME_W / 2, 114, saga.name, 14, INK.muted));
    const cardX = GAME_W / 2;
    const cardY = 268;
    const plate = this.add.graphics();
    plate.fillStyle(0x1c2230, 1);
    plate.fillRoundedRect(cardX - CARD_W / 2 - 6, cardY - CARD_H / 2 - 6, CARD_W + 12, CARD_H + 12, 12);
    plate.lineStyle(3, RARITY_HEX[unit.rarity] || 0xf0b429, 1);
    plate.strokeRoundedRect(cardX - CARD_W / 2 - 6, cardY - CARD_H / 2 - 6, CARD_W + 12, CARD_H + 12, 12);
    this.widgets.push({ destroy: () => plate.destroy() });
    const orb = createOrb(this, unit.attr, 36, cardX, cardY);
    this.widgets.push({ destroy: () => orb.destroy() });
    if (unit.card) {
      this.widgets.push(unitPortrait(this, unit, cardX, cardY, CARD_W, CARD_H, {
        source: 'card',
        depth: 3,
        hide: orb,
      }));
    }
    if (unit.rarity === 'LR' || unit.rarity === 'UR' || unit.rarity === 'SSR') {
      const ring = this.add.circle(cardX, cardY, 96);
      ring.setStrokeStyle(3, RARITY_HEX[unit.rarity], 0.9);
      ring.setFillStyle(0xffffff, 0);
      ring.setDepth(1);
      this.widgets.push({ destroy: () => { if (ring.active) ring.destroy(); } });
      this.tweens.add({
        targets: ring,
        scale: 1.35,
        alpha: 0,
        duration: 700,
        onComplete: () => { if (ring.active) ring.destroy(); },
      });
    }
    const rarity = text(this, GAME_W / 2, 404, unit.rarity, 26, RARITY_COLOR[unit.rarity], 0.5, 0, true);
    this.widgets.push({ destroy: () => rarity.destroy() });
    const nameTop = 404 + rarity.height + 2;
    const name = text(this, GAME_W / 2, nameTop, displayName(unit), 18, INK.text, 0.5, 0, true);
    name.setWordWrapWidth(330, true);
    this.widgets.push({ destroy: () => name.destroy() });
    const infoTop = nameTop + name.height + 8;
    const atkLine = unit.dupe
      ? `重複強化　攻擊 ${unit.atkBefore} → ${unit.atk}（+${unit.atkGain}）`
      : `${ATTRS[unit.attr].label}屬性　攻擊 ${unit.atk}`;
    this.widgets.push(text(this, GAME_W / 2, infoTop, atkLine, 16, unit.dupe ? '#ffd56a' : INK.muted, 0.5, 0));
    const skill = text(this, GAME_W / 2, infoTop + 26, unit.skill, 15, INK.text, 0.5, 0);
    skill.setWordWrapWidth(320, true);
    this.widgets.push({ destroy: () => skill.destroy() });
    const specialLine = specialText(unit);
    if (specialLine) {
      const special = text(this, GAME_W / 2, infoTop + 26 + skill.height + 6, specialLine, 14, INK.muted, 0.5, 0);
      special.setWordWrapWidth(320, true);
      this.widgets.push({ destroy: () => special.destroy() });
    }
    const again = button(this, GAME_W / 2, 680, 260, 54, '再抽一次', () => this.pull(false), 'primary');
    again.setEnabled(getState().tickets > 0);
    this.widgets.push(
      again,
      button(this, GAME_W / 2, 748, 260, 50, unit.dupe ? '強化完成' : '收入收藏', () => {
        this.reveal = null;
        this.refresh();
      }),
    );
  }

  pull(free) {
    if (this.pulling) return;
    const state = getState();
    if (free) {
      if (state.lastFreePull === todayKey()) return;
    } else if (state.tickets <= 0) return;
    this.pulling = true;
    try {
      const pulled = pullCharacter(Math.random, this.saga);
      let shown = null;
      update((next) => {
        if (free) next.lastFreePull = todayKey();
        else next.tickets -= 1;
        const result = absorbPull(next.owned, allTeamUids(next), pulled);
        next.owned = result.owned;
        shown = result;
      });
      Audio.gacha(pulled.rarity);
      this.reveal = {
        ...shown.unit,
        dupe: shown.dupe,
        atkBefore: shown.before,
        atkGain: shown.gain,
      };
      this.refresh();
    } finally {
      this.pulling = false;
    }
  }
}

// 四篇各一隊。只能放入該篇的角色。
import { GAME_W } from '../config.js';
import { TACTICS, tacticForSaga, teamShape } from '../battle-calc.js';
import { openRename } from '../dom.js';
import { Phaser } from '../phaser.js';
import { displayName, sagaById, specialText } from '../data/roster.js';
import { getState, sortedOwned, teamSlots, update } from '../storage.js';
import { ATTRS, FONT, INK } from '../theme.js';
import { button, paintBackground, text, unitCard } from '../ui.js';

const TABS = [
  ['saiyan', '賽亞人'],
  ['namek', '那美克'],
  ['cell', '沙魯'],
  ['buu', '布歐'],
];

export class TeamScene extends Phaser.Scene {
  constructor() {
    super('Team');
    this.saga = 'saiyan';
  }

  init(data) {
    if (data?.saga) this.saga = data.saga;
  }

  create() {
    this.selectedSlot = 0;
    this.focusUid = null;
    this.page = 0;
    paintBackground(this);
    button(this, 56, 36, 84, 42, '返回', () => this.scene.start('Menu'));
    text(this, GAME_W / 2 + 16, 36, '隊伍編成', 22, INK.text, 0.5, 0.5, true);
    const panel = this.add.graphics();
    panel.fillStyle(0x1c2230, 1);
    panel.fillRoundedRect(16, 218, GAME_W - 32, 132, 14);
    this.widgets = [];
    this.refresh();
  }

  refresh() {
    this.widgets.forEach((widget) => widget.destroy());
    this.widgets = [];
    const state = getState();
    const slots = teamSlots(state, this.saga);
    const owned = sortedOwned(state).filter((unit) => unit.saga === this.saga);
    const perPage = 9;
    const pages = Math.max(1, Math.ceil(owned.length / perPage));
    this.page = Math.max(0, Math.min(this.page, pages - 1));
    const focus = this.focusUnit(state, slots);
    const saga = sagaById(this.saga);
    const tactic = TACTICS[tacticForSaga(this.saga)];

    TABS.forEach(([id, label], index) => {
      this.widgets.push(button(this, 58 + index * 88, 80, 80, 36, label, () => {
        this.saga = id;
        this.page = 0;
        this.selectedSlot = 0;
        this.focusUid = null;
        this.refresh();
      }, id === this.saga ? 'primary' : 'secondary'));
    });
    this.widgets.push(text(
      this,
      GAME_W / 2,
      118,
      `${saga.name}　${tactic.name}　${teamShape(slots)}`,
      13,
      INK.muted,
    ));

    slots.forEach((unit, index) => {
      const x = 74 + index * 120;
      this.widgets.push(unitCard(this, x, 172, 110, 76, unit, {
        selected: index === this.selectedSlot,
        onClick: () => {
          this.selectedSlot = index;
          this.focusUid = unit?.uid || null;
          this.refresh();
        },
      }));
    });

    const special = focus ? specialText(focus) : '';
    const plus = focus?.plus ? `　強化 +${focus.plus}` : '';
    const body = focus
      ? `${displayName(focus)}　${ATTRS[focus.attr].label}　${focus.rarity}\n攻擊 ${focus.atk}${plus}\n${focus.skill}${special ? `\n${special}` : ''}`
      : `${tactic.line}\n這個格子是空的。從下方點這篇的角色放入。`;
    const detail = this.add.text(32, 228, body, {
      fontFamily: FONT,
      fontSize: '15px',
      color: INK.text,
      lineSpacing: 6,
      wordWrap: { width: GAME_W - 64, useAdvancedWrap: true },
    });
    this.widgets.push({ destroy: () => detail.destroy() });

    const slice = owned.slice(this.page * perPage, this.page * perPage + perPage);
    slice.forEach((unit, index) => {
      const col = index % 3;
      const row = Math.floor(index / 3);
      const x = 74 + col * 120;
      const y = 412 + row * 104;
      this.widgets.push(unitCard(this, x, y, 110, 100, unit, {
        compact: true,
        selected: unit.uid === this.focusUid,
        onClick: () => this.assign(unit.uid),
      }));
    });
    if (!owned.length) {
      this.widgets.push(text(this, GAME_W / 2, 460, `這篇還沒有角色。到抽卡選${saga.name}`, 15, INK.muted));
    }

    this.widgets.push(button(this, 108, 720, 150, 46, '改名', () => this.rename()));
    this.widgets.push(button(this, 282, 720, 150, 46, '恢復原名', () => this.clearName()));
    this.widgets.push(button(this, 78, 772, 100, 42, '上頁', () => {
      this.page -= 1;
      this.refresh();
    }));
    this.widgets.push(text(this, GAME_W / 2, 772, `${this.page + 1} / ${pages}`, 15, INK.muted));
    this.widgets.push(button(this, 312, 772, 100, 42, '下頁', () => {
      this.page += 1;
      this.refresh();
    }));
  }

  focusUnit(state, slots) {
    if (this.focusUid) return state.owned.find((unit) => unit.uid === this.focusUid) || null;
    return slots[this.selectedSlot];
  }

  assign(uid) {
    const unit = getState().owned.find((item) => item.uid === uid);
    if (!unit || unit.saga !== this.saga) return;
    update((state) => {
      state.teams[this.saga] = state.teams[this.saga].map((slot) => (slot === uid ? null : slot));
      state.teams[this.saga][this.selectedSlot] = uid;
    });
    this.focusUid = uid;
    this.selectedSlot = (this.selectedSlot + 1) % 3;
    this.refresh();
  }

  rename() {
    const state = getState();
    const unit = this.focusUnit(state, teamSlots(state, this.saga));
    if (!unit) return;
    openRename(displayName(unit), (name) => {
      update((next) => {
        const found = next.owned.find((item) => item.uid === unit.uid);
        if (found) found.customName = name;
      });
      this.refresh();
    });
  }

  clearName() {
    const state = getState();
    const unit = this.focusUnit(state, teamSlots(state, this.saga));
    if (!unit) return;
    update((next) => {
      const found = next.owned.find((item) => item.uid === unit.uid);
      if (found) found.customName = '';
    });
    this.refresh();
  }
}

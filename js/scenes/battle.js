// 戰鬥：拖曳珠子、連消、結算傷害，再換敵人攻擊。點角色小圖放必殺。
import { GAME_H, GAME_W, MOVE_SECONDS, SPECIAL, boardSpec, ticketReward } from '../config.js';
import { Board, dragSwap, resolveBoard } from '../board.js';
import { availableSpecial, enemyStrike, leadColor, playerMaxHp, specialBadge, specialDamage, summarizeTurn, TACTICS, weaknessOf } from '../battle-calc.js';
import { enemyForChapter } from '../data/enemies.js';
import { displayName } from '../data/roster.js';
import { Phaser } from '../phaser.js';
import { Audio } from '../audio.js';
import { getState, readyTeam, update } from '../storage.js';
import { ATTRS, COLOR_IDS, INK, RARITY_COLOR } from '../theme.js';
import { button, clip, createOrb, hpBar, paintBackground, soundToggle, text, unitPortrait } from '../ui.js';

const TEAM_Y = 74;
const CARD_TOP = 204;
const BOARD_LIMIT = GAME_H - 108;

export class BattleScene extends Phaser.Scene {
  constructor() {
    super('Battle');
  }

  init(data) {
    this.sagaId = data?.saga || null;
  }

  create() {
    const requested = this.sagaId || getState().battleSaga || 'saiyan';
    const sagaId = getState().stages?.[requested] ? requested : 'saiyan';
    update((state) => { state.battleSaga = sagaId; });
    const team = readyTeam(getState(), sagaId).map((unit) => ({ ...unit }));
    if (team.length < 3) {
      this.scene.start('Chapter');
      return;
    }
    this.alive = true;
    this.busy = false;
    this.ended = false;
    this.drag = null;
    this.suppressClick = false;
    this.timerOn = false;
    this.timerExpired = false;
    this.turns = 0;
    this.specialSpent = team.map(() => ({ super: false, ultra: false }));
    this.damageDealt = 0;
    this.healTotal = 0;
    this.maxCombo = 0;
    this.team = team;
    this.lastColor = '';
    this.enemy = enemyForChapter(sagaId, getState().stages[sagaId]);
    this.tactic = this.enemy.tactic;
    this.enemyMax = this.enemy.hp;
    this.enemyHp = this.enemy.hp;
    this.playerMax = playerMaxHp(team);
    this.playerHp = this.playerMax;
    this.sprites = new Map();

    const spec = boardSpec(getState().board);
    this.board = new Board({ cols: spec.cols, rows: spec.rows, colors: COLOR_IDS });
    this.board.fill();
    this.layout(spec.cols, spec.rows);

    paintBackground(this);
    this.drawHud();
    this.drawBoardBack();
    this.syncSprites();
    this.refreshBars();
    this.refreshSpecials();
    this.setLog(TACTICS[this.tactic]?.line || '拖珠消除');

    this.input.on('pointerdown', this.beginDrag, this);
    this.input.on('pointermove', this.moveDrag, this);
    this.input.on('pointerup', this.endDrag, this);
    this.input.on('pointerupoutside', this.endDrag, this);
    this.events.once('shutdown', () => {
      this.alive = false;
      this.timerOn = false;
    });
    this.openArm = this.time.delayedCall(450, () => {
      if (this.alive && !this.busy) this.startTimer();
    });
  }

  layout(cols, rows) {
    const widthCell = Math.floor((GAME_W - 16) / cols);
    const wantCell = Math.min(widthCell, rows >= 6 ? 46 : 54);
    const boardH = wantCell * rows;
    const boardTop = BOARD_LIMIT - boardH;
    this.cell = wantCell;
    this.boardW = this.cell * cols;
    this.boardH = boardH;
    this.originX = Math.floor((GAME_W - this.boardW) / 2);
    this.originY = boardTop;
    this.radius = Math.max(13, Math.floor(this.cell * 0.36));
    const cardH = boardTop - 12 - CARD_TOP;
    this.cardH = cardH;
    this.cardW = Math.min(210, Math.round(cardH * 426 / 568));
    this.cardX = Math.floor(GAME_W / 2);
    this.cardY = CARD_TOP + Math.floor(cardH / 2);
  }

  drawHud() {
    const retreat = button(this, 52, 30, 76, 40, '撤退', () => this.leave('Menu'));
    retreat.setDepth(8);
    const chapter = this.enemy.loop
      ? `${this.enemy.sagaName}＋${this.enemy.loop}`
      : this.enemy.sagaName;
    const title = text(
      this,
      GAME_W / 2,
      30,
      `${chapter} ${this.enemy.fight}/${this.enemy.fights}`,
      16,
      INK.text,
      0.5,
      0.5,
      true,
    );
    title.setDepth(9);
    soundToggle(this, GAME_W - 52, 30).setDepth(8);

    this.drawEnemyCard();

    this.allyRings = [];
    this.allyBadges = [];
    this.team.forEach((unit, index) => {
      const x = 78 + index * 116;
      const ring = this.add.graphics();
      ring.setDepth(8);
      this.allyRings.push(ring);
      const orb = createOrb(this, unit.attr, 16, x, TEAM_Y);
      orb.setDepth(8);
      if (unit.icon) unitPortrait(this, unit, x, TEAM_Y, 36, 36, { depth: 9, hide: orb });
      const label = text(this, x, 100, clip(displayName(unit), 6), 12, RARITY_COLOR[unit.rarity] || INK.text);
      label.setDepth(10);
      const badge = text(this, x, 116, '', 11, INK.muted);
      badge.setDepth(10);
      this.allyBadges.push(badge);
      const zone = this.add.zone(x, 96, 104, 76).setInteractive({ useHandCursor: true });
      zone.setDepth(12);
      let pressed = false;
      zone.on('pointerdown', () => { pressed = true; });
      zone.on('pointerupoutside', () => { pressed = false; });
      zone.on('pointerup', () => {
        if (!pressed) return;
        pressed = false;
        if (this.suppressClick) return;
        this.castSpecial(index);
      });
    });

    this.hpText = text(this, 20, 138, '', 14, INK.text, 0, 0.5);
    this.hpText.setDepth(9);
    this.shieldText = text(this, GAME_W - 20, 138, '', 14, INK.shield, 1, 0.5);
    this.shieldText.setDepth(9);
    this.playerBar = hpBar(this, 20, 154, GAME_W - 40, 12, 0x2fbf71);
    this.turnLabel = text(this, 20, 172, '', 13, INK.muted, 0, 0.5);
    this.turnLabel.setDepth(9);
    this.timerLabel = text(this, GAME_W - 20, 172, '', 13, INK.muted, 1, 0.5);
    this.timerLabel.setDepth(9);
    const timerBg = this.add.graphics();
    timerBg.setDepth(8);
    timerBg.fillStyle(0x0c0f14, 1);
    timerBg.fillRoundedRect(20, 184, GAME_W - 40, 6, 3);
    this.timerFill = this.add.rectangle(22, 187, GAME_W - 44, 4, 0xf0b429).setOrigin(0, 0.5);
    this.timerFill.setDepth(8);
    this.refreshSpecials();
  }

  drawEnemyCard() {
    const x = this.cardX;
    const y = this.cardY;
    const w = this.cardW;
    const h = this.cardH;
    const plate = this.add.graphics();
    plate.setDepth(6);
    plate.fillStyle(0x141924, 1);
    plate.fillRoundedRect(x - w / 2 - 6, y - h / 2 - 6, w + 12, h + 12, 16);
    plate.lineStyle(3, ATTRS[this.enemy.attr].hex, 1);
    plate.strokeRoundedRect(x - w / 2 - 6, y - h / 2 - 6, w + 12, h + 12, 16);
    this.enemyOrb = createOrb(this, this.enemy.attr, Math.round(Math.min(w, h) * 0.22), x, y - 16);
    this.enemyOrb.setDepth(7);
    this.enemyVisual = this.enemyOrb;
    if (this.enemy.card) {
      unitPortrait(this, this.enemy, x, y, w, h, {
        source: 'card',
        depth: 8,
        hide: this.enemyOrb,
        onImage: (image) => { this.enemyVisual = image; },
      });
    }
    const bottom = y + h / 2;
    const strip = this.add.graphics();
    strip.setDepth(9);
    strip.fillStyle(0x07090d, 0.82);
    strip.fillRoundedRect(x - w / 2, bottom - 74, w, 74, { tl: 0, tr: 0, bl: 12, br: 12 });
    const weak = weaknessOf(this.enemy.attr);
    const weakLabel = weak ? ATTRS[weak].label : '無';
    const name = text(this, x, bottom - 60, clip(this.enemy.name, 12), 16, INK.text, 0.5, 0.5, true);
    name.setDepth(10);
    const sub = text(
      this,
      x,
      bottom - 42,
      `${ATTRS[this.enemy.attr].label}屬性　受${weakLabel}克制　攻 ${this.enemy.atk}`,
      12,
      INK.muted,
    );
    sub.setDepth(10);
    this.enemyBar = hpBar(this, x - w / 2 + 10, bottom - 26, w - 20, 10, 0xe23d3d, 10);
    this.enemyHpText = text(this, x, bottom - 10, '', 12, INK.muted);
    this.enemyHpText.setDepth(10);
  }

  drawBoardBack() {
    const g = this.add.graphics();
    g.setDepth(0);
    g.fillStyle(0x181d28, 1);
    g.fillRoundedRect(this.originX - 8, this.originY - 8, this.boardW + 16, this.boardH + 16, 18);
    for (let r = 0; r < this.board.rows; r += 1) {
      for (let c = 0; c < this.board.cols; c += 1) {
        g.fillStyle(0x10141c, 1);
        g.fillRoundedRect(
          this.originX + c * this.cell + 3,
          this.originY + r * this.cell + 3,
          this.cell - 6,
          this.cell - 6,
          8,
        );
      }
    }
    const panelTop = this.originY + this.boardH + 12;
    g.fillStyle(0x1c2230, 1);
    g.fillRoundedRect(16, panelTop, GAME_W - 32, 86, 14);
    this.logText = text(this, GAME_W / 2, panelTop + 16, '', 15, INK.text, 0.5, 0);
    this.logText.setWordWrapWidth(GAME_W - 56, true);
    this.logText.setDepth(4);
    const rule = text(this, GAME_W / 2, panelTop + 58, TACTICS[this.tactic].line, 13, INK.dim);
    rule.setDepth(4);
  }

  cellCenter(r, c) {
    return {
      x: this.originX + c * this.cell + this.cell / 2,
      y: this.originY + r * this.cell + this.cell / 2,
    };
  }

  cellAt(x, y) {
    if (x < this.originX || y < this.originY || x >= this.originX + this.boardW || y >= this.originY + this.boardH) {
      return null;
    }
    const c = Math.floor((x - this.originX) / this.cell);
    const r = Math.floor((y - this.originY) / this.cell);
    if (!this.board.inBounds(r, c)) return null;
    return { r, c };
  }

  update(_time, delta) {
    if (this.wantSwap) {
      this.wantSwap = false;
      Audio.swap();
    }
    if (!this.alive || !this.timerOn || this.busy || document.hidden) return;
    this.timeLeft -= Math.min(delta, 100);
    if (this.timeLeft <= 0) {
      this.expireTime();
      return;
    }
    this.drawTimer();
  }

  startTimer() {
    if (!this.alive) return;
    if (!MOVE_SECONDS) {
      this.timerOn = false;
      this.timerLabel.setText('無時限');
      this.timerFill.setScale(1, 1);
      this.timerFill.setFillStyle(0xf0b429);
      return;
    }
    this.timeLeft = MOVE_SECONDS * 1000;
    this.timerOn = true;
    this.timerShown = '';
    this.drawTimer();
  }

  drawTimer() {
    const ratio = Math.max(0, this.timeLeft / (MOVE_SECONDS * 1000));
    this.timerFill.setScale(Math.max(0.001, ratio), 1);
    const urgent = ratio < 0.3;
    if (urgent !== this.timerUrgent) {
      this.timerUrgent = urgent;
      this.timerFill.setFillStyle(urgent ? 0xd64545 : 0xf0b429);
    }
    // 拖曳中不重畫倒數文字。setText 會重製貼圖，手指還按著時會頓。
    if (this.drag) return;
    const label = `${(Math.max(0, this.timeLeft) / 1000).toFixed(1)} 秒`;
    if (label !== this.timerShown) {
      this.timerShown = label;
      this.timerLabel.setText(label);
    }
  }

  expireTime() {
    if (!this.alive || this.busy) return;
    this.timerOn = false;
    this.timeLeft = 0;
    this.timerExpired = true;
    if (this.drag) this.endDrag({ id: this.drag.pointerId });
    else this.resolveTurn();
    this.drawTimer();
  }

  beginDrag(pointer) {
    if (!this.alive || this.busy || this.drag) return;
    const cell = this.cellAt(pointer.x, pointer.y);
    if (!cell) return;
    const orb = this.board.get(cell.r, cell.c);
    if (!orb) return;
    Audio.unlock();
    this.suppressClick = true;
    this.drag = { uid: orb.uid, r: cell.r, c: cell.c, moved: false, pointerId: pointer.id };
    const sprite = this.sprites.get(orb.uid);
    if (!sprite) return;
    sprite.setDepth(20);
    sprite.setScale(1.06);
    sprite.setPosition(pointer.x, pointer.y);
  }

  moveDrag(pointer) {
    if (!this.drag || pointer.id !== this.drag.pointerId || !this.alive || this.busy) return;
    const sprite = this.sprites.get(this.drag.uid);
    if (sprite) {
      const x = Math.max(this.originX, Math.min(this.originX + this.boardW, pointer.x));
      const y = Math.max(this.originY, Math.min(this.originY + this.boardH, pointer.y));
      sprite.setPosition(x, y);
    }
    const cell = this.cellAt(pointer.x, pointer.y);
    if (!cell || (cell.r === this.drag.r && cell.c === this.drag.c)) return;
    const result = dragSwap(this.board, { r: this.drag.r, c: this.drag.c }, cell);
    if (!result.swaps.length) return;
    this.drag.moved = true;
    this.drag.r = result.end.r;
    this.drag.c = result.end.c;
    this.wantSwap = true;
    this.placeSwaps(result.swaps);
  }

  endDrag(pointer) {
    if (!this.drag) return;
    if (pointer && pointer.id !== this.drag.pointerId) return;
    const moved = this.drag.moved;
    const expired = this.timerExpired;
    const uid = this.drag.uid;
    this.drag = null;
    const sprite = this.sprites.get(uid);
    if (sprite) {
      sprite.setDepth(2);
      sprite.setScale(1);
    }
    this.snapSprites();
    if (this.timerOn) this.drawTimer();
    this.suppressClick = true;
    this.time.delayedCall(40, () => { this.suppressClick = false; });
    if (moved || expired) this.resolveTurn();
  }

  snapSprites(exceptUid) {
    for (let r = 0; r < this.board.rows; r += 1) {
      for (let c = 0; c < this.board.cols; c += 1) {
        const orb = this.board.get(r, c);
        if (!orb || orb.uid === exceptUid) continue;
        const sprite = this.sprites.get(orb.uid);
        if (!sprite) continue;
        const pos = this.cellCenter(r, c);
        if (sprite.x !== pos.x || sprite.y !== pos.y) sprite.setPosition(pos.x, pos.y);
      }
    }
  }

  placeSwaps(swaps) {
    const held = this.drag?.uid;
    for (let i = 0; i < swaps.length; i += 1) {
      this.placeCell(swaps[i].from.r, swaps[i].from.c, held);
      this.placeCell(swaps[i].to.r, swaps[i].to.c, held);
    }
  }

  placeCell(r, c, exceptUid) {
    const orb = this.board.get(r, c);
    if (!orb || orb.uid === exceptUid) return;
    const sprite = this.sprites.get(orb.uid);
    if (!sprite) return;
    const pos = this.cellCenter(r, c);
    if (sprite.x !== pos.x || sprite.y !== pos.y) sprite.setPosition(pos.x, pos.y);
  }

  syncSprites() {
    const live = new Set();
    for (let r = 0; r < this.board.rows; r += 1) {
      for (let c = 0; c < this.board.cols; c += 1) {
        const orb = this.board.get(r, c);
        if (!orb) continue;
        live.add(orb.uid);
        const pos = this.cellCenter(r, c);
        let sprite = this.sprites.get(orb.uid);
        if (!sprite || sprite.getData('color') !== orb.color) {
          sprite?.destroy();
          sprite = createOrb(this, orb.color, this.radius, pos.x, pos.y);
          this.sprites.set(orb.uid, sprite);
        } else {
          sprite.setPosition(pos.x, pos.y);
          sprite.setScale(1);
          sprite.setAlpha(1);
          sprite.setDepth(2);
        }
      }
    }
    for (const [uid, sprite] of this.sprites) {
      if (live.has(uid)) continue;
      sprite.destroy();
      this.sprites.delete(uid);
    }
  }

  async resolveTurn() {
    if (this.busy || !this.alive) return;
    this.busy = true;
    this.timerOn = false;
    if (this.openArm) {
      this.openArm.remove(false);
      this.openArm = null;
    }
    this.turns += 1;
    const steps = resolveBoard(this.board);
    const summary = summarizeTurn(steps, this.team, this.enemy.attr, {
      tactic: this.tactic,
      lastColor: this.lastColor,
    });
    this.maxCombo = Math.max(this.maxCombo, summary.maxCombo);
    for (let i = 0; i < steps.length; i += 1) {
      if (!this.alive) return;
      await this.animateClear(steps[i]);
      if (!this.alive) return;
      await this.animateDrop(steps[i]);
    }
    if (!this.alive) return;
    this.syncSprites();
    await this.applySummary(summary);
    if (!this.alive) return;
    this.refreshSpecials();
    this.busy = false;
    this.timerExpired = false;
    this.startTimer();
  }

  async animateClear(step) {
    const clearing = step.clearedUids.map((uid) => this.sprites.get(uid)).filter(Boolean);
    this.showCombo(step.combo);
    Audio.match(step.combo);
    if (step.combo >= 4 && this.alive) this.cameras.main.shake(50, 0.0012);
    if (!clearing.length) return;
    await tweenTo(this, clearing, { scale: 0.2, alpha: 0, duration: 150 });
    if (!this.alive) return;
    clearing.forEach((sprite) => sprite.destroy());
    step.clearedUids.forEach((uid) => this.sprites.delete(uid));
  }

  async animateDrop(step) {
    if (!this.alive) return;
    const jobs = [];
    step.placed.forEach((item) => {
      const target = this.cellCenter(item.r, item.c);
      let sprite = this.sprites.get(item.uid);
      if (!sprite || sprite.getData('color') !== item.color) {
        sprite?.destroy();
        const start = this.cellCenter(item.fromR, item.fromC);
        sprite = createOrb(this, item.color, this.radius, start.x, start.y);
        this.sprites.set(item.uid, sprite);
      }
      const dist = Math.abs(item.r - item.fromR) + Math.abs(item.c - item.fromC);
      if (dist === 0) sprite.setPosition(target.x, target.y);
      else jobs.push({ sprite, target, dist });
    });
    if (!jobs.length) return;
    const duration = Math.min(380, 130 + Math.max(...jobs.map((job) => job.dist)) * 28);
    await Promise.all(jobs.map((job) => tweenTo(this, job.sprite, {
      x: job.target.x,
      y: job.target.y,
      duration,
      ease: 'Cubic.easeIn',
    })));
  }

  showCombo(combo) {
    if (this.comboText?.active) this.comboText.destroy();
    const x = this.originX + this.boardW / 2;
    const y = this.originY + this.boardH / 2;
    const node = text(this, x, y, `${combo} Combo`, 34, '#ffd56a', 0.5, 0.5, true);
    node.setDepth(30);
    node.setScale(0.7);
    this.comboText = node;
    this.tweens.add({
      targets: node,
      scale: 1,
      duration: 140,
      ease: 'Back.easeOut',
      onComplete: () => {
        if (!node.active) return;
        this.tweens.add({
          targets: node,
          alpha: 0,
          y: y - 28,
          delay: 140,
          duration: 200,
          onComplete: () => { if (node.active) node.destroy(); },
        });
      },
    });
  }

  async applySummary(summary) {
    if (!this.alive) return;
    this.enemyHp = Math.max(0, this.enemyHp - summary.totalDamage);
    this.playerHp = Math.min(this.playerMax, this.playerHp + summary.totalHeal);
    this.damageDealt += summary.totalDamage;
    this.healTotal += summary.totalHeal;
    this.refreshBars();
    this.shieldText.setText(summary.totalShield > 0 ? `護盾 ${summary.totalShield}` : '');
    this.setLog(this.summaryLine(summary));
    if (summary.totalDamage > 0) {
      Audio.hit();
      this.floatText(this.cardX, this.cardY - this.cardH * 0.18, `-${summary.totalDamage}`, '#ffd0d0');
      this.punchEnemy();
    }
    if (summary.totalHeal > 0) {
      Audio.heal();
      this.floatText(86, 138, `+${summary.totalHeal}`, INK.heal);
    }
    await wait(this, summary.maxCombo ? 420 : 280);
    if (!this.alive) return;
    if (this.enemyHp <= 0) {
      await this.finish(true);
      return;
    }
    const strike = enemyStrike(this.enemy.atk, this.turns, this.tactic, this.team);
    const hit = Math.max(0, strike - summary.totalShield);
    const lead = leadColor(summary);
    if (lead) this.lastColor = lead;
    this.floatText(GAME_W - 78, 154, hit > 0 ? `-${hit}` : '擋下', hit > 0 ? '#ffb4b4' : INK.shield);
    if (hit > 0) {
      Audio.hit();
      this.cameras.main.shake(70, 0.002);
    }
    this.playerHp = Math.max(0, this.playerHp - hit);
    this.shieldText.setText('');
    this.refreshBars();
    await wait(this, 320);
    if (!this.alive) return;
    if (this.playerHp <= 0) await this.finish(false);
  }

  summaryLine(summary) {
    const base = !summary.maxCombo
      ? '沒有消除，敵人發動攻擊'
      : `${summary.maxCombo} Combo　傷害 ${summary.totalDamage}　回復 ${summary.totalHeal}　護盾 ${summary.totalShield}`;
    const suppressed = this.tactic === 'shift' && this.lastColor
      && summary.combos?.some((combo) => combo.parts?.some((part) => part.color === this.lastColor));
    if (suppressed) return `${base}　${ATTRS[this.lastColor].label}被壓制`;
    if (this.tactic === 'endure' && this.turns > 1) return `${base}　敵攻上升`;
    return base;
  }

  refreshBars() {
    this.enemyBar.set(this.enemyHp / this.enemyMax);
    this.enemyHpText.setText(`${this.enemyHp} / ${this.enemyMax}`);
    const ratio = this.playerMax ? this.playerHp / this.playerMax : 0;
    this.playerBar.set(ratio, ratio < 0.3 ? 0xd64545 : 0x2fbf71);
    this.hpText.setText(`我方 ${this.playerHp} / ${this.playerMax}`);
  }

  setLog(value) {
    this.logText?.setText(value);
  }

  playingTurn() {
    return this.turns + 1;
  }

  refreshSpecials() {
    const turn = this.playingTurn();
    this.turnLabel?.setText(`第${turn}回合`);
    this.team.forEach((unit, index) => {
      const badge = specialBadge(unit, turn, this.specialSpent[index]);
      const node = this.allyBadges[index];
      node?.setText(badge.text);
      node?.setColor(badge.kind === 'ultra' ? '#ffb15a' : badge.kind === 'super' ? '#ffd56a' : INK.muted);
      this.paintAllyRing(index, badge);
    });
  }

  paintAllyRing(index, badge) {
    const g = this.allyRings[index];
    if (!g) return;
    const x = 78 + index * 116;
    g.clear();
    const color = badge.kind === 'ultra' ? 0xff8a3d : badge.kind === 'super' ? 0xf0b429 : 0x3a465c;
    g.lineStyle(badge.ready ? 3 : 2, color, badge.ready ? 1 : 0.75);
    g.strokeCircle(x, TEAM_Y, 22);
  }

  async castSpecial(index) {
    if (!this.alive || this.busy || this.ended || this.drag) return;
    const unit = this.team[index];
    const spent = this.specialSpent[index];
    const turn = this.playingTurn();
    const move = availableSpecial(unit, turn, spent);
    if (!move) {
      const ultra = String(unit?.ultra || '').trim();
      if (!spent.super && turn < SPECIAL.superTurn) this.setLog(`第${SPECIAL.superTurn}回合起可放必殺`);
      else if (ultra && !spent.ultra && turn < SPECIAL.ultraTurn) this.setLog(`第${SPECIAL.ultraTurn}回合起可放超必殺`);
      else this.setLog('這名角色的必殺已放完');
      return;
    }
    this.busy = true;
    this.timerOn = false;
    spent[move.kind] = true;
    this.refreshSpecials();
    Audio.unlock();
    Audio.special(move.kind === 'ultra');
    const damage = specialDamage(unit, this.enemy.attr, move.kind, {
      tactic: this.tactic,
      team: this.team,
      lastColor: this.lastColor,
    });
    if (damage > 0) this.lastColor = unit.attr;
    await this.showMoveCard(unit, move);
    if (!this.alive) return;
    const follow = availableSpecial(unit, this.playingTurn(), spent);
    const kindLabel = move.kind === 'ultra' ? '超必殺' : '必殺';
    const extra = follow ? `　還可再放${follow.kind === 'ultra' ? '超必殺' : '必殺'}` : '';
    this.setLog(`${displayName(unit)}　${kindLabel} ${move.name}　傷害 ${damage}${extra}`);
    const defeated = await this.applySpecialDamage(damage, move.kind);
    if (!this.alive || defeated) return;
    this.busy = false;
    this.refreshSpecials();
    this.resumeTimer();
  }

  async showMoveCard(unit, move) {
    const depth = 80;
    const x = GAME_W / 2;
    const y = GAME_H / 2 - 16;
    const w = 180;
    const h = 240;
    const dim = this.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x05070c, 0.78).setDepth(depth);
    const plate = this.add.graphics();
    plate.setDepth(depth + 1);
    plate.fillStyle(0x1c2230, 1);
    plate.fillRoundedRect(x - w / 2 - 8, y - h / 2 - 8, w + 16, h + 16, 16);
    plate.lineStyle(4, move.kind === 'ultra' ? 0xff8a3d : 0xf0b429, 1);
    plate.strokeRoundedRect(x - w / 2 - 8, y - h / 2 - 8, w + 16, h + 16, 16);
    const orb = createOrb(this, unit.attr, 46, x, y);
    orb.setDepth(depth + 2);
    let shot = null;
    const portrait = unitPortrait(this, unit, x, y, w, h, {
      source: 'card',
      depth: depth + 3,
      hide: orb,
      onImage: (image) => { shot = image; },
    });
    const title = text(
      this,
      x,
      y - h / 2 - 34,
      move.kind === 'ultra' ? '超必殺' : '必殺',
      28,
      move.kind === 'ultra' ? '#ffb15a' : '#ffd56a',
      0.5,
      0.5,
      true,
    );
    title.setDepth(depth + 4);
    const caption = text(this, x, y + h / 2 + 30, move.name, 18, INK.text, 0.5, 0.5, true);
    caption.setDepth(depth + 4);
    caption.setWordWrapWidth(300, true);
    title.setScale(0.86);
    this.tweens.add({ targets: title, scale: 1, duration: 180, ease: 'Back.easeOut' });
    await wait(this, move.kind === 'ultra' ? 900 : 700);
    const nodes = [dim, plate, orb, title, caption, shot];
    if (!this.alive) {
      portrait.destroy();
      nodes.forEach((node) => { if (node?.active) node.destroy(); });
      return;
    }
    const fading = nodes.filter((node) => node?.active);
    await tweenTo(this, fading, { alpha: 0, duration: 180 });
    portrait.destroy();
    fading.forEach((node) => { if (node.active) node.destroy(); });
  }

  async applySpecialDamage(damage, kind) {
    if (!this.alive) return true;
    this.enemyHp = Math.max(0, this.enemyHp - damage);
    this.damageDealt += damage;
    this.refreshBars();
    if (damage > 0) {
      Audio.hit();
      this.floatText(this.cardX, this.cardY - this.cardH * 0.18, `-${damage}`, '#ffd0d0');
      this.punchEnemy();
      if (kind === 'ultra') this.cameras.main.shake(80, 0.003);
    }
    await wait(this, 260);
    if (!this.alive) return true;
    if (this.enemyHp <= 0) {
      await this.finish(true, this.playingTurn());
      return true;
    }
    return false;
  }

  punchEnemy() {
    const target = this.enemyVisual;
    if (!target?.active) return;
    this.tweens.add({
      targets: target,
      scaleX: target.scaleX * 1.05,
      scaleY: target.scaleY * 1.05,
      yoyo: true,
      duration: 80,
    });
  }

  resumeTimer() {
    if (!this.alive || this.busy || this.ended || this.openArm) return;
    if (!MOVE_SECONDS) {
      this.timerOn = false;
      this.timerLabel.setText('無時限');
      this.timerFill.setScale(1, 1);
      return;
    }
    if (this.timeLeft == null) {
      this.startTimer();
      return;
    }
    if (this.timeLeft <= 0) {
      this.expireTime();
      return;
    }
    this.timerOn = true;
    this.drawTimer();
  }

  floatText(x, y, value, color) {
    const node = text(this, x, y, value, 22, color, 0.5, 0.5, true);
    node.setDepth(40);
    this.tweens.add({
      targets: node,
      y: y - 16,
      duration: 520,
      ease: 'Cubic.easeOut',
      onComplete: () => node.destroy(),
    });
  }

  async finish(win, turnCount = this.turns) {
    if (!this.alive) return;
    const saga = this.enemy.saga;
    const stage = getState().stages[saga];
    let tickets = 0;
    if (win) {
      tickets = ticketReward(stage);
      update((state) => {
        state.wins += 1;
        state.stages[saga] += 1;
        state.tickets += tickets;
      });
      Audio.win();
    } else {
      update((state) => { state.losses += 1; });
      Audio.lose();
    }
    await wait(this, 480);
    if (!this.alive) return;
    this.leave('Result', {
      win,
      stage,
      saga,
      sagaName: this.enemy.sagaName,
      fight: this.enemy.fight,
      fights: this.enemy.fights,
      loop: this.enemy.loop,
      enemyName: this.enemy.name,
      enemyIcon: this.enemy.icon,
      enemyId: this.enemy.templateId,
      damage: this.damageDealt,
      heal: this.healTotal,
      maxCombo: this.maxCombo,
      turns: turnCount,
      tickets,
    });
  }

  leave(key, data) {
    if (!this.alive) return;
    this.alive = false;
    this.ended = true;
    this.timerOn = false;
    this.drag = null;
    this.scene.start(key, data);
  }
}

function once(fn) {
  let done = false;
  return () => {
    if (done) return;
    done = true;
    fn();
  };
}

function wait(scene, ms) {
  return new Promise((resolve) => {
    const finish = once(resolve);
    const onShutdown = () => finish();
    scene.events.once('shutdown', onShutdown);
    scene.time.delayedCall(ms, () => {
      scene.events.off('shutdown', onShutdown);
      finish();
    });
  });
}

function tweenTo(scene, targets, props) {
  return new Promise((resolve) => {
    const finish = once(resolve);
    const list = Array.isArray(targets) ? targets : [targets];
    if (!list.length) {
      finish();
      return;
    }
    scene.tweens.add({
      targets,
      ...props,
      onComplete: finish,
      onStop: finish,
    });
  });
}

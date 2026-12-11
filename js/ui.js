// 按鈕、珠子、血條。點擊用 Zone，避免文字擋住觸控。
import { GAME_H, GAME_W } from './config.js';
import { Audio } from './audio.js';
import { displayName } from './data/roster.js';
import { getState, update } from './storage.js';
import { ATTRS, FONT, INK, RARITY_COLOR } from './theme.js';

export function paintBackground(scene) {
  const bg = scene.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x121418);
  bg.setDepth(-10);
  const glow = scene.add.graphics();
  glow.setDepth(-9);
  glow.fillStyle(0xf0b429, 0.05);
  glow.fillCircle(320, 60, 130);
  glow.fillStyle(0x3a7de0, 0.045);
  glow.fillCircle(40, 790, 120);
}

export function text(scene, x, y, content, size, color, originX = 0.5, originY = 0.5, bold = false) {
  const node = scene.add.text(x, y, content, {
    fontFamily: FONT,
    fontSize: `${size}px`,
    color,
    fontStyle: bold ? 'bold' : 'normal',
    align: 'center',
  });
  node.setOrigin(originX, originY);
  return node;
}

export function clip(value, max) {
  const chars = [...String(value || '')];
  if (chars.length <= max) return chars.join('');
  return `${chars.slice(0, max).join('')}…`;
}

export function button(scene, x, y, w, h, label, onClick, variant = 'secondary') {
  const primary = variant === 'primary';
  const fill = primary ? 0xf0b429 : 0x243044;
  const stroke = primary ? 0xc48a12 : 0x3d4f66;
  const color = primary ? '#1a1203' : INK.text;
  const g = scene.add.graphics();
  const draw = (down) => {
    g.clear();
    g.fillStyle(down ? (primary ? 0xd39b1d : 0x314562) : fill, 1);
    g.fillRoundedRect(x - w / 2, y - h / 2, w, h, 14);
    g.lineStyle(2, stroke, 1);
    g.strokeRoundedRect(x - w / 2 + 1, y - h / 2 + 1, w - 2, h - 2, 13);
  };
  draw(false);
  const labelNode = text(scene, x, y, label, h >= 56 ? 20 : 16, color, 0.5, 0.5, primary);
  const zone = scene.add.zone(x, y, w, h).setInteractive({ useHandCursor: true });
  const nodes = [g, labelNode, zone];
  let enabled = true;
  let locked = false;
  const api = {
    setLabel(value) { labelNode.setText(value); },
    setDepth(value) {
      g.setDepth(value);
      labelNode.setDepth(value + 1);
      zone.setDepth(value + 2);
    },
    setEnabled(on) {
      enabled = on;
      const alpha = on ? 1 : 0.38;
      g.setAlpha(alpha);
      labelNode.setAlpha(alpha);
    },
    destroy() { nodes.forEach((node) => node.destroy()); },
  };
  zone.on('pointerdown', () => { if (enabled) draw(true); });
  zone.on('pointerout', () => draw(false));
  zone.on('pointerupoutside', () => draw(false));
  zone.on('pointerup', () => {
    draw(false);
    if (!enabled || locked || scene.suppressClick) return;
    locked = true;
    Audio.click();
    scene.time.delayedCall(0, () => {
      locked = false;
      if (scene.sys?.isActive()) onClick();
    });
  });
  return api;
}

export function createOrb(scene, color, radius, x = 0, y = 0) {
  const info = ATTRS[color] || ATTRS.red;
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.28);
  g.fillCircle(2, radius * 0.16, radius);
  g.fillStyle(info.hex, 1);
  g.fillCircle(0, 0, radius);
  g.fillStyle(0xffffff, color === 'yellow' ? 0.42 : 0.28);
  g.fillCircle(-radius * 0.28, -radius * 0.34, radius * 0.36);
  g.lineStyle(Math.max(2, radius * 0.08), 0xffffff, 0.25);
  g.strokeCircle(0, 0, Math.max(1, radius - 1));
  const ink = color === 'yellow' ? '#3a2a00' : '#ffffff';
  const label = text(scene, 0, 1, info.symbol, Math.max(12, Math.round(radius * 0.92)), ink, 0.5, 0.5, true);
  const root = scene.add.container(x, y, [g, label]);
  root.setDepth(2);
  root.setData('color', color);
  return root;
}

export function hpBar(scene, x, y, w, h, color, depth = 8) {
  const bg = scene.add.graphics();
  bg.setDepth(depth);
  bg.fillStyle(0x0c0f14, 1);
  bg.fillRoundedRect(x, y - h / 2, w, h, h / 2);
  const fill = scene.add.rectangle(x + 2, y, Math.max(1, w - 4), h - 4, color).setOrigin(0, 0.5);
  fill.setDepth(depth);
  return {
    set(ratio, nextColor) {
      const clamped = Math.max(0, Math.min(1, ratio));
      fill.setScale(clamped <= 0 ? 0.001 : clamped, 1);
      fill.setAlpha(clamped <= 0 ? 0 : 1);
      if (nextColor != null) fill.setFillStyle(nextColor);
    },
  };
}

export function unitCard(scene, x, y, w, h, unit, options) {
  const { selected = false, compact = false, onClick } = options;
  const g = scene.add.graphics();
  g.fillStyle(0x1c2230, 1);
  g.fillRoundedRect(x - w / 2, y - h / 2, w, h, 12);
  g.lineStyle(selected ? 3 : 2, selected ? 0xf0b429 : 0x3a465c, 1);
  g.strokeRoundedRect(x - w / 2, y - h / 2, w, h, 12);
  const nodes = [g];
  if (!unit) {
    nodes.push(text(scene, x, y, '空位', 16, INK.dim));
  } else if (compact) {
    const orb = createOrb(scene, unit.attr, 20, x, y - 18);
    nodes.push(orb);
    if (unit.icon) nodes.push(unitPortrait(scene, unit, x, y - 18, 40, 40, { depth: 3, hide: orb }));
    nodes.push(text(scene, x, y + 16, clip(displayName(unit), 6), 13, RARITY_COLOR[unit.rarity] || INK.text));
    const plus = unit.plus ? `+${unit.plus}` : '';
    nodes.push(text(scene, x, y + 36, `${unit.rarity}${plus}  ${unit.atk}`, 12, INK.muted));
  } else {
    const orb = createOrb(scene, unit.attr, 18, x - w / 2 + 26, y);
    nodes.push(orb);
    if (unit.icon) nodes.push(unitPortrait(scene, unit, x - w / 2 + 26, y, 36, 36, { depth: 3, hide: orb }));
    nodes.push(text(scene, x - w / 2 + 46, y - 12, clip(displayName(unit), 4), 13, INK.text, 0, 0.5));
    nodes.push(text(
      scene,
      x - w / 2 + 46,
      y + 12,
      `${ATTRS[unit.attr].label} ${unit.atk}`,
      12,
      RARITY_COLOR[unit.rarity] || INK.muted,
      0,
      0.5,
    ));
  }
  const zone = scene.add.zone(x, y, w, h).setInteractive({ useHandCursor: true });
  nodes.push(zone);
  zone.on('pointerup', () => {
    if (scene.suppressClick) return;
    Audio.click();
    scene.time.delayedCall(0, () => {
      if (scene.sys?.isActive()) onClick();
    });
  });
  return { destroy() { nodes.forEach((node) => node.destroy()); } };
}

export function artUrl(path) {
  // 畫面只讀 art/編號.png。原檔名裡的 # 會被瀏覽器當成網址片段，圖就不見。
  const text = String(path || '');
  const file = text.split('/').pop() || '';
  const id = /^(\d{5,})/.exec(file);
  if (!id) return encodeURI(text).replaceAll('#', '%23');
  const icon = text.includes('/小icon/') || /-icon\.png$/.test(file);
  return `art/${id[1]}-${icon ? 'icon' : 'card'}.png`;
}

export function unitPortrait(scene, unit, x, y, w, h, options = {}) {
  const source = options.source === 'card' ? unit?.card : unit?.icon;
  if (!source) return { destroy() {} };
  const depth = options.depth ?? 3;
  const key = `${options.source === 'card' ? 'card' : 'icon'}-${unit.templateId || unit.uid}`;
  const url = artUrl(source);
  let dead = false;
  let image = null;
  const show = () => {
    if (dead || image || !scene.sys) return;
    const status = scene.sys.settings?.status;
    // 4 是建立中。這時場景還不算 active，下一幀再畫，避免快取裡已有的圖被跳過。
    if (status == null || status >= 8) return;
    if (!scene.textures.exists(key)) return;
    if (status < 5) {
      scene.time.delayedCall(0, show);
      return;
    }
    image = scene.add.image(x, y, key);
    image.setDepth(depth);
    image.setScale(Math.min(w / image.width, h / image.height));
    if (options.hide?.active) options.hide.setVisible(false);
    options.onImage?.(image);
  };
  if (!scene._imgWait) {
    scene._imgWait = new Map();
    scene.load.on('loaderror', (file) => scene._imgWait.delete(file.key));
  }
  if (scene.textures.exists(key)) {
    show();
  } else {
    let bucket = scene._imgWait.get(key);
    if (!bucket) {
      bucket = [];
      scene._imgWait.set(key, bucket);
      scene.load.image(key, url);
      scene.load.once(`filecomplete-image-${key}`, () => {
        const list = scene._imgWait.get(key) || [];
        scene._imgWait.delete(key);
        list.forEach((fn) => fn());
      });
      if (!scene._imgStart) {
        scene._imgStart = true;
        const kick = () => {
          scene._imgStart = false;
          if (!scene.sys?.isActive()) return;
          if (scene.load.isLoading()) {
            scene.load.once('complete', kick);
            return;
          }
          if (scene._imgWait?.size) scene.load.start();
        };
        scene.time.delayedCall(0, kick);
      }
    }
    bucket.push(show);
  }
  return {
    destroy() {
      dead = true;
      if (image?.active) image.destroy();
    },
  };
}

export function soundToggle(scene, x, y) {
  const labelOf = () => (getState().sound ? '音效' : '靜音');
  const btn = button(scene, x, y, 72, 40, labelOf(), () => {
    update((s) => { s.sound = !s.sound; });
    Audio.setEnabled(getState().sound);
    btn.setLabel(labelOf());
  });
  return btn;
}

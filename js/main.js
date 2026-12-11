// Google 登入通過後才建立遊戲。場景順序的第一個是主選單。
import { mountGoogleSignIn } from './auth.js';
import { Audio } from './audio.js';
import { GAME_H, GAME_W } from './config.js';
import { Phaser } from './phaser.js';
import { getState } from './storage.js';
import { BattleScene } from './scenes/battle.js';
import { ChapterScene } from './scenes/chapter.js';
import { GachaScene } from './scenes/gacha.js';
import { MenuScene } from './scenes/menu.js';
import { ResultScene } from './scenes/result.js';
import { SettingsScene } from './scenes/settings.js';
import { TeamScene } from './scenes/team.js';

const gate = document.getElementById('gate');
const gameBox = document.getElementById('game');
const error = document.getElementById('gate-err');
const card = document.getElementById('gate-card');
const googleSlot = document.getElementById('gate-google');

let started = false;

function showGateError(message) {
  error.textContent = message;
  card?.classList.remove('shake');
  void card?.offsetWidth;
  card?.classList.add('shake');
}

function enterGame() {
  if (started || !Phaser) return;
  started = true;
  error.textContent = '';
  gate.classList.add('hidden');
  gameBox.classList.remove('hidden');
  requestAnimationFrame(() => {
    startGame();
    requestAnimationFrame(() => globalThis.__zhulian?.scale?.refresh());
  });
}

if (!Phaser) {
  showGateError('Phaser 沒有載入。請用本機伺服器開啟，並確認 vendor/phaser.min.js 存在。');
} else {
  mountGoogleSignIn({
    parent: googleSlot,
    onSuccess: enterGame,
    onError: showGateError,
  });
}

function startGame() {
  if (globalThis.__zhulian) return;
  Audio.setEnabled(getState().sound);
  Audio.unlock();
  // Phaser 3.88 不使用 config.resolution，畫布就是 390×844。
  // 自行放大 backing store 會讓 Scale.FIT 的觸控座標偏移。
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: GAME_W,
    height: GAME_H,
    backgroundColor: '#121418',
    banner: false,
    disableContextMenu: true,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: GAME_W,
      height: GAME_H,
    },
    input: { activePointers: 2 },
    render: { antialias: true },
    scene: [MenuScene, ChapterScene, GachaScene, TeamScene, SettingsScene, BattleScene, ResultScene],
  });
  globalThis.__zhulian = game;
  const orientation = globalThis.screen?.orientation;
  if (orientation?.lock) orientation.lock('portrait').catch(() => {});
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

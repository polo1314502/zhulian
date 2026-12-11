// 用 Web Audio 產生短音，不另附音檔。音效開關存在存檔裡。

export const Audio = {
  enabled: true,
  ctx: null,
  lastSwap: 0,

  setEnabled(on) {
    this.enabled = Boolean(on);
  },

  unlock() {
    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtx) return;
    if (!this.ctx) this.ctx = new AudioCtx();
    if (this.ctx.state === 'suspended') this.ctx.resume();
  },

  buzz(ms) {
    if (!this.enabled) return;
    try {
      navigator.vibrate?.(ms);
    } catch {
      // 部分瀏覽器不支援震動。
    }
  },

  tone(freq, dur = 0.08, type = 'sine', vol = 0.05, delay = 0) {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;
    try {
      const start = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(vol, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    } catch {
      // 音效失敗不影響遊玩。
    }
  },

  click() {
    this.tone(640, 0.035, 'square', 0.03);
  },

  swap() {
    const now = performance.now();
    if (now - this.lastSwap < 45) return;
    this.lastSwap = now;
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;
    try {
      // 轉珠每過一格都會叫。重複用同一個振盪器，避免每次新建節點。
      if (!this.swapVoice) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        gain.gain.value = 0;
        osc.connect(gain).connect(this.ctx.destination);
        osc.start();
        this.swapVoice = { osc, gain };
      }
      const { osc, gain } = this.swapVoice;
      const start = this.ctx.currentTime;
      osc.frequency.setValueAtTime(360 + Math.random() * 50, start);
      gain.gain.cancelScheduledValues(start);
      gain.gain.setValueAtTime(0.028, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.03);
    } catch {
      this.swapVoice = null;
    }
  },

  match(combo) {
    const step = Math.min(Math.max(combo, 1), 8);
    const base = 420 * (1.16 ** (step - 1));
    this.buzz(10 + step * 2);
    this.tone(base, 0.09, 'triangle', 0.05);
    this.tone(base * 1.5, 0.11, 'sine', 0.03, 0.045);
  },

  hit() {
    this.buzz(16);
    this.tone(150, 0.12, 'sawtooth', 0.028);
  },

  special(ultra) {
    this.buzz(ultra ? 24 : 16);
    const base = ultra ? 196 : 164;
    this.tone(base, 0.14, 'sawtooth', 0.035);
    this.tone(base * 2, 0.16, 'triangle', 0.045, 0.07);
    this.tone(base * 3, 0.18, 'sine', 0.035, 0.14);
  },

  heal() {
    this.tone(760, 0.08, 'sine', 0.04);
    this.tone(980, 0.1, 'sine', 0.03, 0.06);
  },

  win() {
    [523, 659, 784, 1046].forEach((freq, index) => {
      this.tone(freq, 0.14, 'triangle', 0.05, index * 0.09);
    });
  },

  lose() {
    this.tone(210, 0.24, 'triangle', 0.05);
    this.tone(130, 0.32, 'sine', 0.04, 0.12);
  },

  gacha(rarity) {
    const notes = rarity === 'LR'
      ? [523, 659, 784, 1046]
      : (rarity === 'UR' || rarity === 'SSR' || rarity === 'SR')
        ? [494, 622, 740, 988]
        : [440, 554, 659];
    notes.forEach((freq, index) => {
      this.tone(freq, 0.12, 'triangle', 0.05, index * 0.07);
    });
  },
};

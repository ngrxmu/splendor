/**
 * 《璀璨宝石》Web Audio 合成音效模块（零外部资源依赖）
 */
(function () {
  class SplendorAudio {
    constructor() {
      this.ctx = null;
      this.enabled = localStorage.getItem('splendor_sound') !== 'off';
    }

    ensure() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    toggle() {
      this.enabled = !this.enabled;
      localStorage.setItem('splendor_sound', this.enabled ? 'on' : 'off');
      if (this.enabled) this.playChipClick(1);
      return this.enabled;
    }

    playTone(freq, duration, type = 'sine', gainVal = 0.09, delay = 0) {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    // 筹码清脆碰撞声
    playChipClick(step = 0) {
      const base = 780 + step * 110;
      this.playTone(base, 0.09, 'triangle', 0.08, 0);
      this.playTone(base * 1.5, 0.07, 'sine', 0.05, 0.015);
    }

    // 拿取宝石确认
    playTakeGems() {
      this.playTone(587.33, 0.12, 'triangle', 0.08, 0);
      this.playTone(783.99, 0.14, 'triangle', 0.08, 0.06);
      this.playTone(1046.5, 0.18, 'sine', 0.07, 0.12);
    }

    // 预留卡牌 + 黄金
    playReserve() {
      this.playTone(523.25, 0.14, 'sine', 0.08, 0);
      this.playTone(659.25, 0.16, 'triangle', 0.08, 0.07);
      this.playTone(987.77, 0.24, 'sine', 0.09, 0.14);
    }

    // 购买发展卡（分值越高和弦越华丽）
    playBuyCard(points = 0) {
      const notes = points >= 3
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
        : points >= 1
          ? [493.88, 659.25, 783.99, 987.77]
          : [440, 554.37, 659.25];
      notes.forEach((n, idx) => {
        this.playTone(n, 0.24, 'triangle', 0.08, idx * 0.055);
      });
    }

    // 贵族来访华丽号角
    playNoble() {
      const chord = [523.25, 659.25, 783.99, 1046.5, 1567.98];
      chord.forEach((n, i) => {
        this.playTone(n, 0.42, 'triangle', 0.09, i * 0.07);
      });
    }

    // 轮到你提示音
    playYourTurn() {
      this.playTone(659.25, 0.13, 'sine', 0.06, 0);
      this.playTone(880, 0.18, 'sine', 0.07, 0.09);
    }

    // 终局胜利乐章
    playWin() {
      const seq = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.5];
      seq.forEach((n, i) => {
        this.playTone(n, 0.32, 'triangle', 0.09, i * 0.09);
      });
    }
  }

  window.SplendorAudio = new SplendorAudio();
})();

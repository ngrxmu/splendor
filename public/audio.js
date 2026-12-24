/**
 * 《璀璨宝石》Web Audio 宝石程序化音效引擎（带动态限幅与晶莹泛音层次，零外部依赖）
 */
(function () {
  class SplendorAudio {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.enabled = localStorage.getItem('splendor_sound') !== 'off';
    }

    ensure() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.setValueAtTime(-16, this.ctx.currentTime);
        comp.knee.setValueAtTime(18, this.ctx.currentTime);
        comp.ratio.setValueAtTime(4, this.ctx.currentTime);
        comp.attack.setValueAtTime(0.005, this.ctx.currentTime);
        comp.release.setValueAtTime(0.14, this.ctx.currentTime);
        const master = this.ctx.createGain();
        master.gain.setValueAtTime(0.92, this.ctx.currentTime);
        master.connect(comp);
        comp.connect(this.ctx.destination);
        this.master = master;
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

    playTone(freq, duration, type = 'sine', gainVal = 0.085, delay = 0, slideTo = null) {
      const ctx = this.ensure();
      if (!ctx || !this.master) return;
      const t0 = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(6200, freq * 4.8), t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(gainVal, t0 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + duration + 0.03);
    }

    playNoiseBurst(duration = 0.055, freq = 3200, gainVal = 0.035, delay = 0, q = 2.4) {
      const ctx = this.ensure();
      if (!ctx || !this.master) return;
      const t0 = ctx.currentTime + delay;
      const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 1.8);
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(freq, t0);
      filter.Q.setValueAtTime(q, t0);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(gainVal, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      src.start(t0);
    }

    // 宝石筹码清脆晶莹碰撞声
    playChipClick(step = 0) {
      const base = 840 + step * 135;
      this.playNoiseBurst(0.032, 3600 + step * 350, 0.026, 0, 3.0);
      this.playTone(base, 0.095, 'triangle', 0.072, 0, base * 1.04);
      this.playTone(base * 1.5, 0.085, 'sine', 0.042, 0.01);
      this.playTone(base * 2.5, 0.06, 'sine', 0.02, 0.016);
    }

    // 拿取宝石确认（晶莹递增琶音）
    playTakeGems() {
      const notes = [587.33, 783.99, 1046.5];
      notes.forEach((n, idx) => {
        const d = idx * 0.055;
        this.playNoiseBurst(0.03, 3400 + idx * 400, 0.02, d, 2.8);
        this.playTone(n, 0.14, 'triangle', 0.072, d);
        this.playTone(n * 2, 0.11, 'sine', 0.024, d + 0.012);
      });
    }

    // 弃置多余筹码返还银行
    playDiscard() {
      this.playTone(523.25, 0.11, 'triangle', 0.06, 0, 392.0);
      this.playTone(392.0, 0.13, 'sine', 0.048, 0.065, 329.63);
    }

    // 预留卡牌 + 黄金温润金属光泽
    playReserve() {
      this.playNoiseBurst(0.045, 2400, 0.024, 0, 2.0);
      this.playTone(523.25, 0.15, 'sine', 0.07, 0);
      this.playTone(659.25, 0.18, 'triangle', 0.075, 0.065);
      this.playTone(987.77, 0.28, 'sine', 0.08, 0.13);
      this.playTone(1975.53, 0.2, 'sine', 0.022, 0.145);
    }

    // 购买发展卡（天鹅绒质感 + 分值越高和弦越璀璨）
    playBuyCard(points = 0) {
      this.playNoiseBurst(0.06, 1800, 0.032, 0, 1.5);
      const notes = points >= 3
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98]
        : points >= 1
          ? [493.88, 659.25, 783.99, 987.77, 1318.5]
          : [440, 554.37, 659.25, 880];
      notes.forEach((n, idx) => {
        const d = idx * 0.05;
        this.playTone(n, 0.28, 'triangle', 0.072, d);
        this.playTone(n * 2, 0.18, 'sine', 0.02, d + 0.015);
      });
    }

    // 贵族来访文艺复兴华丽号角
    playNoble() {
      const fanfare = [
        { f: 392.0,  d: 0.00, len: 0.24, g: 0.075 },
        { f: 523.25, d: 0.07, len: 0.28, g: 0.085 },
        { f: 659.25, d: 0.14, len: 0.34, g: 0.085 },
        { f: 783.99, d: 0.21, len: 0.40, g: 0.09 },
        { f: 1046.5, d: 0.28, len: 0.56, g: 0.095 }
      ];
      fanfare.forEach(({ f, d, len, g }) => {
        this.playTone(f, len, 'sawtooth', g * 0.42, d);
        this.playTone(f, len * 1.15, 'triangle', g * 0.78, d);
        this.playTone(f * 2, len * 0.75, 'sine', g * 0.24, d + 0.02);
      });
    }

    // 轮到你柔和提示音
    playYourTurn() {
      this.playTone(659.25, 0.14, 'sine', 0.052, 0);
      this.playTone(880, 0.22, 'triangle', 0.06, 0.085);
      this.playTone(1318.5, 0.16, 'sine', 0.022, 0.12);
    }

    // 终局胜利璀璨乐章
    playWin() {
      const seq = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.5, 1567.98];
      seq.forEach((n, i) => {
        const d = i * 0.085;
        this.playTone(n, 0.38, 'triangle', 0.082, d);
        this.playTone(n * 2, 0.24, 'sine', 0.022, d + 0.015);
        if (i === seq.length - 1) {
          this.playTone(523.25, 0.8, 'sine', 0.055, d);
          this.playTone(783.99, 0.8, 'sine', 0.048, d);
          this.playTone(1046.5, 0.85, 'triangle', 0.052, d);
        }
      });
    }
  }

  window.SplendorAudio = new SplendorAudio();
})();

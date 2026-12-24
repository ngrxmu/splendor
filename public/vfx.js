/**
 * 《璀璨宝石》轻量 Canvas 宝石星芒与庆典粒子特效
 */
(function () {
  const GEM_PALETTE = {
    white: ['#f8fafc', '#e2e8f0', '#bae6fd'],
    blue:  ['#60a5fa', '#2563eb', '#93c5fd'],
    green: ['#34d399', '#059669', '#a7f3d0'],
    red:   ['#f87171', '#dc2626', '#fecaca'],
    black: ['#94a3b8', '#475569', '#e2e8f0'],
    gold:  ['#fde047', '#f59e0b', '#fef08a']
  };

  class SplendorVfx {
    constructor() {
      this.canvas = null;
      this.ctx = null;
      this.particles = [];
      this.running = false;
    }

    init() {
      this.canvas = document.getElementById('fxCanvas');
      if (!this.canvas) return;
      this.ctx = this.canvas.getContext('2d');
      this.resize();
      window.addEventListener('resize', () => this.resize());
    }

    resize() {
      if (!this.canvas || !this.ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = window.innerWidth * dpr;
      this.canvas.height = window.innerHeight * dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    burst(x, y, colorKey = 'gold', count = 26) {
      if (!this.ctx) this.init();
      const palette = GEM_PALETTE[colorKey] || GEM_PALETTE.gold;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const speed = 2.2 + Math.random() * 5.2;
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.5,
          size: 3 + Math.random() * 4.5,
          alpha: 1,
          decay: 0.018 + Math.random() * 0.015,
          color: palette[i % palette.length],
          rot: Math.random() * Math.PI,
          vrot: (Math.random() - 0.5) * 0.18,
          shape: i % 2 === 0 ? 'diamond' : 'circle'
        });
      }
      this.startLoop();
    }

    celebrate() {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const colors = ['gold', 'blue', 'red', 'green', 'white'];
      colors.forEach((c, idx) => {
        setTimeout(() => {
          this.burst(w * (0.2 + idx * 0.15), h * (0.28 + (idx % 2) * 0.16), c, 32);
        }, idx * 140);
      });
    }

    startLoop() {
      if (this.running) return;
      this.running = true;
      const tick = () => {
        if (!this.ctx) {
          this.running = false;
          return;
        }
        this.ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
        for (let i = this.particles.length - 1; i >= 0; i--) {
          const p = this.particles[i];
          p.x += p.vx;
          p.y += p.vy;
          p.vy += 0.11;
          p.vx *= 0.985;
          p.rot += p.vrot;
          p.alpha -= p.decay;
          if (p.alpha <= 0) {
            this.particles.splice(i, 1);
            continue;
          }
          this.ctx.save();
          this.ctx.globalAlpha = Math.max(0, p.alpha);
          this.ctx.translate(p.x, p.y);
          this.ctx.rotate(p.rot);
          this.ctx.fillStyle = p.color;
          if (p.shape === 'diamond') {
            this.ctx.beginPath();
            this.ctx.moveTo(0, -p.size);
            this.ctx.lineTo(p.size * 0.72, 0);
            this.ctx.lineTo(0, p.size);
            this.ctx.lineTo(-p.size * 0.72, 0);
            this.ctx.closePath();
            this.ctx.fill();
          } else {
            this.ctx.beginPath();
            this.ctx.arc(0, 0, p.size * 0.55, 0, Math.PI * 2);
            this.ctx.fill();
          }
          this.ctx.restore();
        }
        if (this.particles.length > 0) {
          requestAnimationFrame(tick);
        } else {
          this.running = false;
        }
      };
      requestAnimationFrame(tick);
    }
  }

  window.SplendorVfx = new SplendorVfx();
})();

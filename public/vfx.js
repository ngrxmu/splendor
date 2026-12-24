/**
 * 《璀璨宝石》Canvas 宝石星尘、扩张金环与贵族庆典光效引擎
 */
(function () {
  const GEM_PALETTE = {
    white: ['#ffffff', '#f8fafc', '#e2e8f0', '#bae6fd'],
    blue:  ['#93c5fd', '#60a5fa', '#2563eb', '#dbeafe'],
    green: ['#6ee7b7', '#34d399', '#059669', '#a7f3d0'],
    red:   ['#fca5a5', '#f87171', '#dc2626', '#fecaca'],
    black: ['#cbd5e1', '#94a3b8', '#64748b', '#e2e8f0'],
    gold:  ['#fef08a', '#fde047', '#f59e0b', '#fbbf24']
  };

  class SplendorVfx {
    constructor() {
      this.canvas = null;
      this.ctx = null;
      this.particles = [];
      this.rings = [];
      this.ambientDust = [];
      this.running = false;
    }

    init() {
      this.canvas = document.getElementById('fxCanvas');
      if (!this.canvas) return;
      this.ctx = this.canvas.getContext('2d');
      this.resize();
      window.addEventListener('resize', () => this.resize());
      this.seedAmbientDust();
    }

    seedAmbientDust() {
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      this.ambientDust = [];
      const dustColors = ['#fde68a', '#bae6fd', '#f8fafc', '#fcd34d', '#a7f3d0'];
      for (let i = 0; i < 16; i++) {
        this.ambientDust.push({
          x: Math.random() * window.innerWidth,
          y: Math.random() * window.innerHeight,
          r: 1.0 + Math.random() * 2.0,
          vx: (Math.random() - 0.5) * 0.18,
          vy: -0.09 - Math.random() * 0.18,
          phase: Math.random() * Math.PI * 2,
          color: dustColors[i % dustColors.length]
        });
      }
      this.startLoop();
    }

    resize() {
      if (!this.canvas || !this.ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = window.innerWidth * dpr;
      this.canvas.height = window.innerHeight * dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    ring(x, y, color = '#fde047', maxRadius = 135, lineWidth = 2.6) {
      if (!this.ctx) this.init();
      if (!this.ctx) return;
      this.rings.push({ x, y, r: 16, maxRadius, alpha: 0.9, color, lineWidth });
      this.startLoop();
    }

    burst(x, y, colorKey = 'gold', count = 28, withRing = false) {
      if (!this.ctx) this.init();
      if (!this.ctx) return;
      const palette = GEM_PALETTE[colorKey] || GEM_PALETTE.gold;
      if (withRing || colorKey === 'gold') {
        this.ring(x, y, palette[1] || palette[0], colorKey === 'gold' ? 148 : 112);
      }
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.42;
        const speed = 2.0 + Math.random() * 5.4;
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.6,
          size: 3.2 + Math.random() * 4.8,
          alpha: 1,
          decay: 0.015 + Math.random() * 0.013,
          color: palette[i % palette.length],
          rot: Math.random() * Math.PI,
          vrot: (Math.random() - 0.5) * 0.2,
          shape: i % 3 === 0 ? 'star' : i % 3 === 1 ? 'diamond' : 'circle'
        });
      }
      this.startLoop();
    }

    nobleArrival(x = window.innerWidth / 2, y = window.innerHeight * 0.24) {
      this.ring(x, y, '#fef08a', 170, 3.2);
      setTimeout(() => this.ring(x, y, '#f59e0b', 120, 2.0), 110);
      this.burst(x, y, 'gold', 42, false);
    }

    celebrate() {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const colors = ['gold', 'blue', 'red', 'green', 'white', 'gold'];
      colors.forEach((c, idx) => {
        setTimeout(() => {
          const cx = w * (0.16 + idx * 0.135);
          const cy = h * (0.24 + (idx % 2) * 0.18);
          this.burst(cx, cy, c, 34, true);
        }, idx * 135);
      });
    }

    drawStar(ctx, r) {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const rad = i % 2 === 0 ? r : r * 0.34;
        const a = (Math.PI / 4) * i;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }

    startLoop() {
      if (this.running) return;
      this.running = true;
      const tick = () => {
        if (!this.ctx) {
          this.running = false;
          return;
        }
        const w = window.innerWidth;
        const h = window.innerHeight;
        this.ctx.clearRect(0, 0, w, h);

        // 氛围宝石星尘
        if (this.ambientDust.length > 0) {
          for (const m of this.ambientDust) {
            m.phase += 0.017;
            m.x += m.vx + Math.sin(m.phase) * 0.18;
            m.y += m.vy;
            if (m.y < -10) { m.y = h + 10; m.x = Math.random() * w; }
            if (m.x < -10) m.x = w + 10;
            if (m.x > w + 10) m.x = -10;
            const pulse = 0.45 + 0.55 * Math.sin(m.phase * 1.5);
            this.ctx.save();
            this.ctx.globalAlpha = 0.24 * pulse;
            this.ctx.fillStyle = m.color;
            this.ctx.shadowColor = m.color;
            this.ctx.shadowBlur = 7;
            this.ctx.beginPath();
            this.ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
            this.ctx.fill();
            this.ctx.restore();
          }
        }

        // 扩张星芒光环
        for (let i = this.rings.length - 1; i >= 0; i--) {
          const rg = this.rings[i];
          rg.r += (rg.maxRadius - rg.r) * 0.11 + 2.3;
          rg.alpha -= 0.026;
          if (rg.alpha <= 0) {
            this.rings.splice(i, 1);
            continue;
          }
          this.ctx.save();
          this.ctx.globalAlpha = Math.max(0, rg.alpha);
          this.ctx.strokeStyle = rg.color;
          this.ctx.lineWidth = rg.lineWidth;
          this.ctx.shadowColor = rg.color;
          this.ctx.shadowBlur = 14;
          this.ctx.beginPath();
          this.ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
          this.ctx.stroke();
          this.ctx.restore();
        }

        // 瞬时宝石星芒粒子
        for (let i = this.particles.length - 1; i >= 0; i--) {
          const p = this.particles[i];
          p.x += p.vx;
          p.y += p.vy;
          p.vy += 0.095;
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
          this.ctx.shadowColor = p.color;
          this.ctx.shadowBlur = 6;
          if (p.shape === 'star') {
            this.drawStar(this.ctx, p.size * 1.15);
          } else if (p.shape === 'diamond') {
            this.ctx.beginPath();
            this.ctx.moveTo(0, -p.size);
            this.ctx.lineTo(p.size * 0.7, 0);
            this.ctx.lineTo(0, p.size);
            this.ctx.lineTo(-p.size * 0.7, 0);
            this.ctx.closePath();
            this.ctx.fill();
          } else {
            this.ctx.beginPath();
            this.ctx.arc(0, 0, p.size * 0.52, 0, Math.PI * 2);
            this.ctx.fill();
          }
          this.ctx.restore();
        }

        if (this.particles.length > 0 || this.rings.length > 0 || this.ambientDust.length > 0) {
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

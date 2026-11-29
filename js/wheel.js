/**
 * FG Morning Circle - Roulette Wheel Component
 * HTML5 Canvasを用いたスムーズな物理回転ルーレット。
 * Wheel of Names風の右側インジケーター、放射状テキスト、回転音、当選演出を提供します。
 */

import { sound } from './audio.js';

const PALETTES = [
  '#48CAE4', '#FFD166', '#06D6A0', '#118AB2', '#EF476F',
  '#9D4EDD', '#F77F00', '#7209B7', '#4CC9F0', '#38B000',
  '#FF9E00', '#4361EE', '#E0AAFF', '#2EC4B6', '#E71D36',
  '#FF9F1C', '#011627', '#2A9D8F', '#E76F51', '#8338EC'
];

export class RouletteWheel {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.items = []; // array of { id, text, subtext, color }
    this.angle = 0; // 現在の回転角度 (ラジアン)
    this.isSpinning = false;
    this.options = Object.assign({
      onSpinStart: () => {},
      onSpinEnd: (selectedItem) => {},
      onTick: () => {},
      spinDuration: 5000, // 5秒間
    }, options);

    this.lastTickSegment = -1;
    this.setupDpr();
    this.bindEvents();
  }

  setupDpr() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.width = rect.width || 440;
    this.height = rect.height || 440;
    this.canvas.width = this.width * dpr;
    this.canvas.height = this.height * dpr;
    this.ctx.scale(dpr, dpr);
    this.radius = Math.min(this.width, this.height) / 2 - 16;
    this.centerX = this.width / 2;
    this.centerY = this.height / 2;
  }

  setItems(items) {
    this.items = items.map((item, idx) => ({
      ...item,
      color: item.color || PALETTES[idx % PALETTES.length]
    }));
    this.draw();
  }

  bindEvents() {
    window.addEventListener('resize', () => {
      this.setupDpr();
      this.draw();
    });

    this.canvas.addEventListener('click', () => {
      if (!this.isSpinning && this.items.length > 0) {
        this.spin();
      }
    });
  }

  draw() {
    const { ctx, centerX, centerY, radius, items, angle } = this;
    ctx.clearRect(0, 0, this.width, this.height);

    if (items.length === 0) {
      // 候補が空の場合のメッセージ
      ctx.save();
      ctx.fillStyle = '#64748B';
      ctx.font = 'bold 16px "Hiragino Kaku Gothic ProN", "Yu Gothic", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ルーレットの対象がいません', centerX, centerY);
      ctx.restore();
      return;
    }

    const arc = (Math.PI * 2) / items.length;

    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate(angle);

    // 外枠シャドウ
    ctx.shadowBlur = 16;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.15)';

    // セクター描画
    items.forEach((item, i) => {
      const segAngle = i * arc;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, radius, segAngle, segAngle + arc);
      ctx.fillStyle = item.color;
      ctx.fill();

      // セクター境界線
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      // セクター内テキスト
      ctx.save();
      ctx.rotate(segAngle + arc / 2);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';

      // 文字列長やセクター数に応じてフォントサイズ調整
      const maxFontSize = items.length > 25 ? 13 : items.length > 15 ? 15 : 18;
      ctx.font = `bold ${maxFontSize}px "Hiragino Kaku Gothic ProN", "Yu Gothic", sans-serif`;
      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = 3;

      let displayText = item.text || item.title || item.name || '';
      if (displayText.length > 8 && items.length > 15) {
        displayText = displayText.substring(0, 7) + '…';
      }
      ctx.fillText(displayText, radius - 20, 0);
      ctx.restore();
    });

    ctx.restore();

    // 中央の円形ハブ
    ctx.save();
    ctx.beginPath();
    ctx.arc(centerX, centerY, 38, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.2)';
    ctx.shadowBlur = 8;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#F1F5F9';
    ctx.stroke();

    // 中央文字
    ctx.fillStyle = '#1E293B';
    ctx.font = 'bold 13px "Hiragino Kaku Gothic ProN", "Yu Gothic", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.isSpinning ? '回転中…' : 'スタート!', centerX, centerY);
    ctx.restore();

    // 右側の指針（Wheel of Names風 インジケーター）
    this.drawPointer();
  }

  drawPointer() {
    const { ctx, centerX, centerY, radius } = this;
    const pointerX = centerX + radius + 10;
    const pointerY = centerY;

    ctx.save();
    ctx.beginPath();
    // 右側から中心方向（左）を指す三角形
    ctx.moveTo(pointerX - 22, pointerY);
    ctx.lineTo(pointerX + 8, pointerY - 14);
    ctx.lineTo(pointerX + 8, pointerY + 14);
    ctx.closePath();

    ctx.fillStyle = '#EF4444';
    ctx.shadowColor = 'rgba(0,0,0,0.3)';
    ctx.shadowBlur = 6;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.restore();
  }

  /**
   * 現在の角度において右側ポインター（角度0度 / 3時方向）が指しているアイテムを計算
   */
  getCurrentItem() {
    if (this.items.length === 0) return null;
    const arc = (Math.PI * 2) / this.items.length;
    // ポインターは右端(角度 0)にある。
    // ホイールが angle 回転しているため、ポインターが指すホイール上のローカル角は:
    // localAngle = (0 - angle) mod 2PI
    let localAngle = ( -this.angle ) % (Math.PI * 2);
    if (localAngle < 0) localAngle += Math.PI * 2;
    const index = Math.floor(localAngle / arc) % this.items.length;
    return { item: this.items[index], index };
  }

  spin() {
    if (this.isSpinning || this.items.length === 0) return;

    this.isSpinning = true;
    this.options.onSpinStart();

    // ランダムなターゲット回転量（最低5〜8回転 + ランダム角度）
    const fullRotations = 6 + Math.floor(Math.random() * 4);
    const randomStopAngle = Math.random() * Math.PI * 2;
    const totalRotation = fullRotations * Math.PI * 2 + randomStopAngle;

    const startAngle = this.angle;
    const startTime = performance.now();
    const duration = this.options.spinDuration;

    // Cubic-bezier like ease-out (減速を心地よく)
    const easeOutCirc = (t) => Math.sqrt(1 - Math.pow(t - 1, 2));
    const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
    const easeOutQuint = (t) => 1 - Math.pow(1 - t, 5);

    const animate = (currentTime) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const easedProgress = easeOutQuint(progress);

      this.angle = startAngle + totalRotation * easedProgress;

      // チック音判定（セクター境界を越えるたびに音を鳴らす）
      const current = this.getCurrentItem();
      if (current && current.index !== this.lastTickSegment) {
        this.lastTickSegment = current.index;
        sound.playTick(650 + (current.index % 5) * 50);
        this.options.onTick(current.item);
      }

      this.draw();

      if (progress < 1) {
        requestAnimationFrame(animate);
      } else {
        this.isSpinning = false;
        const selected = this.getCurrentItem();
        sound.playFanfare();
        this.draw();
        this.options.onSpinEnd(selected ? selected.item : null);
      }
    };

    requestAnimationFrame(animate);
  }
}

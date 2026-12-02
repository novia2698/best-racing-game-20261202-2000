// Ember Ridge GP — the interface layer, drawn in screen space after
// the world: lap and position, the speedometer, race times, and the
// title, countdown, pause and results screens. The interface stays
// off the road: panels hug the screen edges and the centre stays clear.

import { PALETTE, RACE } from './config.js';

function fmtTime(t) {
  if (t === null || t === undefined || !isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const ms = Math.floor((t - Math.floor(t)) * 1000);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

export class Hud {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  panel(x, y, w, h) {
    const ctx = this.ctx;
    ctx.fillStyle = PALETTE.hudBg;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
  }

  text(str, x, y, size, color, align = 'left', weight = 'bold') {
    const ctx = this.ctx;
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  draw(game) {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    if (game.phase === 'title') return this.drawTitle(game);
    if (game.phase === 'countdown' || game.phase === 'racing' || game.phase === 'paused') {
      this.drawRaceHud(game);
      if (game.phase === 'countdown') this.drawCountdown(game);
      if (game.phase === 'paused') this.drawPaused(game);
      return;
    }
    if (game.phase === 'finished') {
      this.drawRaceHud(game);
      this.drawResults(game);
    }
  }

  drawRaceHud(game) {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const player = game.player;
    // Top left: lap and position, big enough to read at a glance.
    this.panel(16, 16, 208, 92);
    this.text(`LAP ${Math.min(player.lap, RACE.laps)}/${RACE.laps}`, 30, 42, 26, PALETTE.hudText);
    this.text(ordinal(player.position), 30, 76, 26, PALETTE.hudAccent);
    this.text(`of ${game.cars.length}`, 108, 78, 15, PALETTE.hudDim, 'left', 'normal');
    // Top centre: race clock and best lap.
    this.panel(W / 2 - 130, 16, 260, 92);
    this.text(fmtTime(game.raceTime), W / 2, 42, 26, PALETTE.hudText, 'center');
    this.text(`BEST ${fmtTime(player.bestLap)}`, W / 2, 76, 15, PALETTE.hudDim, 'center', 'normal');
    // Top right: the speedometer.
    this.panel(W - 224, 16, 208, 92);
    this.text(`${Math.round(player.kmh)}`, W - 40, 48, 40, PALETTE.hudText, 'right');
    this.text('km/h', W - 96, 84, 15, PALETTE.hudDim, 'right', 'normal');
    this.text(player.boosting ? 'BOOST' : player.offTrack ? 'OFF TRACK' : '', W - 40, 84, 14, player.boosting ? '#37e0ff' : '#ff5a4e', 'right');
    // Bottom left: last lap times.
    const laps = player.lapTimes.slice(-3);
    if (laps.length > 0) {
      this.panel(16, this.canvas.height - 40 - laps.length * 26, 220, 24 + laps.length * 26);
      laps.forEach((t, i) => {
        this.text(`LAP ${player.lapTimes.length - laps.length + i + 1}`, 30, this.canvas.height - 28 - (laps.length - 1 - i) * 26, 14, PALETTE.hudDim, 'left', 'normal');
        this.text(fmtTime(t), 222, this.canvas.height - 28 - (laps.length - 1 - i) * 26, 14, PALETTE.hudText, 'right', 'normal');
      });
    }
    // Controls hint, fading out after the first seconds of the race.
    if (game.raceTime < 6 && game.phase === 'racing') {
      ctx.globalAlpha = Math.max(0, 1 - game.raceTime / 6);
      this.text('↑ accelerate · ↓ brake / reverse · ← → steer · SPACE drift · P pause', W / 2, H - 24, 14, PALETTE.hudText, 'center', 'normal');
      ctx.globalAlpha = 1;
    }
  }

  drawCountdown(game) {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const elapsed = game.countdownElapsed;
    const step = Math.floor(elapsed / 1000);
    const lights = ['#ff3b30', '#ff9500', '#ffd60a', '#34c759'];
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, 0, W, H);
    // Four lights across the middle: red, amber, yellow, then green.
    const labels = ['3', '2', '1', 'GO'];
    for (let i = 0; i < 4; i++) {
      const cx = W / 2 - 150 + i * 100;
      const lit = i <= step;
      ctx.fillStyle = lit ? lights[i] : '#3a3d46';
      ctx.beginPath();
      ctx.arc(cx, H / 2 - 60, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 3;
      ctx.stroke();
      if (lit) this.text(labels[i], cx, H / 2 - 60, 26, '#ffffff', 'center');
    }
    this.text('EMBER RIDGE GP', W / 2, H / 2 + 30, 30, PALETTE.hudText, 'center');
    this.text('Hold ↑ when the lights go green', W / 2, H / 2 + 70, 16, PALETTE.hudDim, 'center', 'normal');
  }

  drawTitle(game) {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    // Dusk gradient sky over the track's own colours.
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#1c1030');
    grad.addColorStop(0.55, '#57244a');
    grad.addColorStop(1, '#b3542e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    // A low sun and the ridge line the circuit is named for.
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.arc(W * 0.72, H * 0.42, 54, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2a1830';
    ctx.beginPath();
    ctx.moveTo(0, H * 0.62);
    ctx.lineTo(W * 0.2, H * 0.44);
    ctx.lineTo(W * 0.38, H * 0.58);
    ctx.lineTo(W * 0.58, H * 0.4);
    ctx.lineTo(W * 0.78, H * 0.56);
    ctx.lineTo(W, H * 0.46);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();
    this.text('EMBER RIDGE', W / 2, H * 0.24, 84, '#f5f2e8', 'center');
    this.text('GRAND PRIX', W / 2, H * 0.24 + 78, 40, PALETTE.hudAccent, 'center');
    this.text('3 laps · 4 cars · sunset circuit · brake late, drift the kink, ride the boost pads', W / 2, H * 0.24 + 132, 17, PALETTE.hudDim, 'center', 'normal');
    // Start button.
    const bx = W / 2 - 130;
    const by = H * 0.52;
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.beginPath();
    ctx.roundRect(bx, by, 260, 64, 12);
    ctx.fill();
    this.text('START RACE', W / 2, by + 32, 26, '#1c1030', 'center');
    this.text('↑ accelerate · ↓ brake / reverse · ← → steer · SPACE handbrake drift', W / 2, by + 108, 16, PALETTE.hudText, 'center', 'normal');
    this.text('P pause · M mute · R restart · first across the line after 3 laps wins', W / 2, by + 136, 16, PALETTE.hudText, 'center', 'normal');
    // The grid, so the title already shows the four cars.
    const names = game.cars.map((c) => `${c.number} ${c.name}`).join('   ·   ');
    this.text(names, W / 2, H - 48, 16, PALETTE.hudDim, 'center', 'normal');
  }

  drawPaused(game) {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, W, H);
    this.text('PAUSED', W / 2, H / 2 - 20, 44, PALETTE.hudText, 'center');
    this.text('P to resume · R to restart', W / 2, H / 2 + 30, 18, PALETTE.hudDim, 'center', 'normal');
  }

  drawResults(game) {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const ordered = [...game.cars].sort((a, b) => (a.finishTime ?? Infinity) - (b.finishTime ?? Infinity));
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(0, 0, W, H);
    const panelW = 560;
    const panelH = 120 + game.cars.length * 44;
    const px = W / 2 - panelW / 2;
    const py = H / 2 - panelH / 2;
    this.panel(px, py, panelW, panelH);
    const playerPlace = ordered.findIndex((c) => c.isPlayer) + 1;
    this.text(playerPlace === 1 ? 'YOU WIN THE EMBER RIDGE GP' : `YOU FINISH ${ordinal(playerPlace).toUpperCase()}`, W / 2, py + 40, 30, playerPlace === 1 ? PALETTE.hudAccent : PALETTE.hudText, 'center');
    this.text(`Best lap ${fmtTime(game.player.bestLap)}`, W / 2, py + 74, 16, PALETTE.hudDim, 'center', 'normal');
    ordered.forEach((car, i) => {
      const y = py + 112 + i * 44;
      const time = car.finishTime === null ? 'DNF' : fmtTime(car.finishTime);
      const best = car.bestLap === null ? '' : `best ${fmtTime(car.bestLap)}`;
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.arc(px + 36, y, 10, 0, Math.PI * 2);
      ctx.fill();
      this.text(`${i + 1}. ${car.name}`, px + 56, y, 18, PALETTE.hudText);
      this.text(time, px + panelW - 150, y, 18, PALETTE.hudText, 'right');
      this.text(best, px + panelW - 24, y, 14, PALETTE.hudDim, 'right', 'normal');
    });
    this.text('Press R or click to race again', W / 2, py + panelH - 18, 15, PALETTE.hudDim, 'center', 'normal');
  }
}

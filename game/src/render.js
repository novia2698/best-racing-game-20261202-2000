// Ember Ridge GP — rendering. One canvas, north-up camera following
// the player. The world is drawn in world coordinates (grass, track,
// kerbs, decorations, cars, skid marks, dust), then the HUD layer is
// drawn in screen coordinates by hud.js.

import { WORLD, PALETTE } from './config.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Renderer {
  constructor(canvas, track) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.track = track;
    this.camX = 0;
    this.camY = 0;
    this.zoom = 0.92;
    this.decor = this.buildDecor();
  }

  // Fixed scenery: trees ringing the circuit, a grandstand on the
  // main straight, tyre stacks guarding the hairpin. Seeded so the
  // track looks the same every run.
  buildDecor() {
    const rng = mulberry32(20261202);
    const trees = [];
    const track = this.track;
    for (let i = 0; i < 260; i++) {
      const x = rng() * WORLD.width;
      const y = rng() * WORLD.height;
      const near = track.nearest(x, y);
      if (near.dist < WORLD.roadWidth / 2 + 90) continue;
      trees.push({ x, y, r: 14 + rng() * 16, shade: rng() });
    }
    const tyreStacks = [];
    for (let k = 0; k < 10; k++) {
      const s = track.length * (0.30 + k * 0.004);
      const p = track.pointAt(s);
      const side = k % 2 === 0 ? 1 : -1;
      const off = WORLD.roadWidth / 2 + 26;
      tyreStacks.push({
        x: p.x + Math.cos(p.heading + Math.PI / 2) * off * side,
        y: p.y + Math.sin(p.heading + Math.PI / 2) * off * side,
      });
    }
    return { trees, tyreStacks };
  }

  // Camera eases toward the player and pulls back a little at speed,
  // so the sense of speed reads in the frame.
  updateCamera(player) {
    const targetZoom = 0.98 - Math.min(0.16, Math.abs(player.speed) / 3800);
    this.zoom += (targetZoom - this.zoom) * 0.06;
    this.camX += (player.x - this.camX) * 0.12;
    this.camY += (player.y - this.camY) * 0.12;
  }

  snapCamera(player) {
    this.camX = player.x;
    this.camY = player.y;
    this.zoom = 0.92;
  }

  draw(game) {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.camX, -this.camY);
    this.drawGrass(ctx);
    this.drawTrack(ctx);
    this.drawDecor(ctx);
    this.drawSkids(ctx, game.skids);
    this.drawCars(ctx, game.cars);
    this.drawParticles(ctx, game.particles);
    ctx.restore();
    this.drawSpeedLines(ctx, game.player);
    this.drawMinimap(ctx, game);
  }

  drawGrass(ctx) {
    // Mown stripes across the whole infield so the grass has texture
    // even where the camera never leaves the circuit.
    ctx.fillStyle = PALETTE.grassA;
    ctx.fillRect(this.camX - 1100, this.camY - 800, 2200, 1600);
    ctx.fillStyle = PALETTE.grassB;
    const stripe = 120;
    const x0 = Math.floor((this.camX - 1100) / stripe) * stripe;
    for (let x = x0; x < this.camX + 1100; x += stripe * 2) {
      ctx.fillRect(x, this.camY - 800, stripe, 1600);
    }
  }

  pathCentreline(ctx) {
    const pts = this.track.points;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  }

  drawTrack(ctx) {
    const road = WORLD.roadWidth;
    // Kerb: a fat red-white dashed edge under the asphalt edge.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    this.pathCentreline(ctx);
    ctx.strokeStyle = PALETTE.kerbRed;
    ctx.lineWidth = road + WORLD.kerbWidth * 2;
    ctx.stroke();
    // White kerb dashes break the red ring into alternating blocks.
    ctx.save();
    this.pathCentreline(ctx);
    ctx.setLineDash([46, 46]);
    ctx.strokeStyle = PALETTE.kerbWhite;
    ctx.lineWidth = road + WORLD.kerbWidth * 2;
    ctx.stroke();
    ctx.restore();
    // Asphalt.
    this.pathCentreline(ctx);
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = road;
    ctx.stroke();
    // Edge lines and a dashed centre line.
    this.pathCentreline(ctx);
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = road - 8;
    ctx.stroke();
    ctx.save();
    this.pathCentreline(ctx);
    ctx.setLineDash([34, 44]);
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.55;
    ctx.stroke();
    ctx.restore();
    this.drawStartLine(ctx);
    this.drawBoostPads(ctx);
  }

  drawStartLine(ctx) {
    // The checkered line across the road at sample 0: the finish
    // line that means something, because every lap is counted there.
    const p = this.track.pointAt(0);
    const nx = Math.cos(p.heading + Math.PI / 2);
    const ny = Math.sin(p.heading + Math.PI / 2);
    const half = WORLD.roadWidth / 2;
    const cell = 11.5;
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 10; i++) {
        const along = -half + i * (WORLD.roadWidth / 10);
        const cx = p.x + nx * along - Math.cos(p.heading) * (row * cell - cell);
        const cy = p.y + ny * along - Math.sin(p.heading) * (row * cell - cell);
        ctx.fillStyle = (i + row) % 2 === 0 ? '#111111' : '#f5f5f5';
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(p.heading);
        ctx.fillRect(-cell / 2, -cell / 2, cell, cell);
        ctx.restore();
      }
    }
  }

  drawBoostPads(ctx) {
    // Cyan chevrons on the asphalt where a boost pad lives, so the
    // fast line is readable at a glance.
    for (const pad of this.track.boosts) {
      const mid = (pad.start + pad.end) / 2;
      const p = this.track.pointAt(mid);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.heading);
      ctx.fillStyle = '#37e0ff';
      ctx.globalAlpha = 0.85;
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.moveTo(k * 26 - 14, -30);
        ctx.lineTo(k * 26 + 8, 0);
        ctx.lineTo(k * 26 - 14, 30);
        ctx.lineTo(k * 26 - 2, 0);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  drawDecor(ctx) {
    for (const t of this.decor.trees) {
      ctx.fillStyle = t.shade > 0.5 ? PALETTE.treeLight : PALETTE.tree;
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.arc(t.x - t.r * 0.25, t.y - t.r * 0.25, t.r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    // Grandstand on the main straight, opposite the pits.
    const gp = this.track.pointAt(this.track.length * 0.015);
    const gx = gp.x + Math.cos(gp.heading + Math.PI / 2) * (WORLD.roadWidth / 2 + 130);
    const gy = gp.y + Math.sin(gp.heading + Math.PI / 2) * (WORLD.roadWidth / 2 + 130);
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(gp.heading);
    ctx.fillStyle = PALETTE.grandstand;
    ctx.fillRect(-150, -34, 300, 68);
    ctx.fillStyle = PALETTE.grandstandRoof;
    ctx.fillRect(-160, -44, 320, 16);
    ctx.fillStyle = '#d8d2c2';
    for (let i = 0; i < 12; i++) ctx.fillRect(-140 + i * 25, -24, 14, 10);
    ctx.restore();
    for (const s of this.decor.tyreStacks) {
      ctx.fillStyle = PALETTE.tire;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3a3d46';
      ctx.beginPath();
      ctx.arc(s.x, s.y, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawSkids(ctx, skids) {
    ctx.lineCap = 'round';
    for (const s of skids) {
      ctx.strokeStyle = `rgba(20, 20, 24, ${0.5 * s.life})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
  }

  drawCars(ctx, cars) {
    // Slowest first so the leader is painted on top where cars overlap.
    const ordered = [...cars].sort((a, b) => a.totalProgress - b.totalProgress);
    for (const car of ordered) this.drawCar(ctx, car);
  }

  drawCar(ctx, car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    const L = 46;
    const Wd = 24;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.roundRect(-L / 2 + 2, -Wd / 2 + 3, L, Wd, 7);
    ctx.fill();
    // Body: a wedge nose, a cabin, a rear wing. Each car reads apart
    // by colour and by its number on the roof.
    ctx.fillStyle = car.dark;
    ctx.beginPath();
    ctx.roundRect(-L / 2, -Wd / 2, L, Wd, 7);
    ctx.fill();
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.moveTo(-L / 2 + 4, -Wd / 2 + 2);
    ctx.lineTo(L / 2 - 8, -Wd / 2 + 2);
    ctx.lineTo(L / 2, 0);
    ctx.lineTo(L / 2 - 8, Wd / 2 - 2);
    ctx.lineTo(-L / 2 + 4, Wd / 2 - 2);
    ctx.closePath();
    ctx.fill();
    // Windshield and roof.
    ctx.fillStyle = 'rgba(20, 28, 40, 0.85)';
    ctx.beginPath();
    ctx.roundRect(2, -Wd / 2 + 4, 12, Wd - 8, 3);
    ctx.fill();
    ctx.fillStyle = car.dark;
    ctx.beginPath();
    ctx.roundRect(-8, -Wd / 2 + 5, 9, Wd - 10, 3);
    ctx.fill();
    // Rear wing.
    ctx.fillStyle = car.dark;
    ctx.fillRect(-L / 2 - 2, -Wd / 2 - 2, 5, Wd + 4);
    // Number on the nose.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.number), L / 2 - 14, 0);
    // The player carries a white ring so you never lose your car in
    // the pack.
    if (car.isPlayer) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawParticles(ctx, particles) {
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life) * 0.55;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1.6 - p.life * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawSpeedLines(ctx, player) {
    // Radial streaks at the screen edge when the car is flat out:
    // speed you can see in the frame.
    const ratio = Math.min(1, Math.abs(player.speed) / 620);
    if (ratio < 0.55) return;
    const ctx2 = ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const cx = W / 2;
    const cy = H / 2;
    ctx2.strokeStyle = `rgba(255,255,255,${0.10 + ratio * 0.16})`;
    ctx2.lineWidth = 2;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + player.angle * 0.05;
      const r1 = Math.min(W, H) * 0.42;
      const r2 = r1 + 26 + ratio * 42;
      ctx2.beginPath();
      ctx2.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx2.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
      ctx2.stroke();
    }
  }

  drawMinimap(ctx, game) {
    // The whole circuit, shrunk into the corner, with a dot per car.
    const scale = 0.085;
    const mw = WORLD.width * scale;
    const mh = WORLD.height * scale;
    const ox = this.canvas.width - mw - 18;
    const oy = this.canvas.height - mh - 18;
    ctx.fillStyle = 'rgba(12, 14, 20, 0.66)';
    ctx.beginPath();
    ctx.roundRect(ox - 8, oy - 8, mw + 16, mh + 16, 10);
    ctx.fill();
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    this.pathCentreline(ctx);
    ctx.strokeStyle = '#e8e4d8';
    ctx.lineWidth = 26;
    ctx.globalAlpha = 0.9;
    ctx.stroke();
    ctx.globalAlpha = 1;
    for (const car of game.cars) {
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.arc(car.x, car.y, car.isPlayer ? 42 : 30, 0, Math.PI * 2);
      ctx.fill();
      if (car.isPlayer) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 10;
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

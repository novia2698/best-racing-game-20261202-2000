// Ember Ridge GP — the game itself: state machine, race loop, lap
// and position logic, particles and skid marks, and the deterministic
// screenshot scenes (?shot=start|race|finish) the maker uses to show
// the game at its best.

import { Track } from './track.js';
import { Car, driveAI } from './car.js';
import { Renderer } from './render.js';
import { Hud } from './hud.js';
import { Input } from './input.js';
import { AudioEngine } from './audio.js';
import { ROSTER, RACE, VIEW } from './config.js';

const params = new URLSearchParams(location.search);
const shot = params.get('shot');

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.track = new Track();
    this.renderer = new Renderer(canvas, this.track);
    this.hud = new Hud(canvas);
    this.input = new Input();
    this.audio = new AudioEngine();
    this.cars = [];
    this.player = null;
    this.particles = [];
    this.skids = [];
    this.phase = 'title';
    this.raceTime = 0;
    this.countdownElapsed = 0;
    this.lastTick = 0;
    this.lastBeepStep = -1;
    this.resultsShown = false;
    this.resetRace();
    this.input.onKeyDown = (key) => this.handleKey(key);
    if (shot === 'race' || shot === 'finish') this.setupShot(shot);
    else if (shot === 'start') this.phase = 'title';
  }

  resetRace() {
    this.cars = ROSTER.map((spec, i) => new Car(spec, this.track, i));
    this.player = this.cars[0];
    this.particles = [];
    this.skids = [];
    this.raceTime = 0;
    this.countdownElapsed = 0;
    this.lastBeepStep = -1;
    this.resultsShown = false;
    this.renderer.snapCamera(this.player);
  }

  startCountdown() {
    this.resetRace();
    this.phase = 'countdown';
    this.audio.ensure();
  }

  handleKey(key) {
    if (key === 'm') {
      this.audio.ensure();
      this.audio.toggleMute();
      return;
    }
    if (key === 'Enter' && this.phase === 'title') {
      this.startCountdown();
      return;
    }
    if (key === 'p' && (this.phase === 'racing' || this.phase === 'paused')) {
      this.phase = this.phase === 'racing' ? 'paused' : 'racing';
      return;
    }
    if (key === 'r' && this.phase !== 'title') {
      this.startCountdown();
      return;
    }
  }

  handleClick() {
    if (this.phase === 'title') {
      const W = this.canvas.width;
      const H = this.canvas.height;
      const mx = this.input.mouseX;
      const my = this.input.mouseY;
      if (mx >= W / 2 - 130 && mx <= W / 2 + 130 && my >= H * 0.52 && my <= H * 0.52 + 64) {
        this.startCountdown();
      }
      return;
    }
    if (this.phase === 'finished') this.startCountdown();
  }

  // Deterministic scenes for the screenshots: a mid-race pack on lap
  // 2, and the results table after a finished race.
  setupShot(kind) {
    if (kind === 'race') {
      this.phase = 'racing';
      this.raceTime = 27.6;
      this.cars.forEach((car, i) => {
        car.lap = 2;
        car.lapStart = 13.7;
        car.lapTimes = [13.7];
        car.bestLap = 13.7;
        car.passedCheckpoint = true;
        const s = this.track.length * (0.52 - i * 0.012);
        const p = this.track.pointAt(s);
        const side = i % 2 === 0 ? -26 : 26;
        const nx = Math.cos(p.heading + Math.PI / 2) * side;
        const ny = Math.sin(p.heading + Math.PI / 2) * side;
        car.x = p.x + nx;
        car.y = p.y + ny;
        car.angle = p.heading;
        car.s = s;
        car.speed = 470 - i * 22;
        car.slideX = Math.cos(p.heading) * car.speed;
        car.slideY = Math.sin(p.heading) * car.speed;
        car.totalProgress = this.track.length + s;
      });
      this.renderer.snapCamera(this.player);
    } else if (kind === 'finish') {
      this.phase = 'finished';
      this.raceTime = 42.4;
      this.cars.forEach((car, i) => {
        car.finished = true;
        car.finishTime = 38.8 + i * 1.2;
        car.bestLap = 12.6 + i * 0.35;
        car.lapTimes = [13.7, 12.9, 12.6 + i * 0.35];
        car.lap = 4;
        const s = this.track.length * (0.02 + i * 0.01);
        const p = this.track.pointAt(s);
        car.x = p.x;
        car.y = p.y;
        car.angle = p.heading;
        car.s = s;
      });
      this.resultsShown = true;
    }
  }

  update(dt) {
    if (this.phase === 'countdown') {
      this.countdownElapsed += dt * 1000;
      const step = Math.floor(this.countdownElapsed / 1000);
      if (step !== this.lastBeepStep && step < 4) {
        this.audio.countdownTick(step === 3);
        this.lastBeepStep = step;
      }
      if (this.countdownElapsed >= RACE.countdownMs) {
        this.phase = 'racing';
        this.raceTime = 0;
        this.cars.forEach((c) => {
          c.lapStart = 0;
        });
      }
      return;
    }
    if (this.phase !== 'racing') return;
    this.raceTime += dt;
    const wasBoosting = this.player.boosting;
    for (const car of this.cars) {
      const input = car.isPlayer ? this.input.drive() : driveAI(car, this.cars, dt, this.raceTime);
      const prevX = car.x;
      const prevY = car.y;
      car.step(input, dt, this.raceTime);
      // Skid marks trail the rear wheels while the car slides.
      if (car.skid > 0.25 && Math.abs(car.speed) > 150) {
        const bx = car.x - Math.cos(car.angle) * 16;
        const by = car.y - Math.sin(car.angle) * 16;
        this.skids.push({ x1: prevX - Math.cos(car.angle) * 16, y1: prevY - Math.sin(car.angle) * 16, x2: bx, y2: by, life: 1 });
        if (this.skids.length > 400) this.skids.splice(0, this.skids.length - 400);
      }
      // Dust puffs when the car runs off the asphalt.
      if (car.offTrack && Math.abs(car.speed) > 120 && Math.random() < 0.5) {
        this.particles.push({
          x: car.x - Math.cos(car.angle) * 18, y: car.y - Math.sin(car.angle) * 18,
          vx: (Math.random() - 0.5) * 60, vy: (Math.random() - 0.5) * 60,
          life: 1, size: 5 + Math.random() * 5, color: '#b09a72',
        });
      }
      // Smoke while drifting.
      if (car.drifting && Math.random() < 0.6) {
        this.particles.push({
          x: car.x - Math.cos(car.angle) * 18, y: car.y - Math.sin(car.angle) * 18,
          vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40,
          life: 0.8, size: 4 + Math.random() * 4, color: '#cfcfcf',
        });
      }
    }
    if (this.player.boosting && !wasBoosting) this.audio.boost();
    // Positions from total progress along the circuit.
    const ordered = [...this.cars].sort((a, b) => b.totalProgress - a.totalProgress);
    ordered.forEach((car, i) => {
      car.position = i + 1;
    });
    for (const s of this.skids) s.life -= dt * 0.12;
    this.skids = this.skids.filter((s) => s.life > 0);
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt * 1.4;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    // The race ends when every car has finished, or a while after the
    // player finishes so the table can fill in.
    if (this.player.finished && !this.resultsShown) {
      const allDone = this.cars.every((c) => c.finished);
      if (allDone || this.raceTime - this.player.finishTime > 12) {
        this.phase = 'finished';
        this.resultsShown = true;
      }
    }
    this.audio.update(this.player.speed, 620, this.player.skid, this.player.boosting);
    this.renderer.updateCamera(this.player);
  }

  frame(now) {
    const dt = Math.min(0.05, (now - this.lastTick) / 1000 || 0.016);
    this.lastTick = now;
    if (this.input.consumeClick()) this.handleClick();
    this.update(dt);
    this.renderer.draw(this);
    this.hud.draw(this);
  }

  run() {
    const loop = (now) => {
      this.frame(now);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
}

function fitCanvas(canvas) {
  // The game fills the window but keeps the 16:10 playfield the HUD
  // was laid out for, letterboxed if the window is another shape.
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
}

const canvas = document.getElementById('game');
fitCanvas(canvas);
window.addEventListener('resize', () => fitCanvas(canvas));
const game = new Game(canvas);
game.run();

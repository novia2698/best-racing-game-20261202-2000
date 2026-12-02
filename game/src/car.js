// Ember Ridge GP — cars. One arcade physics model drives the player
// and the AI alike: forward speed along the heading, a lateral slide
// that grip bleeds away, braking that matters before corners, and a
// boost pad that shoves the car down the straight.

import { PLAYER, AI } from './config.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

export class Car {
  constructor(spec, track, gridSlot) {
    this.spec = spec;
    this.track = track;
    this.name = spec.name;
    this.short = spec.short;
    this.color = spec.color;
    this.dark = spec.dark;
    this.number = spec.number;
    this.isPlayer = !!spec.isPlayer;
    // Grid slots form up behind the start line, two by two.
    const back = 26 + Math.floor(gridSlot / 2) * 52;
    const side = gridSlot % 2 === 0 ? -34 : 34;
    const start = track.pointAt(-back);
    const nx = Math.cos(start.heading + Math.PI / 2) * side;
    const ny = Math.sin(start.heading + Math.PI / 2) * side;
    this.x = start.x + nx;
    this.y = start.y + ny;
    this.angle = start.heading;
    this.speed = 0;
    this.slideX = 0;
    this.slideY = 0;
    this.s = -back;
    this.lap = 1;
    this.totalProgress = -back;
    this.finished = false;
    this.finishTime = null;
    this.lapTimes = [];
    this.lapStart = 0;
    this.bestLap = null;
    this.position = gridSlot + 1;
    this.passedCheckpoint = false;
    this.offTrack = false;
    this.boosting = false;
    this.drifting = false;
    this.skid = 0;
    this.wobbleSeed = Math.random() * 1000;
    this.raceTime = 0;
  }

  get kmh() {
    return Math.abs(this.speed) * 0.55;
  }

  // One physics step. Input is {throttle 0..1, brake 0..1, steer -1..1,
  // handbrake bool}. dt in seconds.
  step(input, dt, raceTime) {
    this.raceTime = raceTime;
    if (this.finished) {
      // A finished car coasts down the straight and pulls off the line.
      input = { throttle: 0.25, brake: 0, steer: 0, handbrake: false };
    }
    const road = this.track.offRoad(this.x, this.y);
    this.offTrack = road.off;
    const grip = this.offTrack ? PLAYER.offTrackGrip : PLAYER.grip;
    const maxSpeed = this.offTrack ? PLAYER.offTrackMax : this.spec.topSpeed;

    this.boosting = this.track.onBoost(this.s) && this.speed > 60;
    const top = this.boosting ? PLAYER.boostMax : maxSpeed;

    if (input.throttle > 0) {
      const accel = this.boosting ? PLAYER.boostAccel : PLAYER.accel;
      this.speed += accel * input.throttle * dt * (this.speed < 0 ? 2.2 : 1);
    }
    if (input.brake > 0) {
      if (this.speed > 12) this.speed -= PLAYER.brake * input.brake * dt;
      else this.speed -= PLAYER.reverseAccel * input.brake * dt;
    }
    // Rolling drag plus a little extra when the tyres are sliding.
    this.speed -= this.speed * PLAYER.drag * dt;
    this.speed -= this.speed * Math.abs(this.skid) * 0.4 * dt;
    this.speed = clamp(this.speed, -PLAYER.maxReverse, top);

    // Steering bites harder the slower you go; at full speed the car
    // still turns, but you have to brake first for the hairpin.
    const steerAuthority = clamp(1.15 - Math.abs(this.speed) / 900, 0.42, 1.15);
    const steer = input.steer * PLAYER.steerRate * steerAuthority * (this.speed >= 0 ? 1 : -1);
    this.angle += steer * dt * clamp(Math.abs(this.speed) / 140, 0, 1);

    // Handbrake kills grip: the car keeps its heading while the velocity
    // vector slides sideways, which is how you rotate through the kink.
    const handbrake = input.handbrake && Math.abs(this.speed) > 120;
    this.drifting = handbrake;
    const gripNow = handbrake ? grip * 0.25 : grip;

    const fx = Math.cos(this.angle);
    const fy = Math.sin(this.angle);
    const fwdSpeed = this.slideX * fx + this.slideY * fy;
    const latX = this.slideX - fwdSpeed * fx;
    const latY = this.slideY - fwdSpeed * fy;
    const decay = Math.exp(-gripNow * dt);
    this.slideX = fwdSpeed * fx + latX * decay;
    this.slideY = fwdSpeed * fy + latY * decay;
    // Blend the velocity vector toward the car's heading each step.
    const targetVx = fx * this.speed;
    const targetVy = fy * this.speed;
    const blend = 1 - Math.exp(-8 * dt);
    this.slideX += (targetVx - this.slideX) * blend;
    this.slideY += (targetVy - this.slideY) * blend;

    this.x += this.slideX * dt;
    this.y += this.slideY * dt;
    this.skid = clamp(Math.hypot(latX, latY) / 260, 0, 1);

    this.updateProgress();
  }

  // Advance lap / progress bookkeeping from the car's position.
  // Crossing the line only counts after the mid-track checkpoint,
  // so cutting the start straight backwards cannot farm laps.
  updateProgress() {
    const near = this.track.nearest(this.x, this.y);
    const prevS = this.s;
    this.s = near.s;
    const crossed = prevS > this.track.length * 0.75 && this.s < this.track.length * 0.25;
    const wentBack = prevS < this.track.length * 0.25 && this.s > this.track.length * 0.75;
    if (crossed && !this.finished) {
      if (this.passedCheckpoint) {
        this.lapTimes.push(this.raceTime - this.lapStart);
        const last = this.lapTimes[this.lapTimes.length - 1];
        if (this.bestLap === null || last < this.bestLap) this.bestLap = last;
        this.lap += 1;
        this.lapStart = this.raceTime;
        if (this.lap > 3) {
          this.finished = true;
          this.finishTime = this.raceTime;
        }
      }
      this.passedCheckpoint = false;
    } else if (wentBack) {
      this.passedCheckpoint = false;
    }
    // The checkpoint only counts when the car drives forward across
    // the mid-track point during this lap — never from where the car
    // happens to start, which sits just behind the line at over half
    // a lap's distance. The step-size guard keeps the first frame's
    // jump from the grid slot's negative offset from counting.
    if (
      Math.abs(this.s - prevS) < this.track.length * 0.1 &&
      prevS < this.track.length * 0.5 &&
      this.s >= this.track.length * 0.5
    ) {
      this.passedCheckpoint = true;
    }
    const lapBase = Math.min(this.lap, 3) - 1;
    this.totalProgress = lapBase * this.track.length + this.s + (this.finished ? 100000 : 0);
  }

  resetToTrack() {
    // Pick the car up and put it back on the centreline, facing the
    // road, at a crawl — the recovery for a bad off-track excursion.
    const p = this.track.pointAt(this.s);
    this.x = p.x;
    this.y = p.y;
    this.angle = p.heading;
    this.speed = 40;
    this.slideX = Math.cos(p.heading) * 40;
    this.slideY = Math.sin(p.heading) * 40;
  }
}

// An AI driver: chase a lookahead point on the centreline, brake for
// the bend ahead, and run a touch quicker when behind so the field
// stays close for the whole race.
export function driveAI(car, rivals, dt, raceTime) {
  const track = car.track;
  const look = AI.lookaheadBase + Math.abs(car.speed) * AI.lookaheadPerSpeed;
  const target = track.pointAt(car.s + look);
  const wobble = Math.sin(raceTime * 0.7 + car.wobbleSeed) * AI.wobble * 30;
  const nx = Math.cos(target.heading + Math.PI / 2) * wobble;
  const ny = Math.sin(target.heading + Math.PI / 2) * wobble;
  const wantAngle = Math.atan2(target.y + ny - car.y, target.x + nx - car.x);
  const steer = clamp(angleDiff(wantAngle, car.angle) * 1.6, -1, 1);

  // Corner speed: the sharper the bend in the next stretch, the
  // earlier the driver lifts. Braver drivers carry more speed in.
  let bend = 0;
  for (let k = 0; k < 20; k += 4) bend = Math.max(bend, track.curvature[(target.index + k) % track.count]);
  const cornerSpeed = 620 - bend * 2600 * AI.cornerSlowdown * (2 - car.spec.bravery);
  let targetSpeed = Math.min(car.spec.topSpeed, Math.max(180, cornerSpeed));

  // Rubber-banding: a rival behind the player finds a little extra
  // pace, one ahead eases off, so nobody runs away with the race.
  const player = rivals.find((r) => r.isPlayer);
  if (player && !car.finished) {
    const gap = player.totalProgress - car.totalProgress;
    if (gap > 0) targetSpeed *= 1 + Math.min(AI.rubberBand, gap / 9000);
    else targetSpeed *= 1 - Math.min(0.04, -gap / 12000);
  }
  targetSpeed *= car.spec.skill;

  const throttle = car.speed < targetSpeed ? 1 : 0;
  const brake = car.speed > targetSpeed + 30 ? 1 : 0;
  // A touch of handbrake through the tightest corners rotates the car.
  const handbrake = bend > 0.055 && Math.abs(steer) > 0.7 && car.speed > 300;
  return { throttle, brake, steer, handbrake };
}

// Ember Ridge GP — the circuit itself. A closed Catmull-Rom spline
// through TRACK_POINTS, sampled into a dense centreline so the cars,
// the renderer and the race logic all share one notion of "where the
// road is, how far along it you are, and which way it bends".

import { TRACK_POINTS, WORLD, BOOST_PADS } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sample the closed spline every few pixels of arc length.
function sampleCentreline(points, step = 9) {
  const n = points.length;
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let t = 0; t < 1; t += 0.06) raw.push(catmullRom(p0, p1, p2, p3, t));
  }
  // Resample to even arc-length spacing so distance along the track
  // is proportional to the sample index.
  const dense = [];
  let acc = 0;
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i];
    const b = raw[(i + 1) % raw.length];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    acc += d;
    if (acc >= step || i === 0) {
      dense.push(a);
      acc = 0;
    }
  }
  return dense;
}

export class Track {
  constructor() {
    this.points = sampleCentreline(TRACK_POINTS);
    this.count = this.points.length;
    // Cumulative arc length at each sample, and the total lap length.
    this.s = new Float64Array(this.count + 1);
    for (let i = 0; i < this.count; i++) {
      const a = this.points[i];
      const b = this.points[(i + 1) % this.count];
      this.s[i + 1] = this.s[i] + Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    this.length = this.s[this.count];
    // Heading of the road at each sample, for car orientation and AI.
    this.heading = new Float64Array(this.count);
    for (let i = 0; i < this.count; i++) {
      const a = this.points[(i - 1 + this.count) % this.count];
      const b = this.points[(i + 1) % this.count];
      this.heading[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
    }
    // Curvature ahead: how sharply the road bends, used to set the
    // cornering speed. Sampled as the heading change over a window.
    this.curvature = new Float64Array(this.count);
    const win = 14;
    for (let i = 0; i < this.count; i++) {
      let dh = 0;
      for (let k = 0; k < win; k++) {
        let d = this.heading[(i + k + 1) % this.count] - this.heading[(i + k) % this.count];
        while (d > Math.PI) d -= 2 * Math.PI;
        while (d < -Math.PI) d += 2 * Math.PI;
        dh += Math.abs(d);
      }
      this.curvature[i] = dh / win;
    }
    // Boost pads as sample ranges, resolved from fractions of lap length.
    this.boosts = BOOST_PADS.map((pad) => ({
      start: pad.s * this.length,
      end: (pad.s + pad.length) * this.length,
    }));
    // Start/finish sits at sample 0: the first control point is on the
    // main straight, and the grid forms up just behind it.
    this.startIndex = 0;
  }

  // Distance along the lap (0..length) of the centreline sample nearest
  // to (x, y), plus how far off the centreline the point is.
  nearest(x, y) {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < this.count; i++) {
      const p = this.points[i];
      const dx = p[0] - x;
      const dy = p[1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return { index: best, s: this.s[best], dist: Math.sqrt(bestD) };
  }

  pointAt(s) {
    // Binary search over cumulative arc length, then interpolate
    // between the two bracketing samples for a smooth position.
    const wrapped = ((s % this.length) + this.length) % this.length;
    let lo = 0;
    let hi = this.count;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.s[mid] <= wrapped) lo = mid + 1;
      else hi = mid;
    }
    const i = Math.max(0, lo - 1) % this.count;
    const segLen = this.s[i + 1] - this.s[i] || 1;
    const t = (wrapped - this.s[i]) / segLen;
    const a = this.points[i];
    const b = this.points[(i + 1) % this.count];
    return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, heading: this.heading[i], index: i };
  }

  onBoost(s) {
    const wrapped = ((s % this.length) + this.length) % this.length;
    return this.boosts.some((pad) => wrapped >= pad.start && wrapped <= pad.end);
  }

  // Is (x, y) on the asphalt, and how far from the centreline?
  offRoad(x, y) {
    const near = this.nearest(x, y);
    return { off: near.dist > WORLD.roadWidth / 2, dist: near.dist, s: near.s, index: near.index };
  }
}

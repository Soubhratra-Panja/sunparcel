/* SunParcel | pure geometry and scheduling, shared by the renderer, worker and tests */
'use strict';
(function (root) {
  const rad = Math.PI / 180,
    dayMS = 86400000,
    step = 10,
    slots = 144;
  const clamp = (v, min, max) => Math.max(min, Math.min(v, max));
  function example() {
    return {
      version: 1,
      name: 'Kolkata terrace',
      lat: 22.57,
      lon: 88.36,
      utc: 5.5,
      bearing: 0,
      cols: 10,
      rows: 7,
      pitch: 1,
      date: '2026-03-21',
      blocks: [
        { name: 'Stairwell', x: 0, y: 0, w: 3, d: 2, h: 3.4 },
        { name: 'Water store', x: 8, y: 0, w: 2, d: 2, h: 2.6 },
        { name: 'West screen', x: 0, y: 3, w: 1, d: 4, h: 1.9 },
        { name: 'South screen', x: 6, y: 6, w: 4, d: 1, h: 1.4 },
      ],
      plants: [
        { name: 'Tomato', min: 6, max: 10, pos: 36, lock: false, kind: 0 },
        { name: 'Basil', min: 4, max: 7, pos: 24, lock: false, kind: 1 },
        { name: 'Fern', min: 1, max: 4, pos: 52, lock: false, kind: 2 },
      ],
    };
  }
  function toDay(date) {
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw Error('Choose a date.');
    const time = Date.parse(date + 'T00:00:00Z'),
      year = Number(date.slice(0, 4));
    if (
      !Number.isFinite(time) ||
      new Date(time).toISOString().slice(0, 10) !== date ||
      year < 1901 ||
      year > 2099
    )
      throw Error('Choose a real date from 1901 to 2099.');
    return {
      year,
      ordinal: 1 + (time - Date.UTC(year, 0, 1)) / dayMS,
      days: (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / dayMS,
    };
  }
  function inside(o, x, y) {
    return x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.d;
  }
  function blocker(p, pos) {
    return p.blocks.findIndex((b) => inside(b, pos % p.cols, Math.floor(pos / p.cols)));
  }
  function validate(p) {
    if (!p || p.version !== 1 || !Array.isArray(p.blocks) || !Array.isArray(p.plants))
      throw Error('Choose a SunParcel version 1 plan.');
    const range = (name, n, a, b, integer = false) => {
      if (!Number.isFinite(n) || n < a || n > b || (integer && !Number.isInteger(n)))
        throw Error(`${name} must be ${integer ? 'a whole number ' : ''}between ${a} and ${b}.`);
      return n;
    };
    const name = (s) => {
      if (typeof s !== 'string' || !s.trim() || s.length > 36)
        throw Error('Names need 1–36 characters.');
      return s.trim();
    };
    toDay(p.date);
    const clean = {
      version: 1,
      name: name(p.name),
      date: p.date,
      lat: range('Latitude', p.lat, -90, 90),
      lon: range('Longitude', p.lon, -180, 180),
      utc: range('UTC offset', p.utc, -12, 14),
      bearing: range('Bearing', p.bearing, 0, 359.99),
      cols: range('Columns', p.cols, 4, 18, true),
      rows: range('Rows', p.rows, 4, 14, true),
      pitch: range('Tile size', p.pitch, 0.25, 5),
      blocks: [],
      plants: [],
    };
    range('Structures', p.blocks.length, 0, 12);
    range('Plants', p.plants.length, 1, 8);
    const seen = new Set();
    for (const b of p.blocks) {
      const obj = {
        name: name(b.name),
        x: range('West edge', b.x, 0, p.cols - 1, true),
        y: range('North edge', b.y, 0, p.rows - 1, true),
        w: range('Width', b.w, 1, p.cols - b.x, true),
        d: range('Depth', b.d, 1, p.rows - b.y, true),
        h: range('Height', b.h, 0.1, 15),
      };
      for (let a = b.x; a < b.x + b.w; a++)
        for (let c = b.y; c < b.y + b.d; c++) {
          const id = c * p.cols + a;
          if (seen.has(id)) throw Error('Structures cannot overlap.');
          seen.add(id);
        }
      clean.blocks.push(obj);
    }
    for (const f of p.plants) {
      const pos = range('Plant position', f.pos, 0, p.cols * p.rows - 1, true);
      if (seen.has(pos)) throw Error('Every plant needs its own open tile.');
      seen.add(pos);
      clean.plants.push({
        name: name(f.name),
        min: range('Minimum hours', f.min, 0, 24),
        max: range('Maximum hours', f.max, f.min, 24),
        pos,
        lock: f.lock === true,
        kind: range('Plant type', f.kind, 0, 2, true),
      });
    }
    return clean;
  }
  // NOAA fractional-year approximation. Rotate ENU into grid right, grid down, up.
  function sun(p, day, minutes) {
    const g = ((2 * Math.PI) / day.days) * (day.ordinal - 1 + minutes / 1440 - 0.5);
    const c = Math.cos(g),
      s = Math.sin(g),
      c2 = c * c - s * s,
      s2 = 2 * s * c;
    const eq = 229.18 * (0.000075 + 0.001868 * c - 0.032077 * s - 0.014615 * c2 - 0.040849 * s2);
    const d =
      0.006918 -
      0.399912 * c +
      0.070257 * s -
      0.006758 * c2 +
      0.000907 * s2 -
      0.002697 * Math.cos(3 * g) +
      0.00148 * Math.sin(3 * g);
    const hour = ((minutes + eq + 4 * p.lon - 60 * p.utc) / 4 - 180) * rad;
    const a = p.lat * rad,
      r = p.bearing * rad;
    const u = Math.cos(d) * Math.cos(hour),
      v = Math.sin(d);
    const east = -Math.cos(d) * Math.sin(hour),
      north = v * Math.cos(a) - u * Math.sin(a),
      z = v * Math.sin(a) + u * Math.cos(a);
    return {
      x: east * Math.cos(r) - north * Math.sin(r),
      y: -north * Math.cos(r) - east * Math.sin(r),
      z,
      alt: Math.asin(clamp(z, -1, 1)) / rad,
      az: (Math.atan2(east, north) / rad + 360) % 360,
    };
  }
  // Ray/slab interval in tile units. Each bit identifies one independent occluder.
  function shade(p, x, y, ray, all = false) {
    if (ray.z <= 0) return -1;
    let mask = 0;
    for (let j = 0; j < p.blocks.length; j++) {
      const o = p.blocks[j];
      let enter = 0,
        exit = o.h / (ray.z * p.pitch);
      if (Math.abs(ray.x) < 1e-10) {
        if (x < o.x || x > o.x + o.w) continue;
      } else {
        const a = (o.x - x) / ray.x,
          b = (o.x + o.w - x) / ray.x;
        enter = Math.max(enter, Math.min(a, b));
        exit = Math.min(exit, Math.max(a, b));
      }
      if (enter > exit) continue;
      if (Math.abs(ray.y) < 1e-10) {
        if (y < o.y || y > o.y + o.d) continue;
      } else {
        const a = (o.y - y) / ray.y,
          b = (o.y + o.d - y) / ray.y;
        enter = Math.max(enter, Math.min(a, b));
        exit = Math.min(exit, Math.max(a, b));
      }
      if (enter <= exit) {
        mask |= 1 << j;
        if (!all) break;
      }
    }
    return mask;
  }
  function openTiles(p) {
    return Array.from({ length: p.cols * p.rows }, (_, i) => i).filter((i) => blocker(p, i) === -1);
  }
  function study(p, day = toDay(p.date)) {
    const open = openTiles(p),
      total = p.cols * p.rows;
    const hours = new Float64Array(total).fill(-1),
      rays = Array.from({ length: slots }, (_, k) => sun(p, day, (k + 0.5) * step));
    const tracks = Array(total).fill(null),
      light = rays.filter((r) => r.z > 0).length;
    for (const i of open) {
      const x = (i % p.cols) + 0.5,
        y = Math.floor(i / p.cols) + 0.5;
      const track = Int16Array.from(rays, (r) => shade(p, x, y, r, true));
      tracks[i] = track;
      hours[i] = track.reduce((n, b) => n + (b === 0), 0) / 6;
    }
    return { hours, tracks, daylight: light / 6, open };
  }
  function audit(p, track) {
    let night = 0,
      direct = 0,
      shared = 0;
    const recover = p.blocks.map(() => 0),
      windows = [];
    for (let k = 0; k < slots; k++) {
      const m = track[k];
      if (m < 0) night++;
      else if (m === 0) {
        direct++;
        if (k === 0 || track[k - 1] !== 0) windows.push([k * step, 0]);
        windows.at(-1)[1] = (k + 1) * step;
      } else if ((m & (m - 1)) === 0) recover[Math.log2(m)]++;
      else shared++;
    }
    return {
      night: night * step,
      direct: direct * step,
      shared: shared * step,
      recover: recover.map((v) => v * step),
      windows,
    };
  }
  function annual(p, progress = () => {}) {
    const { year, days } = toDay(p.date),
      open = openTiles(p);
    const totals = new Uint8Array(days * p.cols * p.rows),
      means = new Float32Array(12 * p.cols * p.rows),
      months = new Uint8Array(days),
      lengths = new Uint8Array(12);
    for (let j = 0; j < days; j++) {
      const month = new Date(Date.UTC(year, 0, 1 + j)).getUTCMonth();
      months[j] = month;
      lengths[month]++;
      const rays = [];
      for (let m = step / 2; m < 1440; m += step) {
        const r = sun(p, { ordinal: j + 1, days }, m);
        if (r.z > 0) rays.push(r);
      }
      for (const i of open) {
        const x = (i % p.cols) + 0.5,
          y = Math.floor(i / p.cols) + 0.5;
        let n = 0;
        for (const r of rays) if (!shade(p, x, y, r)) n++;
        totals[i * days + j] = n;
        means[i * 12 + month] += n;
      }
      if (j % 25 === 0) progress(Math.round((j * 100) / days));
    }
    for (const i of open) for (let m = 0; m < 12; m++) means[i * 12 + m] /= lengths[m] * 6;
    return { means, totals, days, months, lengths, open };
  }
  function metrics(data, plant, i, start = 0, end = 11) {
    let days = 0,
      met = 0,
      error = 0,
      total = 0,
      dist = 0;
    const mid = (plant.min + plant.max) / 2;
    const take = (h) => {
      days++;
      total += h;
      const miss = Math.max(0, plant.min - h, h - plant.max);
      if (!miss) met++;
      error += miss ** 2;
      dist += Math.abs(h - mid);
    };
    if (data.hours) take(data.hours[i]);
    else
      for (let d = 0; d < data.days; d++) {
        const m = data.months[d];
        if (start <= end ? m >= start && m <= end : m >= start || m <= end)
          take(data.totals[i * data.days + d] / 6);
      }
    return { days, met, mean: total / days, error: error / days, dist: dist / days };
  }
  // Exact one-to-one placement. For every prefix of open tiles, keep the best
  // way to seat each subset of movable pots. Descending masks prevent reuse.
  function optimize(p, data, start = 0, end = 11) {
    const fixed = new Set(p.plants.filter((v) => v.lock).map((v) => v.pos));
    const moving = p.plants.map((v, j) => j).filter((j) => !p.plants[j].lock),
      size = 1 << moving.length;
    const dp = Array(size).fill(null);
    dp[0] = { met: 0, error: 0, dist: 0, travel: 0, positions: p.plants.map((v) => v.pos) };
    const better = (a, b) =>
      !b ||
      a.met > b.met ||
      (a.met === b.met &&
        (a.error < b.error - 1e-8 ||
          (Math.abs(a.error - b.error) < 1e-8 &&
            (a.dist < b.dist - 1e-8 || (Math.abs(a.dist - b.dist) < 1e-8 && a.travel < b.travel)))));
    for (const i of data.open) {
      if (fixed.has(i)) continue;
      const options = moving.map((j) => metrics(data, p.plants[j], i, start, end));
      for (let mask = size - 1; mask >= 0; mask--) {
        const prior = dp[mask];
        if (!prior) continue;
        for (let k = 0; k < moving.length; k++) {
          const flag = 1 << k;
          if (flag & mask) continue;
          const j = moving[k],
            v = options[k],
            pos = p.plants[j].pos;
          const a = {
            met: prior.met + v.met,
            error: prior.error + v.error,
            dist: prior.dist + v.dist,
            travel:
              prior.travel +
              Math.abs((i % p.cols) - (pos % p.cols)) +
              Math.abs(Math.floor(i / p.cols) - Math.floor(pos / p.cols)),
          };
          if (better(a, dp[mask | flag])) {
            a.positions = prior.positions.slice();
            a.positions[j] = i;
            dp[mask | flag] = a;
          }
        }
      }
    }
    if (!dp.at(-1)) throw Error('There are too few open tiles for this collection.');
    return dp.at(-1).positions;
  }
  function key(p) {
    return JSON.stringify([
      p.cols,
      p.rows,
      p.pitch,
      p.blocks,
      p.date.slice(0, 4),
      p.lat,
      p.lon,
      p.utc,
      p.bearing,
    ]);
  }
  const api = {
    example,
    validate,
    toDay,
    sun,
    shade,
    openTiles,
    study,
    annual,
    audit,
    metrics,
    optimize,
    blocker,
    inside,
    key,
    clamp,
    step,
    slots,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Solar = api;
})(globalThis);

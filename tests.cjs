const test = require('node:test'),
  assert = require('node:assert/strict'),
  S = require('./solar'),
  V = require('./scene');
const p = S.validate(S.example()),
  a = S.annual(p),
  d = S.study(p);
test('Gregorian leap year and invalid dates', () => {
  assert.equal(S.toDay('2024-12-31').ordinal, 366);
  assert.equal(S.toDay('2025-12-31').days, 365);
  for (const date of ['2023-02-29', '2023-04-31', '2100-01-01', 'abc'])
    assert.throws(() => S.toDay(date));
});
test('near equinox at Greenwich, east in morning and west in afternoon', () => {
  const q = { ...p, lat: 0, lon: 0, utc: 0 },
    day = S.toDay(p.date);
  assert.ok(S.sun(q, day, 728).alt > 89);
  assert.ok(S.sun(q, day, 480).x > 0.8);
  assert.ok(S.sun(q, day, 960).x < -0.8);
});
test('polar day and night', () => {
  const q = { ...p, lat: 90, blocks: [] };
  assert.equal(S.study(q, S.toDay('2026-06-21')).daylight, 24);
  assert.equal(S.study(q, S.toDay('2026-12-21')).daylight, 0);
});
test('bearing preserves elevation and rotates local axes', () => {
  for (let minute = 0; minute < 1440; minute += 15) {
    let x = S.sun(p, S.toDay(p.date), minute),
      y = S.sun({ ...p, bearing: 90 }, S.toDay(p.date), minute);
    assert.ok(Math.abs(x.x * x.x + x.y * x.y + x.z * x.z - 1) < 1e-10);
    assert.ok(Math.abs(y.x - x.y) < 1e-10 && Math.abs(y.y + x.x) < 1e-10);
    assert.equal(x.z, y.z);
  }
});
test('axis parallel rays and finite height', () => {
  const q = { ...p, blocks: [{ x: 1, y: 1, w: 1, d: 1, h: 1 }] };
  assert.equal(S.shade(q, 0.5, 1.5, { x: 1, y: 0, z: 1 }), 1);
  assert.equal(S.shade(q, 0.5, 1.5, { x: 1, y: 0, z: 3 }), 0);
  assert.equal(S.shade(q, 0.5, 0.5, { x: 1, y: 0, z: 1 }), 0);
  assert.equal(S.shade(q, 1.5, 2.5, { x: 0, y: -1, z: 1 }), 1);
  assert.equal(S.shade(q, 1.5, 2.5, { x: 0, y: 1, z: 1 }), 0);
  assert.equal(S.shade(q, 1.5, 2.5, { x: 0, y: 0, z: -1 }), -1);
});
test('a wall twice as high cannot reduce shade', () => {
  let q = structuredClone(p);
  q.blocks[3].h *= 2;
  const alt = S.study(q);
  assert.ok(d.open.every((i) => alt.hours[i] <= d.hours[i]));
});
test('bit mask attribution agrees with physically removing each box', () => {
  p.blocks.forEach((b, j) => {
    const next = S.study({ ...p, blocks: p.blocks.filter((_, k) => k !== j) });
    for (const i of d.open) {
      const x = S.audit(p, d.tracks[i]);
      assert.equal(x.recover[j], Math.round((next.hours[i] - d.hours[i]) * 60));
      assert.equal(x.direct + x.night + x.shared + x.recover.reduce((a, b) => a + b), 1440);
      assert.equal(
        x.windows.reduce((n, [a, b]) => n + b - a, 0),
        x.direct,
      );
    }
  });
});
test('annual and single day studies agree for every open tile', () => {
  const day = S.toDay(p.date);
  for (const i of d.open) assert.equal(a.totals[i * a.days + day.ordinal - 1] / 6, d.hours[i]);
});
test('test leap-year month means, constant open sky and wrapping seasons', () => {
  const q = { ...p, blocks: [], date: '2024-03-01' },
    r = S.annual(q);
  assert.equal(r.days, 366);
  assert.equal(r.lengths[1], 29);
  assert.equal(S.metrics(r, p.plants[1], 2, 10, 1).days, 121);
  for (const i of r.open)
    for (let j = 0; j < 12; j++) {
      const m = S.metrics(r, p.plants[0], i, j, j);
      assert.ok(Math.abs(m.mean - r.means[i * 12 + j]) < 1e-5);
      assert.equal(r.means[j], r.means[i * 12 + j]);
    }
});
test('documented sample scores and distinct placements', () => {
  const v = S.optimize(p, a);
  assert.deepEqual(v, [52, 17, 56]);
  assert.deepEqual(
    p.plants.map((f) => S.metrics(a, f, f.pos).met),
    [132, 44, 0],
  );
  assert.deepEqual(
    p.plants.map((f, j) => S.metrics(a, f, v[j]).met),
    [365, 343, 171],
  );
});
test('locked pots, blocked cells and eight simultaneous assignments', () => {
  const q = structuredClone(p);
  q.plants[1].lock = true;
  for (let j = 0; j < 5; j++) q.plants.push({ ...q.plants[0], pos: 40 + j + 1 });
  const v = S.optimize(S.validate(q), d);
  assert.equal(v[1], 24);
  assert.equal(new Set(v).size, 8);
  assert.ok(v.every((i) => d.open.includes(i)));
});
test('exhaustive reference search agrees with the assignment solver', () => {
  const q = S.validate({
      ...p,
      cols: 4,
      rows: 4,
      blocks: [{ ...p.blocks[0], w: 2, d: 2 }],
      plants: p.plants.map((f, j) => ({ ...f, pos: 12 + j })),
    }),
    r = S.annual(q);
  for (const [from, to] of [
    [0, 11],
    [10, 2],
    [5, 5],
  ]) {
    const values = q.plants.map((f) =>
      Object.fromEntries(r.open.map((i) => [i, S.metrics(r, f, i, from, to)])),
    );
    const score = (v) =>
      v.reduce(
        (a, i, j) => [a[0] - values[j][i].met, a[1] + values[j][i].error, a[2] + values[j][i].dist],
        [0, 0, 0],
      );
    let possibilities = [];
    for (const i of r.open)
      for (const j of r.open)
        for (const k of r.open) if (i !== j && j !== k && i !== k) possibilities.push(score([i, j, k]));
    assert.equal(possibilities.length, 1320);
    possibilities.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
    let actual = score(S.optimize(q, r, from, to));
    assert.ok(actual.every((v, j) => Math.abs(v - possibilities[0][j]) < 1e-7));
  }
});
test('malformed imports, overlaps and unknown properties', () => {
  for (const patch of [
    { cols: 100 },
    { lat: 91 },
    { bearing: -10 },
    { rows: 5 },
    { pitch: 0 },
    { blocks: [p.blocks[0], p.blocks[0]] },
    { plants: [] },
    { plants: [{ ...p.plants[0], pos: 0 }] },
    { plants: [{ ...p.plants[0], min: 8, max: 5 }] },
  ])
    assert.throws(() => S.validate({ ...p, ...patch }));
  assert.deepEqual(S.validate({ ...p, extra: 'ignore' }), p);
});
test('geometry cache ignores only date within year and plant choices', () => {
  assert.equal(S.key({ ...p, date: '2026-01-01', plants: [] }), S.key(p));
  assert.notEqual(S.key({ ...p, utc: 0 }), S.key(p));
  assert.notEqual(S.key({ ...p, date: '2028-01-01' }), S.key(p));
});
test('projected shadow hull is convex and colour scale is bounded', () => {
  assert.equal(
    V.hull([
      [0, 0],
      [1, 0],
      [1, 1],
      [0.5, 0.5],
      [0, 1],
    ]).length,
    4,
  );
  assert.equal(V.heat(12), V.heat(24));
});

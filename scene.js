'use strict';
(function (root) {
  const colors = ['#7674ac', '#75a5c6', '#82cbb7', '#dee48b', '#ffca57', '#ff9449', '#ed6842'];
  function heat(h) {
    const v = Math.max(0, Math.min(5.9999, h / 2)),
      j = Math.floor(v);
    const rgb = colors.map((s) => [1, 3, 5].map((k) => parseInt(s.slice(k, k + 2), 16)));
    return 'rgb(' + rgb[j].map((n, i) => Math.round(n + (rgb[j + 1][i] - n) * (v - j))).join(',') + ')';
  }
  function hull(points) {
    const pts = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    function half(list) {
      const out = [];
      for (const pt of list) {
        while (out.length >= 2) {
          let a = out.at(-2),
            b = out.at(-1);
          if ((b[0] - a[0]) * (pt[1] - a[1]) > (b[1] - a[1]) * (pt[0] - a[0])) break;
          out.pop();
        }
        out.push(pt);
      }
      return out.slice(0, -1);
    }
    return half(pts).concat(half(pts.reverse()));
  }
  function render(
    g,
    W,
    H,
    p,
    { ray, values, selected = -1, hover = -1, top = false, layer = 'live', focus = -1 },
  ) {
    const TAU = Math.PI * 2,
      night = layer === 'live' && ray.z <= 0,
      warm = layer === 'live' && ray.z > 0 && ray.alt < 20;
    const gradient = (x1, y1, x2, y2, a, b) => {
      let r = g.createLinearGradient(x1, y1, x2, y2);
      r.addColorStop(0, a);
      r.addColorStop(1, b);
      return r;
    };
    function path(pts, fill, stroke, width = 1, close = true) {
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      if (close) g.closePath();
      if (fill) {
        g.fillStyle = fill;
        g.fill();
      }
      if (stroke) {
        g.strokeStyle = stroke;
        g.lineWidth = width;
        g.stroke();
      }
    }
    const line = (a, b, c, w = 1) => path([a, b], null, c, w, false);
    function oval(x, y, w, h, c, ang = 0) {
      g.beginPath();
      g.ellipse(x, y, w, h, ang, 0, TAU);
      g.fillStyle = c;
      g.fill();
    }
    function txt(t, x, y, size, c, weight = 700) {
      g.fillStyle = c;
      g.font = weight + ' ' + size + 'px "Segoe UI",sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(t, x, y);
    }
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.clearRect(0, 0, W, H);
    g.fillStyle = gradient(
      0,
      0,
      0,
      H,
      night ? '#142745' : warm ? '#fdcc98' : '#abdcca',
      night ? '#668295' : warm ? '#fff1ca' : '#f4f2d8',
    );
    g.fillRect(0, 0, W, H);
    if (!top) {
      const sunX = W * 0.788,
        sunY = H * 0.178,
        sz = Math.min(W, H) * 0.068;
      for (let i = 4; i >= 1; i--) oval(sunX, sunY, sz * i, sz * i, night ? '#f9eeff08' : '#fff1b124');
      oval(sunX, sunY, sz, sz, night ? '#fff9d9' : '#fff1a7');
      if (night) oval(sunX + sz * 0.38, sunY - sz * 0.26, sz * 0.88, sz * 0.89, '#2f4258');
      for (let j = 0; j < 18; j++) {
        const x = (j * 191.7) % W,
          y = H * (0.08 + ((j * 23) % 29) / 87);
        if (night) {
          oval(x, y, 1, 1, '#ffffffbc');
          continue;
        }
        oval(x, y, 10 + j * 2.6, 1.8, '#fffdea59');
        if (j % 4 === 0) oval(x + 12, y - 3, 14, 4, '#fffdea59');
      }
      for (let k = 0; k < 2; k++) {
        for (let j = 0; j < 35; j++) {
          const x = (W * (j - 1)) / 31,
            wide = (W * (1 + ((j * 5) % 6) / 4)) / 32,
            y = H * (0.38 + 0.17 * k - 0.113 * Math.sin(j * 32.9 + k * 11));
          g.fillStyle = night ? '#182a4a47' : k ? '#6fada32d' : '#6caeac23';
          g.fillRect(x, y, wide, H - y);
          g.fillRect(x + wide * 0.2, y - 5, wide * 0.53, 5);
          g.fillStyle = night ? '#fce4a373' : '#fffce14f';
          for (let u = 0; u < 3; u++)
            for (let i = 0; i < 3; i++)
              if ((u + i + j) % 3)
                g.fillRect(x + wide * (0.15 + i * 0.26), y + 7 + 8 * u, wide * 0.12, 3);
        }
      }
      g.fillStyle = gradient(
        0,
        H * 0.45,
        0,
        H,
        night ? '#22354900' : '#d6ebd700',
        night ? '#314660' : '#dceddc',
      );
      g.fillRect(0, H * 0.45, W, H * 0.55);
      for (let j = 0; j < 4; j++) {
        const x = W * (0.1 + j * 0.052),
          y = H * (0.235 - 0.032 * Math.sin(j * 2));
        path(
          [
            [x - 6, y - 2],
            [x - 2, y - 1],
            [x, y + 1],
            [x + 2, y - 2],
            [x + 6, y - 4],
          ],
          null,
          night ? '#e4efdf' : '#467970',
          1.3,
          false,
        );
      }
    }
    const cx = top ? 1 : 0.843,
      sx = top ? 0 : 0.538,
      incline = top ? 1 : 0.565,
      up = top ? 0 : 0.825;
    const height = (b) => (top ? 0 : Math.min(b.h / p.pitch, 5));
    const extent = Math.max(
      0.6,
      ...p.blocks.map((b) => height(b) * up - (b.x * sx + b.y * cx) * incline),
    );
    const width = p.cols * cx + p.rows * sx,
      depth = (p.cols * sx + p.rows * cx) * incline;
    const pad = top ? 44 : Math.max(31, H * 0.079);
    const scale = Math.min(
      (W - (top ? 68 : 44)) / width,
      (H - pad - (top ? 31 : 42)) / (extent + depth + (top ? 0 : 0.96)),
    );
    const ox = (W - width * scale) / 2 + p.rows * sx * scale,
      oy =
        pad +
        scale * extent +
        (H - pad - (top ? 31 : 42) - scale * (extent + depth + (top ? 0 : 0.96))) * 0.5;
    const pt = (x, y, z = 0) => [
      ox + (x * cx - y * sx) * scale,
      oy + ((x * sx + y * cx) * incline - z * up) * scale,
    ];
    const tile = (x, y, w = 1, d = 1, z = 0) =>
      [
        [x, y],
        [x + w, y],
        [x + w, y + d],
        [x, y + d],
      ].map((a) => pt(...a, z));
    const surface = tile(0, 0, p.cols, p.rows);
    const face = (a, b, c, d, co, stroke) => path([a, b, c, d], co, stroke, 0.75);
    function prism(x, y, w, d, z, h, roof, left, right, edge) {
      let a = tile(x, y, w, d, z),
        b = tile(x, y, w, d, z + h);
      if (!top) {
        face(a[2], a[3], b[3], b[2], left, edge);
        face(a[1], a[2], b[2], b[1], right, edge);
      }
      path(b, roof, edge, 0.9);
      return b;
    }
    if (!top) {
      g.save();
      g.shadowColor = '#28584d55';
      g.shadowBlur = 24;
      g.shadowOffsetY = 16;
      path(tile(0, 0, p.cols, p.rows, -0.9), '#385956');
      g.restore();
      prism(0, 0, p.cols, p.rows, -1.06, 0.94, '#799b91', '#3b665f', '#234746');
      for (let i = 0; i < p.cols; i++)
        path(
          [
            pt(i + 0.17, p.rows, -0.37),
            pt(i + 0.83, p.rows, -0.37),
            pt(i + 0.83, p.rows, -0.93),
            pt(i + 0.17, p.rows, -0.93),
          ],
          night && i % 2 ? '#ffc974' : '#173f40',
        );
      for (let j = 0; j < p.rows; j++)
        face(
          pt(p.cols, j + 0.18, -0.37),
          pt(p.cols, j + 0.83, -0.37),
          pt(p.cols, j + 0.83, -0.93),
          pt(p.cols, j + 0.18, -0.93),
          night && j % 3 ? '#ffdc81' : '#142e35',
        );
      prism(-0.07, -0.07, p.cols + 0.14, p.rows + 0.14, -0.23, 0.23, '#fffde5', '#f5dfb6', '#baae96');
    }
    path(surface, '#dcd6b2');
    for (let i = 0; i < values.length; i++) {
      let x = i % p.cols,
        y = Math.floor(i / p.cols);
      path(
        tile(x, y),
        values[i] < 0
          ? '#82948e'
          : layer === 'live'
            ? night
              ? '#678393'
              : warm
                ? '#ffc583'
                : '#ffe2a0'
            : heat(values[i]),
        '#fff9e17d',
        0.85,
      );
    }
    if (layer === 'live' && !night) {
      g.save();
      path(surface);
      g.clip();
      g.beginPath();
      for (const o of p.blocks) {
        const dx = ((-o.h / p.pitch) * ray.x) / ray.z,
          dy = ((-o.h / p.pitch) * ray.y) / ray.z;
        const shape = hull([...tile(o.x, o.y, o.w, o.d), ...tile(o.x + dx, o.y + dy, o.w, o.d)]);
        shape.forEach(([a, b], j) => (j ? g.lineTo(a, b) : g.moveTo(a, b)));
        g.closePath();
      }
      g.fillStyle = '#43467882';
      g.fill();
      g.restore();
    }
    const ink = night ? '#ffffff' : '#27544b';
    if (top) {
      for (let i = 0; i < p.cols; i++) {
        let [x, y] = pt(i + 0.5, p.rows);
        txt(String.fromCharCode(65 + i), x, y + 13, 10, ink);
      }
      for (let j = 0; j < p.rows; j++) {
        let [x, y] = pt(0, j + 0.5);
        txt(j + 1, x - 12, y, 10, ink);
      }
    }
    for (let i of [hover, selected])
      if (i >= 0 && values[i] >= 0) {
        let t = tile(i % p.cols, Math.floor(i / p.cols));
        path(t, i === selected ? '#ffffff23' : '#ffffff50', '#fffef3', 5);
        path(t, null, '#183d33', 2);
      }
    if (top && scale > 34 && layer !== 'live')
      for (let i = 0; i < values.length; i++)
        if (values[i] >= 0 && !p.plants.some((f) => f.pos === i)) {
          let a = pt((i % p.cols) + 0.5, Math.floor(i / p.cols) + 0.5);
          txt(values[i].toFixed(1), ...a, 11, values[i] < 2 ? 'white' : '#203b32');
        }
    const shapes = [];
    function pot(f) {
      const i = f.pos,
        x = (i % p.cols) + 0.5,
        y = Math.floor(i / p.cols) + 0.5,
        [a, b] = pt(x, y),
        s = scale * (top ? 0.72 : 1);
      const v = (u, w) => [a + u * s, b + w * s];
      oval(a + s * 0.06, b + s * 0.03, 0.39 * s, 0.16 * s, '#32263440');
      if (!top) {
        path(
          [v(-0.28, -0.34), v(0.28, -0.34), v(0.21, 0), v(0, 0.065), v(-0.22, 0)],
          gradient(a - 0.28 * s, b, a + 0.23 * s, b, '#ffb368', '#ad472e'),
          '#93422a',
          0.8,
        );
        oval(a, b - 0.32 * s, 0.3 * s, 0.146 * s, '#ffce93');
        oval(a, b - 0.32 * s, 0.25 * s, 0.11 * s, '#59432a');
      } else oval(a, b, 0.42 * s, 0.42 * s, '#9f5632');
      const green = [
        ['#1f734c', '#52a548', '#b7d856'],
        ['#135641', '#249664', '#92ce50'],
        ['#1f5650', '#4b9867', '#94c875'],
      ][f.kind];
      if (!top) line(v(0, -0.28), v(0, -0.9), green[0], 0.045 * s);
      for (let k = 0; k < 15; k++) {
        const u = Math.sin(k * 2.4),
          w = Math.cos(k * 2.4),
          yy = top ? w * 0.32 : -0.48 - 0.038 * k + 0.14 * w;
        oval(
          ...v(u * (top ? 0.36 : 0.29), yy),
          s * (f.kind === 2 ? 0.284 : 0.222),
          s * (f.kind === 2 ? 0.078 : 0.14),
          green[(k + Number(k > 7)) % 3],
          top ? Math.atan2(w, u) : -0.71 * u,
        );
      }
      if (f.kind === 0)
        for (let j = 0; j < 5; j++) {
          let v1 = v(0.27 * Math.sin(4 * j), top ? 0.3 * Math.cos(j * 4) : -0.48 - 0.076 * j);
          oval(...v1, 0.087 * s, 0.09 * s, j % 2 ? '#ff6035' : '#e2391e');
          oval(v1[0] - 0.03 * s, v1[1] - 0.03 * s, 0.022 * s, 0.022 * s, '#ffdf82');
        }
      if (focus === p.plants.indexOf(f)) {
        let t = top ? -0.39 : -1.18;
        oval(...v(0, t), 10, 10, '#173d32');
        txt(focus + 1, ...v(0, t), 11, '#fff');
      }
    }
    function structure(o) {
      const { x, y, w, d } = o,
        h = height(o);
      const topFace = prism(x, y, w, d, 0, h, '#f9f2da', '#e0c5a5', '#98a9a3', '#61797380');
      if (!top && h > 1.5 && w >= 2) {
        const lx = x + w * 0.25,
          ly = y + d;
        face(
          pt(lx, ly, 0.19),
          pt(lx + w * 0.38, ly, 0.19),
          pt(lx + w * 0.38, ly, h * 0.77),
          pt(lx, ly, h * 0.77),
          '#43655e',
        );
        line(pt(lx + w * 0.19, ly, 0.21), pt(lx + w * 0.19, ly, h * 0.76), '#f3ebc8', 2);
        for (let i = 0; i < 3; i++)
          line(
            pt(x + w, y + 0.21 * d, h * (0.45 + i * 0.1)),
            pt(x + w, y + 0.72 * d, h * (0.45 + i * 0.1)),
            '#456560',
            2,
          );
      }
      path(tile(x + 0.1, y + 0.1, w - 0.2, d - 0.2, h), '#d5ddce', '#fffbee', 1);
      if (w >= 2 && d >= 2) {
        prism(x + 0.22, y + 0.18, w * 0.44, d * 0.44, h, 0.11, '#95b5ac', '#798f87', '#49655e');
        for (let i = 0; i < 5; i++)
          line(
            pt(x + 0.29, y + 0.26 + i * d * 0.065, h + 0.115),
            pt(x + 0.1 + w * 0.44, y + 0.26 + i * d * 0.065, h + 0.115),
            '#3e675f',
            1.3,
          );
      }
      if (top) {
        let [a, b] = pt(x + w / 2, y + d / 2);
        txt(o.h + 'm', a, b, Math.min(12, scale / 3.4), '#2a5049');
      }
      shapes.push({ topFace, o });
    }
    const objects = [
      ...p.blocks.map((o) => ({ ...o, draw: () => structure(o) })),
      ...p.plants.map((f) => ({
        x: f.pos % p.cols,
        y: Math.floor(f.pos / p.cols),
        w: 1,
        d: 1,
        draw: () => pot(f),
      })),
    ];
    const behind = (a, b) =>
      (a.x + a.w <= b.x || a.y + a.d <= b.y) && !(b.x + b.w <= a.x || b.y + b.d <= a.y);
    while (objects.length) {
      const j = objects.findIndex((a) => !objects.some((b) => behind(b, a)));
      objects.splice(Math.max(0, j), 1)[0].draw();
    }
    if (night) {
      g.fillStyle = '#212d6233';
      g.fillRect(0, 0, W, H);
    }
    const c = W - 34,
      v = H - 36,
      r = (p.bearing * Math.PI) / 180;
    const dx = -Math.sin(r) * cx + Math.cos(r) * sx,
      dy = (-Math.sin(r) * sx - Math.cos(r) * cx) * incline,
      phi = Math.atan2(dy, dx);
    oval(c, v, 21, 21, '#fffff4d9');
    g.save();
    g.translate(c, v);
    g.rotate(phi);
    path(
      [
        [12, 0],
        [-9, -6],
        [-5, 0],
        [-9, 6],
      ],
      '#215047',
    );
    g.restore();
    txt('N', c + Math.cos(phi) * 17, v + Math.sin(phi) * 17, 9, '#244d43');
    g.restore();
    return {
      pt,
      hit(a, b) {
        if (!top)
          for (const { topFace: f, o } of shapes.slice().reverse()) {
            if (
              f.every(([x, y], i) => {
                const [u, v] = f[(i + 1) % 4];
                return (u - x) * (b - y) - (v - y) * (a - x) >= 0;
              })
            )
              return o.y * p.cols + o.x;
          }
        const u = (a - ox) / scale,
          v = (b - oy) / scale / incline,
          x = Math.floor(u * cx + v * sx),
          y = Math.floor(-u * sx + v * cx);
        return x >= 0 && y >= 0 && x < p.cols && y < p.rows ? y * p.cols + x : -1;
      },
    };
  }
  const api = { render, heat, hull };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Scene = api;
})(globalThis);

'use strict';
(() => {
  const $ = (id) => document.getElementById(id),
    S = Solar,
    key = 'sunparcel.plan.v1',
    esc = (s) =>
      String(s)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
  const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  const clock = (v) =>
    String(Math.floor(v / 60)).padStart(2, '0') + ':' + String(v % 60).padStart(2, '0');
  const dur = (m) =>
    (Math.floor(m / 60) ? Math.floor(m / 60) + 'h ' : '') + (m % 60 || m === 0 ? (m % 60) + 'm' : '');
  const button = (id, text, cl = '') =>
    `<button type="button" id="${id}" class="${cl}">${esc(text)}</button>`;
  const on = (id, fn) => ($(id).onclick = fn);
  let p = S.example(),
    baseline = null,
    from = 0,
    to = 11,
    scope = 'year',
    hist = [],
    future = [],
    dirty = false;
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved) {
      p = S.validate(saved.plan);
      if (saved.baseline) baseline = S.validate(saved.baseline);
      if (
        saved.from >= 0 &&
        saved.to >= 0 &&
        saved.from < 12 &&
        saved.to < 12 &&
        Number.isInteger(saved.from) &&
        Number.isInteger(saved.to)
      ) {
        from = saved.from;
        to = saved.to;
        scope = saved.scope === 'day' ? 'day' : 'year';
      }
    }
  } catch {
    dirty = true;
  }
  let layer = 'day',
    top = false,
    selected = p.plants[0].pos,
    focus = 0,
    moving = false,
    hover = -1,
    timer = 0,
    time = 540;
  let day,
    year,
    cacheKey = '',
    worker,
    projection,
    annualMap,
    raf = 0,
    toastId;
  const coord = (i) => String.fromCharCode(65 + (i % p.cols)) + (Math.floor(i / p.cols) + 1);
  const current = () => S.sun(p, S.toDay(p.date), time);
  const data = () => (scope === 'day' ? day : year);
  function toast(msg) {
    $('toast').textContent = msg;
    $('toast').hidden = false;
    clearTimeout(toastId);
    toastId = setTimeout(() => ($('toast').hidden = true), 4100);
  }
  function persist() {
    try {
      localStorage.setItem(key, JSON.stringify({ plan: p, baseline, scope, from, to }));
      $('storage').textContent = 'Saved in this browser · No account needed';
    } catch {
      $('storage').textContent = 'Storage unavailable · Export a plan to keep changes.';
    }
  }
  function apply(plan, save = true) {
    const next = S.validate(plan);
    if (save) {
      hist.push(p);
      if (hist.length > 60) hist.shift();
      future = [];
    }
    p = next;
    moving = false;
    hover = -1;
    focus = Math.min(focus, p.plants.length - 1);
    selected = p.plants[focus].pos;
    persist();
    refresh();
  }
  function refresh() {
    day = S.study(p);
    $('name').textContent = p.name;
    $('date').value = p.date;
    $('summary').textContent =
      `${+(p.cols * p.pitch).toFixed(2)} × ${+(p.rows * p.pitch).toFixed(2)} m   ·   ${p.cols * p.rows} tiles   ·   ${p.lat}°, ${p.lon}°   ·   UTC${p.utc >= 0 ? '+' : ''}${p.utc}`;
    $('undo').disabled = !hist.length;
    $('redo').disabled = !future.length;
    if (cacheKey !== S.key(p)) {
      cacheKey = S.key(p);
      year = null;
      annualMap = null;
      worker?.terminate();
      worker = null;
      const token = cacheKey;
      const receive = (result) => {
        if (token !== cacheKey) return;
        year = result;
        annualMap = Array.from(day.hours, (v, i) =>
          v < 0
            ? -1
            : result.totals.subarray(i * result.days, (i + 1) * result.days).reduce((a, b) => a + b, 0) /
              result.days /
              6,
        );
        worker?.terminate();
        worker = null;
        render();
      };
      const fallback = () =>
        setTimeout(() => {
          if (token === cacheKey) receive(S.annual(p));
        }, 10);
      try {
        if (location.protocol === 'file:' || window.portable) fallback();
        else {
          worker = new Worker('worker.js');
          worker.onmessage = ({ data: d }) => {
            if (d.year) receive(d.year);
            else if (token === cacheKey) $('score').textContent = 'Mapping ' + d.progress + '%';
          };
          worker.onerror = (e) => {
            e.preventDefault();
            worker?.terminate();
            fallback();
          };
          worker.postMessage(p);
        }
      } catch {
        fallback();
      }
    }
    render();
  }
  function render() {
    draw();
    inspect();
    pots();
    compare();
  }
  const canvas = $('map'),
    ctx = canvas.getContext('2d');
  function draw() {
    const W = canvas.clientWidth,
      H = canvas.clientHeight;
    if (!W || !H) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(W * ratio) || canvas.height !== Math.round(H * ratio)) {
      canvas.width = Math.round(W * ratio);
      canvas.height = Math.round(H * ratio);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const ray = current();
    const shown = layer === 'annual' && !year ? 'day' : layer;
    projection = Scene.render(ctx, W, H, p, {
      ray,
      values: shown === 'annual' ? annualMap : day.hours,
      selected,
      hover,
      top,
      layer: shown,
      focus,
    });
    $('time').textContent = clock(time);
    $('minute').value = time;
    $('minute').setAttribute('aria-valuetext', clock(time));
    $('angle').innerHTML =
      ray.z > 0 ? `${Math.round(ray.alt)}° high<br>${Math.round(ray.az) % 360}° azimuth` : 'Night';
    $('view').textContent = top ? '3D view' : 'Top view';
    $('badge').textContent = moving
      ? 'Place ' + p.plants[focus].name + ' · Pick a tile'
      : shown === 'annual'
        ? p.date.slice(0, 4) + ' · Daily average'
        : shown === 'live'
          ? (ray.z > 0 ? 'Shadows · ' : 'Night · ') + clock(time)
          : '☀  ' + dur(Math.round(day.daylight * 60)) + ' daylight';
    $('legend').innerHTML =
      shown === 'live'
        ? '<span>Local time · Exact shadow outlines on the floor</span>'
        : '<span>0 h</span><div class="spectrum"></div><span>12+ h</span><strong>Direct sunlight</strong>';
    document
      .querySelectorAll('[data-layer]')
      .forEach((el) => el.setAttribute('aria-pressed', el.dataset.layer === layer));
    updateNow();
  }
  function updateNow() {
    const track = day.tracks[selected];
    if (!track) return;
    const r = current(),
      mask = S.shade(p, (selected % p.cols) + 0.5, Math.floor(selected / p.cols) + 0.5, r, true);
    $('current').textContent =
      clock(time) +
      ' · ' +
      (mask < 0
        ? 'Night'
        : mask === 0
          ? 'In sun'
          : 'Shade from ' +
            p.blocks
              .filter((o, j) => mask & (1 << j))
              .map((o) => o.name)
              .join(', '));
    if ($('cursor')) $('cursor').style.left = (100 * time) / 1440 + '%';
  }
  function inspect() {
    const f = p.plants.find((v) => v.pos === selected),
      ob = S.blocker(p, selected);
    $('tile').textContent =
      coord(selected) + ' · ' + (ob >= 0 ? p.blocks[ob].name : f ? f.name : 'Open tile');
    const a = $('onTile');
    a.textContent = ob >= 0 ? 'Edit structure' : f ? 'Edit plant' : 'Place ' + p.plants[focus].name;
    a.disabled = !f && ob < 0 && p.plants[focus].lock;
    a.onclick = () => (ob >= 0 ? blockForm(ob) : f ? plantForm(p.plants.indexOf(f)) : move(selected));
    for (const id of ['track', 'impact', 'months']) $(id).hidden = ob >= 0;
    $('track').nextElementSibling.hidden = $('months').previousElementSibling.hidden = ob >= 0;
    if (ob >= 0) {
      $('hours').textContent = p.blocks[ob].h + ' m high';
      $('current').textContent = '';
      $('windows').textContent = 'Select an open tile to see how much light reaches it.';
      return;
    }
    const track = day.tracks[selected],
      audit = S.audit(p, track);
    $('hours').textContent = dur(audit.direct) + ' of sun';
    $('track').innerHTML =
      Array.from(
        track,
        (m) => `<i style="background:${m < 0 ? '#354e57' : m === 0 ? '#ffbd56' : '#9292b3'}"></i>`,
      ).join('') + '<b id="cursor"></b>';
    $('windows').textContent = audit.windows.length
      ? 'Direct sun from ' + audit.windows.map((t) => t.map(clock).join(' to ')).join(' · ')
      : 'No direct sun on this date.';
    $('shades').innerHTML =
      '<p class="small">Potential gain today if only this structure disappeared, with everything else held fixed.</p>' +
      p.blocks
        .map(
          (o, j) =>
            `<div class="row spread"><span>${esc(o.name)}</span><b>+${dur(audit.recover[j])}</b></div>`,
        )
        .join('') +
      `<p class="small">${dur(audit.shared)} blocked by multiple structures. Night is excluded.</p>`;
    $('months').innerHTML = year
      ? months
          .map((m, j) => {
            const h = year.means[selected * 12 + j];
            return `<button aria-label="${m}, ${h.toFixed(1)} hours, visit the 15th" aria-pressed="${j + 1 === Number(p.date.slice(5, 7))}" data-month="${j}">${m}<i style="height:${Math.min(h * 5, 64) + 2}px;background:${Scene.heat(h)}"></i>${h.toFixed(1)}</button>`;
          })
          .join('')
      : 'Calculating…';
    updateNow();
  }
  function art(kind) {
    return `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="24" fill="${['#ffead6', '#dfeede', '#d9eee8'][kind]}"/><path d="M15 28h18l-3 13H18" fill="#bf633d"/><path d="M21 28h12l-3 13h-5" fill="#df8a54"/><path d="M14 27h20v4H14z" fill="#ed9e60"/><path d="M24 27V10" stroke="#165844" stroke-width="2"/>${Array.from({ length: 8 }, (_, i) => `<ellipse cx="${i % 2 ? 30 : 18}" cy="${10 + 2.1 * i}" rx="7" ry="${kind === 2 ? 2 : 4}" fill="${['#165941', '#5dae52', '#337a55'][i % 3]}" transform="rotate(${i % 2 ? -28 : 28} ${i % 2 ? 30 : 18} ${10 + 2.1 * i})"/>`).join('')}${kind === 0 ? '<g fill="#ed4b2b"><circle cx="17" cy="17" r="5"/><circle cx="26" cy="13" r="4"/><circle cx="30" cy="22" r="5"/></g>' : ''}</svg>`;
  }
  const stat = (f, pos = f.pos) => S.metrics(data(), f, pos, from, to);
  const periodName = () =>
    scope === 'day'
      ? 'This day'
      : from === 0 && to === 11
        ? 'Full year'
        : months[from] + ' – ' + months[to];
  function pots() {
    $('pots').innerHTML = p.plants
      .map(
        (f, j) =>
          `<button class="pot" data-pot="${j}" aria-pressed="${focus === j}">${art(f.kind)}<span class="name">${esc(f.name)}${f.lock ? ' · fixed' : ''}<small>Target ${f.min}–${f.max} h · ${day.hours[f.pos].toFixed(1)} h today</small></span><span class="position">${coord(f.pos)}</span></button>`,
      )
      .join('');
    const f = p.plants[focus];
    $('selection').innerHTML =
      button('replant', moving ? 'Cancel move' : 'Move', 'active') +
      button('lock', f.lock ? 'Unlock' : 'Lock') +
      button('change', 'Edit');
    $('replant').disabled = f.lock;
    $('replant').setAttribute('aria-pressed', moving);
    on('replant', () => {
      moving = !moving;
      draw();
      pots();
      if (moving) canvas.focus();
    });
    on('lock', () => {
      const q = structuredClone(p);
      q.plants[focus].lock = !f.lock;
      apply(q);
    });
    on('change', () => plantForm(focus));
    $('period').textContent = periodName() + ' ▾';
    $('add').disabled = p.plants.length >= Math.min(8, day.open.length);
    $('solve').disabled = !data() || p.plants.every((v) => v.lock);
    if (!data()) {
      $('score').textContent = 'Mapping year…';
      $('gauge').firstElementChild.style.width = '0';
      $('explain').textContent = 'Computing every day in this year.';
      return;
    }
    const stats = p.plants.map((f) => stat(f)),
      total = stats.reduce((n, m) => n + m.days, 0),
      met = stats.reduce((n, m) => n + m.met, 0);
    $('score').textContent = met.toLocaleString() + ' / ' + total.toLocaleString();
    $('gauge').firstElementChild.style.width = (100 * met) / total + '%';
    $('explain').textContent =
      `${f.name} meets its target on ${stats[focus].met} of ${stats[focus].days} days. Each plant counts separately in the total.`;
  }
  function compare() {
    const item = $('delta');
    $('saveBase').textContent = baseline ? 'Replace pin' : 'Pin current';
    if (!baseline) {
      item.innerHTML =
        '<p class="small">Pin a layout, move plants or change a wall, then check the difference on the selected date.</p>';
      return;
    }
    const old = S.study({ ...baseline, date: p.date });
    const rows = p.plants
      .map((v, j) => {
        const before = baseline.plants[j];
        let match = before && before.name === v.name,
          delta = match ? Math.round(60 * (day.hours[v.pos] - old.hours[before.pos])) : null;
        return `<tr><td>${esc(v.name)}</td><td>${match ? old.hours[before.pos].toFixed(1) : '—'}</td><td>${day.hours[v.pos].toFixed(1)}</td><td>${match ? (delta > 0 ? '+' : '') + delta + 'm' : '—'}</td></tr>`;
      })
      .join('');
    item.innerHTML =
      `<p class="small">Direct hours on ${p.date}, matching by name and list position.</p><table><thead><tr><th>Plant</th><th>Pinned</th><th>Now</th><th>Change</th></tr></thead><tbody>${rows}</tbody></table>` +
      button('restore', 'Restore pin') +
      ' ' +
      button('forget', 'Unpin', 'plain');
    on('restore', () => apply(structuredClone(baseline)));
    on('forget', () => {
      baseline = null;
      persist();
      compare();
    });
  }
  function move(i) {
    if (p.plants[focus].lock) return toast('Unlock this pot first.');
    if (i < 0 || S.blocker(p, i) >= 0 || p.plants.some((f) => f.pos === i))
      return toast('Choose an empty tile.');
    const q = structuredClone(p);
    q.plants[focus].pos = i;
    apply(q);
    toast(q.plants[focus].name + ' moved to ' + coord(i));
  }
  function pick(i, commit = true) {
    if (i < 0) return;
    if (moving && commit) return move(i);
    selected = i;
    const j = p.plants.findIndex((f) => f.pos === i);
    if (j >= 0 && !moving) focus = j;
    render();
    if (commit)
      toast(
        coord(i) +
          (day.hours[i] >= 0
            ? ' · ' + dur(Math.round(60 * day.hours[i])) + ' of sun'
            : ' · ' + p.blocks[S.blocker(p, i)].name),
      );
  }
  function hit(e) {
    const r = canvas.getBoundingClientRect();
    return projection.hit(e.clientX - r.left, e.clientY - r.top);
  }
  canvas.onclick = (e) => pick(hit(e));
  canvas.onpointermove = (e) => {
    if (e.pointerType === 'touch') return;
    const i = hit(e);
    if (i === hover) return;
    hover = i;
    $('hover').hidden = i < 0;
    if (i >= 0)
      $('hover').textContent =
        coord(i) +
        ' · ' +
        (day.hours[i] < 0
          ? p.blocks[S.blocker(p, i)].name
          : layer === 'annual' && year
            ? annualMap[i].toFixed(1) + ' h average'
            : dur(Math.round(day.hours[i] * 60)) + ' sun');
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(draw);
  };
  canvas.onpointerleave = () => {
    hover = -1;
    $('hover').hidden = true;
    draw();
  };
  canvas.onkeydown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      pick(selected);
      return;
    }
    if (e.key === 'Escape') {
      moving = false;
      render();
      return;
    }
    const [x, y] =
      { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] || [];
    if (x === undefined) return;
    e.preventDefault();
    pick(
      S.clamp((selected % p.cols) + x, 0, p.cols - 1) +
        p.cols * S.clamp(Math.floor(selected / p.cols) + y, 0, p.rows - 1),
      false,
    );
  };
  function stop() {
    clearInterval(timer);
    timer = 0;
    $('play').textContent = '▶';
    $('play').setAttribute('aria-label', 'Play shadows');
    $('play').title = 'Play shadows';
  }
  on('play', () => {
    if (timer) return stop();
    layer = 'live';
    $('play').textContent = 'Ⅱ';
    $('play').title = 'Pause shadows';
    $('play').setAttribute('aria-label', 'Pause shadows');
    draw();
    timer = setInterval(() => {
      time = (time + 5) % 1440;
      draw();
    }, 100);
  });
  $('minute').oninput = (e) => {
    stop();
    time = +e.target.value;
    layer = 'live';
    draw();
  };
  on('layers', (e) => {
    const d = e.target.dataset.layer;
    if (d) {
      stop();
      layer = d;
      draw();
    }
  });
  on('view', () => {
    top = !top;
    draw();
  });
  on('undo', () => {
    if (hist.length) {
      future.push(p);
      apply(hist.pop(), false);
    }
  });
  on('redo', () => {
    if (future.length) {
      hist.push(p);
      apply(future.pop(), false);
    }
  });
  on('saveBase', () => {
    baseline = structuredClone(p);
    persist();
    compare();
    toast('Pinned the current layout');
  });
  on('pots', (e) => {
    const b = e.target.closest('[data-pot]');
    if (!b) return;
    moving = false;
    focus = +b.dataset.pot;
    selected = p.plants[focus].pos;
    render();
    $('pots').children[focus].focus({ preventScroll: true });
  });
  $('date').onchange = (e) => {
    try {
      apply({ ...p, date: e.target.value });
    } catch (err) {
      toast(err.message);
      $('date').value = p.date;
    }
  };
  on('months', (e) => {
    const b = e.target.closest('[data-month]');
    if (b)
      apply({
        ...p,
        date: p.date.slice(0, 4) + '-' + String(+b.dataset.month + 1).padStart(2, '0') + '-15',
      });
  });
  function modal(title, html, label, fn) {
    stop();
    $('modalTitle').textContent = title;
    $('content').innerHTML = html;
    $('submitRow').hidden = !label;
    $('submit').textContent = label || '';
    $('error').textContent = '';
    $('form').onsubmit = (e) => {
      e.preventDefault();
      if (!fn) return;
      try {
        fn();
        $('dialog').close();
      } catch (err) {
        $('error').textContent = err.message;
      }
    };
    if (!$('dialog').open) $('dialog').showModal();
  }
  on('close', () => $('dialog').close());
  const input = (id, label, v, min, max, step = 'any') =>
    `<label>${label}<input required id="f${id}" type="${min === undefined ? 'text' : 'number'}" ${min === undefined ? 'maxlength="36"' : `min="${min}" max="${max}" step="${step}"`} value="${esc(v)}"></label>`;
  const select = (id, label, items, index) =>
    `<label>${label}<select id="f${id}">${items.map((n, j) => `<option value="${j}" ${index === j ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
  const val = (id) => $('f' + id).value,
    num = (id) => Number(val(id));
  function plantForm(j) {
    const adding = j == null,
      f = adding ? { name: 'New plant', kind: 1, min: 4, max: 8 } : p.plants[j];
    modal(
      adding ? 'Add plant' : 'Edit plant',
      input('name', 'Plant name', f.name) +
        select('kind', 'Illustration', ['Fruit', 'Herb', 'Fern'], f.kind) +
        '<div class="fields">' +
        input('min', 'Min sun (h/day)', f.min, 0, 24) +
        input('max', 'Max sun (h/day)', f.max, 0, 24) +
        '</div><p class="small">Set a target range to compare against the simulated direct light.</p>' +
        (!adding && p.plants.length > 1 ? button('remove', 'Remove plant', 'danger') : ''),
      adding ? 'Add plant' : 'Save plant',
      () => {
        const q = structuredClone(p),
          pos = adding ? day.open.find((i) => !p.plants.some((f) => f.pos === i)) : f.pos;
        const idx = adding ? p.plants.length : j;
        q.plants[idx] = {
          name: val('name'),
          kind: num('kind'),
          min: num('min'),
          max: num('max'),
          pos,
          lock: f.lock ?? false,
        };
        S.validate(q);
        focus = idx;
        apply(q);
      },
    );
    if ($('remove'))
      on('remove', () => {
        let q = structuredClone(p);
        q.plants.splice(j, 1);
        apply(q);
        $('dialog').close();
      });
  }
  on('add', () => plantForm());
  function structures() {
    modal(
      'Structures',
      `<p>Place opaque rectangular structures on the grid. Use top view to read tile labels.</p><div class="list">${p.blocks.map((o, j) => button('obj' + j, `${o.name} · ${coord(o.y * p.cols + o.x)} · ${o.w}×${o.d} tiles · ${o.h} m`)).join('')}</div>` +
        (p.blocks.length < 12 ? button('addBlock', '＋ Add structure') : ''),
    );
    p.blocks.forEach((o, j) => on('obj' + j, () => blockForm(j)));
    if ($('addBlock')) on('addBlock', () => blockForm());
  }
  on('editBlocks', structures);
  function blockForm(j) {
    const free = (i) => day.open.includes(i) && !p.plants.some((f) => f.pos === i);
    const i = free(selected) ? selected : day.open.find(free);
    if (j == null && i === undefined) {
      $('error').textContent = 'Free a tile first.';
      return;
    }
    let o = p.blocks[j] || {
      name: 'Screen',
      x: i % p.cols,
      y: Math.floor(i / p.cols),
      w: 1,
      d: 1,
      h: 1.6,
    };
    modal(
      j == null ? 'Add structure' : 'Edit structure',
      input('name', 'Name', o.name) +
        '<div class="fields">' +
        select(
          'x',
          'Start column',
          Array.from({ length: p.cols }, (_, i) => coord(i).slice(0, 1)),
          o.x,
        ) +
        input('y', 'Start row', o.y + 1, 1, p.rows, 1) +
        input('w', 'Width (tiles)', o.w, 1, p.cols, 1) +
        input('d', 'Depth (tiles)', o.d, 1, p.rows, 1) +
        '</div>' +
        input('h', 'Height (metres)', o.h, 0.1, 15) +
        '<p class="small">The footprint grows right and down from this tile in top view. Tall structures are drawn up to five tile widths high in 3D. Calculations use the full height.</p>' +
        (j != null ? button('remove', 'Remove structure', 'danger') : ''),
      'Save structure',
      () => {
        const q = structuredClone(p);
        q.blocks[j ?? q.blocks.length] = {
          name: val('name'),
          x: num('x'),
          y: num('y') - 1,
          w: num('w'),
          d: num('d'),
          h: num('h'),
        };
        apply(q);
      },
    );
    if ($('remove'))
      on('remove', () => {
        const q = structuredClone(p);
        q.blocks.splice(j, 1);
        apply(q);
        $('dialog').close();
      });
  }
  on('setup', () => {
    const cities = [
      ['Custom'],
      ['Kolkata', 22.57, 88.36, 5.5],
      ['Shillong', 25.57, 91.88, 5.5],
      ['Delhi', 28.61, 77.21, 5.5],
      ['London', 51.51, -0.13, 0],
      ['Sydney', -33.87, 151.21, 10],
      ['New York', 40.71, -74.01, -5],
      ['Singapore', 1.35, 103.82, 8],
    ];
    modal(
      'Site settings',
      input('name', 'Project name', p.name) +
        select(
          'city',
          'Location presets',
          cities.map((c) => c[0]),
          0,
        ) +
        '<div class="fields">' +
        input('lat', 'Latitude (° N)', p.lat, -90, 90) +
        input('lon', 'Longitude (° E)', p.lon, -180, 180) +
        input('utc', 'UTC offset (hours)', p.utc, -12, 14) +
        input('bearing', 'Grid up bearing (°)', p.bearing, 0, 359.99) +
        input('cols', 'Columns', p.cols, 4, 18, 1) +
        input('rows', 'Rows', p.rows, 4, 14, 1) +
        '</div>' +
        input('pitch', 'Tile side (m)', p.pitch, 0.25, 5) +
        '<p class="small">Bearing is clockwise from true north. Use negative coordinates for south or west. One fixed clock offset applies all year. Presets use standard time.</p><label><select id="layout"><option>Keep objects at their tile coordinates</option><option>Start empty with one sample pot</option></select></label>',
      'Apply site',
      () => {
        const q = structuredClone(p);
        q.name = val('name');
        for (const id of ['lat', 'lon', 'utc', 'bearing', 'pitch', 'cols', 'rows']) q[id] = num(id);
        if ($('layout').selectedIndex) {
          q.blocks = [];
          q.plants = [{ ...S.example().plants[0], pos: 0 }];
        } else {
          for (let j = 0; j < q.plants.length; j++) {
            let x = p.plants[j].pos % p.cols;
            if (x >= q.cols) throw Error('Move plants inside the new footprint first.');
            q.plants[j].pos = Math.floor(p.plants[j].pos / p.cols) * q.cols + x;
          }
        }
        apply(q);
      },
    );
    $('fcity').onchange = () => {
      const c = cities[num('city')];
      if (c.length > 1) {
        ['lat', 'lon', 'utc'].forEach((id, k) => ($('f' + id).value = c[k + 1]));
        $('fname').value = c[0] + ' terrace';
      }
    };
  });
  on('period', () =>
    modal(
      'Planning period',
      select(
        'scope',
        'Find positions for',
        ['Selected day', 'Range of months'],
        scope === 'day' ? 0 : 1,
      ) +
        '<div class="fields">' +
        select('from', 'First month', months, from) +
        select('to', 'Last month', months, to) +
        '</div><p>Choose January through December for a full year. November through February includes both ends of the selected calendar year.</p>',
      'Apply period',
      () => {
        scope = num('scope') ? 'year' : 'day';
        from = num('from');
        to = num('to');
        persist();
        pots();
      },
    ),
  );
  on('solve', () => {
    const positions = S.optimize(p, data(), from, to);
    let before = 0,
      after = 0;
    const rows = p.plants
      .map((f, j) => {
        const a = stat(f),
          b = stat(f, positions[j]);
        before += a.met;
        after += b.met;
        return `<tr><td>${esc(f.name)}${f.lock ? ' (fixed)' : ''}</td><td>${coord(f.pos)} → ${coord(positions[j])}</td><td>${a.met} → ${b.met}</td></tr>`;
      })
      .join('');
    const change = positions.some((i, j) => i !== p.plants[j].pos);
    modal(
      'Suggested layout',
      `<p>${periodName()} · ${stat(p.plants[0]).days} days per pot</p><h3>${after - before} more plant-days within target</h3><table><thead><tr><th>Plant</th><th>Tile</th><th>Days met</th></tr></thead><tbody>${rows}</tbody></table><p>${change ? 'Each pot gets a distinct tile. Ties favour smaller light misses, then hours nearer the middle of each target range.' : 'The current placement already scores best for this period.'}</p><p class="small">One plant in range for one day counts as one plant-day. Locked plants stay put.</p>`,
      change ? 'Apply layout' : null,
      () => {
        const q = structuredClone(p);
        q.plants.forEach((f, j) => (f.pos = positions[j]));
        if (!baseline) baseline = structuredClone(p);
        apply(q);
        toast('New placement applied. Undo is available.');
      },
    );
  });
  on('example', () =>
    modal(
      'Restore example',
      '<p>Replace the current roof with the Kolkata example. Your pinned comparison stays available.</p>',
      'Restore example',
      () => {
        scope = 'year';
        from = 0;
        to = 11;
        focus = 0;
        apply(S.example());
      },
    ),
  );
  function download(blob, filename) {
    const url = URL.createObjectURL(blob),
      a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
  }
  function csv() {
    const rows = ['tile,column,row,date,direct_minutes,start_hour_local,end_hour_local,utc_offset'];
    const first = Date.UTC(S.toDay(p.date).year, 0, 1);
    for (let d = 0; d < year.days; d++) {
      const date = new Date(first + d * 86400000).toISOString().slice(0, 10);
      for (const i of day.open)
        rows.push(
          [
            coord(i),
            (i % p.cols) + 1,
            1 + Math.floor(i / p.cols),
            date,
            year.totals[i * year.days + d] * S.step,
            0,
            24,
            p.utc,
          ].join(','),
        );
    }
    return rows.join('\r\n');
  }
  on('files', () => {
    modal(
      'Plan files',
      '<p>Files stay on this device. Export a backup before clearing browser data.</p><div class="list">' +
        button('json', 'Save editable plan · JSON') +
        button('read', 'Open plan from file') +
        button('image', 'Save current map · PNG') +
        button('csv', 'All open tiles, every day · CSV') +
        button('print', 'Print study / Save as PDF') +
        '</div>',
    );
    $('csv').disabled = !year;
    on('json', () =>
      download(new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' }), 'sunparcel.json'),
    );
    on('image', () => canvas.toBlob((blob) => download(blob, 'sunparcel-' + p.date + '.png')));
    on('csv', () =>
      download(
        new Blob([csv()], { type: 'text/csv;charset=utf-8' }),
        'sunparcel-' + p.date.slice(0, 4) + '.csv',
      ),
    );
    on('read', () => $('upload').click());
    on('print', () => {
      $('dialog').close();
      window.print();
    });
  });
  $('upload').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      if (f.size > 65536) throw Error('Files must be smaller than 64 KB.');
      const q = S.validate(JSON.parse(await f.text()));
      focus = 0;
      apply(q);
      $('dialog').close();
      toast('Opened ' + p.name);
    } catch (err) {
      $('error').textContent = 'Unable to open this plan. ' + err.message;
    } finally {
      e.target.value = '';
    }
  };
  on('guide', () =>
    modal(
      'How to use SunParcel',
      `<h3>1 · Map your roof</h3><p>Use Edit site to choose coordinates, orientation and scale. In Top view, choose a tile and add a wall or rectangular obstacle under Structures. Only listed structures block the sun.</p>
<h3>2 · Inspect a spot</h3><p>Click a tile or use arrow keys. The inspector shows direct sun windows, lost minutes per structure, and the monthly profile. Tap a month to visit its 15th. Slide the clock to see projected shadows. The sky and skyline are decorative.</p>
<h3>3 · Place the pots</h3><p>Select a plant, choose Move and click an open tile, or use arrows and Enter. Escape cancels. Lock pots that must stay put. Use the period button to plan for a day or growing season. The planner checks every available tile and finds a joint placement.</p>
<h3>4 · Compare</h3><p>Pin a layout and edit the roof. Both are evaluated on the current date. Export the plan to share positions and settings. The pin and local history stay in this browser.</p>
<p class="small">Clear-sky geometry only. Samples are taken at the middle of each ten-minute interval. Heatmaps saturate at 12 h. Time uses a fixed UTC offset. <a href="https://gml.noaa.gov/grad/solcalc/solareqns.PDF">Solar equations from NOAA</a></p>`,
    ),
  );
  new ResizeObserver(draw).observe(canvas);
  refresh();
  if (dirty) $('storage').textContent = 'Saved data unavailable · Using the example.';
  else persist();
})();

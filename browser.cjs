'use strict';
const { chromium } = require('playwright'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
const { createServer } = require('node:http'),
  { pathToFileURL } = require('node:url');
const types = { js: 'text/javascript', css: 'text/css', html: 'text/html', svg: 'image/svg+xml' };
const server = createServer((req, res) => {
  const name = req.url === '/' ? 'index.html' : req.url.slice(1);
  if (!/^[a-z]+\.(js|css|html|svg)$/.test(name) || !fs.existsSync(name)) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': types[name.split('.')[1]] + '; charset=utf-8' });
  res.end(fs.readFileSync(name));
});
async function suite() {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport: { width: 1400, height: 950 },
      acceptDownloads: true,
    });
    const p = await context.newPage(),
      errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.setDefaultTimeout(7000);
    const el = (id) => p.locator('#' + id),
      click = (id) => el(id).click(),
      fill = (id, n) => el(id).fill(String(n)),
      txt = (id) => el(id).innerText();
    const ready = () =>
      p.waitForFunction(() => document.querySelectorAll('#months button').length === 12);
    const save = async (id, name) => {
      const [d] = await Promise.all([p.waitForEvent('download'), click(id)]);
      await d.saveAs('build/' + name);
    };
    await p.goto(url);
    await ready();
    assert.match(await txt('score'), /176.*1,?095/);
    await p.screenshot({ path: 'build/studio.png', fullPage: true });
    for (const width of [320, 360, 390, 768, 900, 1024, 1400]) {
      await p.setViewportSize({ width, height: 900 });
      assert.ok(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        'horizontal overflow ' + width,
      );
      if (width === 360) await p.screenshot({ path: 'build/phone.png', fullPage: true });
    }
    await click('solve');
    assert.match(await txt('content'), /703 more/);
    await click('submit');
    assert.match(await txt('score'), /879/);
    assert.match(await txt('delta'), /Tomato/);
    await click('undo');
    assert.match(await txt('score'), /176/);
    await click('redo');
    assert.match(await txt('score'), /879/);
    await click('undo');
    console.log('PASS responsive layout, annual placement, pin, undo, redo');
    await click('lock');
    await click('solve');
    assert.match(await txt('content'), /fixed/);
    await click('close');
    await click('lock');
    await click('view');
    await click('replant');
    await p.keyboard.press('ArrowRight');
    await p.keyboard.press('Enter');
    assert.match(await txt('tile'), /H4/);
    await p.reload();
    await ready();
    assert.match(await txt('tile'), /H4/);
    await click('play');
    await p.waitForFunction(() => document.getElementById('time').textContent !== '09:00');
    await click('play');
    await p.getByRole('button', { name: 'Year mean' }).click();
    assert.match(await txt('badge'), /average/);
    await click('period');
    await el('ffrom').selectOption('10');
    await el('fto').selectOption('1');
    await click('submit');
    assert.match(await txt('explain'), /120 days/);
    await click('period');
    await el('fscope').selectOption('0');
    await click('submit');
    assert.match(await txt('score'), /\/ 3/);
    await click('editBlocks');
    await click('obj0');
    await fill('fh', 4);
    await click('submit');
    await ready();
    await click('editBlocks');
    await click('addBlock');
    await click('submit');
    await ready();
    await click('editBlocks');
    await click('obj4');
    await click('remove');
    await ready();
    console.log('PASS locked and keyboard placements, persistence, animation, seasons, structure edits');
    await click('add');
    await fill('fname', 'Mint <sample>');
    await click('submit');
    assert.match(await txt('pots'), /Mint <sample>/);
    await click('change');
    await fill('fmin', 15);
    await click('submit');
    assert.match(await txt('error'), /Maximum/);
    await click('remove');
    await click('files');
    await save('json', 'study.json');
    await save('image', 'roof.png');
    await save('csv', 'light.csv');
    assert.equal(fs.readFileSync('build/light.csv', 'utf8').split(/\r?\n/).length, 52 * 365 + 1);
    assert.equal(fs.readFileSync('build/roof.png').readUInt32BE(0), 0x89504e47);
    await el('upload').setInputFiles({
      name: 'bad.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{}'),
    });
    await el('error')
      .getByText(/Unable to open/)
      .waitFor();
    await click('close');
    await click('setup');
    await el('fcity').selectOption('4');
    await el('layout').selectOption({ index: 1 });
    await click('submit');
    await ready();
    assert.match(await txt('name'), /London/);
    await click('files');
    await el('upload').setInputFiles('build/study.json');
    await p.getByText('Kolkata terrace', { exact: true }).waitFor();
    await ready();
    await p.pdf({ path: 'build/study.pdf', format: 'A4', printBackground: true });
    console.log('PASS form validation, plan round trip, PNG, CSV, print, presets');
    await context.setOffline(true);
    await p.goto(pathToFileURL('build/SunParcel.html').href);
    await ready();
    await click('solve');
    assert.match(await txt('content'), /703 more/);
    assert.deepEqual(errors, []);
    console.log('PASS offline portable app and no uncaught errors');
  } finally {
    await browser.close();
  }
}
suite()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => server.close());

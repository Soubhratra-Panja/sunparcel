'use strict';
const fs = require('node:fs'),
  read = (n) => fs.readFileSync(n, 'utf8');
fs.mkdirSync('build', { recursive: true });
const icon = 'data:image/svg+xml;base64,' + fs.readFileSync('sun.svg').toString('base64');
let html = read('index.html')
  .replaceAll('sun.svg', icon)
  .replace(
    /<link rel="stylesheet" href="site.css"\s*\/?>/,
    () => '<style>' + read('site.css') + '</style>',
  );
html = html.replace(
  /<script src="([a-z]+.js)"><\/script>/g,
  (t, name) => '<script>window.portable=true;\n' + read(name) + '\n</script>',
);
if (html.includes('<script src=') || html.includes('href="site.css"')) throw Error('Incomplete build');
fs.writeFileSync('build/SunParcel.html', html);

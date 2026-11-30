/**
 * Loads the page over http, switches to every tab, and fails if the browser
 * reports any error or if a tab renders nothing.
 */
import { createServer } from 'http';
import { readFile } from 'fs/promises';
import { extname, join, normalize } from 'path';
import puppeteer from 'puppeteer';

const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css',
                '.json':'application/json', '.png':'image/png', '.svg':'image/svg+xml' };
const root = process.cwd();
const server = createServer(async (req, res) => {
  try {
    const rel = normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^(\.\.[/\\])+/, '');
    const file = join(root, rel === '/' ? 'index.html' : rel);
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404); res.end('not found'); }
});
await new Promise(r => server.listen(8123, r));

const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
const page = await browser.newPage();
const problems = [];
page.on('pageerror', e => problems.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
// Only our own assets matter. A third-party font CDN being unreachable is not
// an application fault, and should not turn the build red.
page.on('requestfailed', r => {
  try {
    if (new URL(r.url()).origin === 'http://localhost:8123')
      problems.push('request failed: ' + r.url());
  } catch { /* ignore unparseable urls */ }
});

await page.goto('http://localhost:8123/', { waitUntil: 'networkidle0' });
const booted = await page.evaluate(() => document.documentElement.hasAttribute('data-booted'));
if (!booted) problems.push('app did not boot');

for (const mode of ['bridge', 'beam', 'build', 'about']) {
  await page.click(`.tab[data-mode="${mode}"]`);
  await new Promise(r => setTimeout(r, 350));
  const drawn = await page.evaluate(() =>
    [...document.querySelectorAll('section:not(.hidden) svg')]
      .reduce((a, s) => a + s.childElementCount, 0)
    + document.getElementById('side').childElementCount);
  if (!drawn) problems.push(`tab "${mode}" rendered nothing`);
  console.log(`  ${mode}: ${drawn} elements`);
}

await browser.close();
server.close();

if (problems.length) { console.error('\nFAILED:\n' + problems.map(p => '  - ' + p).join('\n')); process.exit(1); }
console.log('\nAll tabs booted and rendered with no errors.');

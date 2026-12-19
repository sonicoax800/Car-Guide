// Checks every source link in data.csv and warranty.csv and writes LINK-REPORT.md.
// Run by GitHub Actions every week (see .github/workflows/check-links.yml), or by hand:
//   node tools/check-links.js
// A link is reported as broken if it cannot be reached or answers with an error
// (HTTP 400 or above). Some sites block automated checks (403 or 429); those are
// listed separately so a person can check them in a browser.
const fs = require('fs'), path = require('path');
const R = require('../warranty-rules.js');
const dir = path.join(__dirname, '..');
const read = f => R.toObjects(R.parseCSV(fs.readFileSync(path.join(dir, f), 'utf8')));
const rows = [...read('data.csv').map(r => ({ f: 'data.csv', b: r.Brand, c: r.Country, s: r.Section, u: r['Source link'] })),
  ...read('warranty.csv').map(r => ({ f: 'warranty.csv', b: r.Brand, c: r.Country, s: r.Programme, u: r['Source link'] }))]
  .filter(r => /^https:\/\//.test(r.u || ''));
const urls = [...new Set(rows.map(r => r.u))];
async function check(u) {
  for (const method of ['HEAD', 'GET']) {
    try {
      const res = await fetch(u, { method, redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36 (Car Brand Guide link check)', 'Accept': 'text/html,application/xhtml+xml,application/pdf,*/*' }, signal: AbortSignal.timeout(20000) });
      if (method === 'HEAD' && res.status >= 400) continue; // some sites answer HEAD wrongly, so try GET
      return res.status;
    } catch (e) { if (method === 'GET') return 'unreachable' }
  }
}
(async () => {
  const st = {};
  for (let i = 0; i < urls.length; i += 8) await Promise.all(urls.slice(i, i + 8).map(async u => { st[u] = await check(u) }));
  const bad = urls.filter(u => st[u] === 'unreachable' || (st[u] >= 400 && st[u] !== 403 && st[u] !== 429));
  const blocked = urls.filter(u => st[u] === 403 || st[u] === 429);
  const L = ['# Source link check', '', 'Checked ' + new Date().toISOString().slice(0, 10) + ': ' + urls.length + ' links. Broken: ' + bad.length + '. Blocked automated checks (check by hand): ' + blocked.length + '.', ''];
  const list = (h, us) => { L.push('## ' + h, ''); if (!us.length) L.push('None.', ''); us.forEach(u => { const w = rows.filter(r => r.u === u).map(r => r.b + ' ' + r.c + ' (' + r.s + ', ' + r.f + ')'); L.push('- ' + u + ' (' + st[u] + '): ' + [...new Set(w)].join('; ')) }); L.push('') };
  list('Broken links', bad); list('Blocked automated checks', blocked);
  fs.writeFileSync(path.join(dir, 'LINK-REPORT.md'), L.join('\n'));
  console.log(L.slice(0, 3).join('\n'));
  process.exitCode = bad.length ? 1 : 0;
})();

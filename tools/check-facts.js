// Weekly fact check, run by GitHub Actions after the link check (see .github/workflows/check-links.yml).
// For every fact in data.csv with an official source link it:
//   1. fetches the source page (PDFs are read with pdftotext when available),
//   2. checks the fact's key figures (for example 150,000 or 12) still appear on that page,
//   3. notes whether the page text has changed since the last run (tools/source-state.json).
// Results go to FACT-CHECK.md. Facts listed there are the ones a person (or Claude) should re-check.
// Run by hand with:  node tools/check-facts.js
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFileSync } = require('child_process');
const R = require('../warranty-rules.js');
const dir = path.join(__dirname, '..'), statePath = path.join(__dirname, 'source-state.json');
const data = R.toObjects(R.parseCSV(fs.readFileSync(path.join(dir, 'data.csv'), 'utf8')));
const SKIP = new Set(['Website', 'Approved used', 'Offers']); // these are links, checked by check-links.js
const facts = data.filter(r => /^https:\/\//.test(r['Source link'] || '') && /^official/i.test(r['Source type'] || '') && !SKIP.has(r.Section));
const urls = [...new Set(facts.map(r => r['Source link']))];
const state = fs.existsSync(statePath) ? JSON.parse(fs.readFileSync(statePath, 'utf8')) : {};
const today = new Date().toISOString().slice(0, 10);
const norm = s => {
  let t = (s || '').toLowerCase().replace(/&nbsp;|&#160;|\u00a0/g, ' ').replace(/\s+/g, ' ');
  for (let i = 0; i < 3; i++) t = t.replace(/(\d)[,.\s'](?=\d{3}(?!\d))/g, '$1');        // 100,000 / 100.000 / 100 000 -> 100000
  t = t.replace(/(\d+(?:\.\d+)?)\s?million/g, (m, n) => String(Math.round(+n * 1e6)));  // 1 million -> 1000000
  return t.replace(/\b(\d{1,3})\s?k\b(?! ?w)/g, '$1000');                                // 60k miles -> 60000 (not kW)
};
const strip = h => h.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ');
// Key figures: numbers of 2+ digits (12, 100,000, 70%), plus single-digit year counts ("5 years").
const figures = d => {
  const t = norm(d), out = new Set();
  const dated = t.replace(/\b\d{1,2}(?:st|nd|rd|th)? (?:january|february|march|april|may|june|july|august|september|october|november|december)\b/g, ' ');
  for (const m of dated.matchAll(/(?<![\d.])\d{2,}(?![\d])/g)) if (!/^(19|20)\d\d$/.test(m[0])) out.add(m[0]);
  for (const m of t.matchAll(/\b(\d)\s*(?:-|\s)?(?:year|yr)/g)) out.add(m[1]);
  return [...out];
};
// A figure counts as found if the digits appear (not as part of a longer number),
// or, for 1 to 12, the number word ("three") appears.
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const found = (f, t) => new RegExp('(?<![\\d.])' + f + '(?![\\d])').test(t) || (+f <= 12 && new RegExp('\\b' + WORDS[+f] + '\\b').test(t));
async function read(u) {
  try {
    const res = await fetch(u, { redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (Car Brand Guide fact check)' }, signal: AbortSignal.timeout(30000) });
    if (!res.ok) return { error: 'HTTP ' + res.status };
    const buf = Buffer.from(await res.arrayBuffer());
    let text;
    if (/pdf/i.test(res.headers.get('content-type') || '') || buf.slice(0, 4).toString() === '%PDF') {
      const f = path.join(require('os').tmpdir(), 'cf-' + crypto.createHash('md5').update(u).digest('hex') + '.pdf');
      fs.writeFileSync(f, buf);
      try { text = execFileSync('pdftotext', ['-q', f, '-'], { maxBuffer: 64e6 }).toString() } catch (e) { return { error: 'PDF not readable here' } }
    } else text = strip(buf.toString('utf8'));
    text = norm(text);
    return text.length < 400 ? { error: 'page has almost no readable text (built by script)' } : { text };
  } catch (e) { return { error: 'unreachable' } }
}
(async () => {
  const pages = {};
  for (let i = 0; i < urls.length; i += 6) await Promise.all(urls.slice(i, i + 6).map(async u => { pages[u] = await read(u) }));
  const changed = [], missing = [], unreadable = [];
  for (const u of urls) {
    const p = pages[u];
    if (p.error) { unreadable.push([u, p.error]); continue }
    const h = crypto.createHash('sha256').update(p.text).digest('hex').slice(0, 16), prev = state[u];
    if (prev && prev.hash !== h) changed.push(u);
    state[u] = { hash: h, checked: today, changed: prev && prev.hash !== h ? today : (prev ? prev.changed : today) };
  }
  for (const r of facts) {
    const p = pages[r['Source link']]; if (!p || p.error) continue;
    const miss = figures(r.Detail).filter(f => !found(f, p.text));
    if (miss.length) missing.push(`- ${r.Brand} ${r.Country}, ${r.Section}${r.Category ? ' (' + r.Category + ')' : ''}: "${r.Detail}" (figures not found on the page: ${miss.join(', ')}) ${r['Source link']}`);
  }
  const who = u => [...new Set(facts.filter(r => r['Source link'] === u).map(r => r.Brand + ' ' + r.Country + ' ' + r.Section))].join('; ');
  const L = ['# Fact check', '', `Checked ${today}: ${facts.length} facts on ${urls.length} official pages.`, '',
    `- Facts whose figures were not found on their source page: ${missing.length}`,
    `- Source pages that changed since the last check: ${changed.length}`,
    `- Pages that could not be read automatically: ${unreadable.length} (their facts are not checked here)`, '',
    '## Figures not found on the source page (re-check these)', '', ...(missing.length ? missing : ['None.']), '',
    '## Source pages that changed since the last check', '', ...(changed.length ? changed.map(u => '- ' + u + ': ' + who(u)) : ['None.']), '',
    '## Pages that could not be read automatically', '', ...(unreadable.length ? unreadable.map(([u, e]) => '- ' + u + ' (' + e + '): ' + who(u)) : ['None.']), ''];
  fs.writeFileSync(path.join(dir, 'FACT-CHECK.md'), L.join('\n'));
  fs.writeFileSync(statePath, JSON.stringify(state, null, 1));
  console.log(L.slice(2, 7).join('\n'));
})();

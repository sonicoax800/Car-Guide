// Writes VERIFICATION-REPORT.md: the warranty.csv validation report, records that
// need manual verification, and data.csv rows whose Verified or Researched label
// has no independently identifiable source. Usage: node tools/verification-report.js
const fs = require('fs'), path = require('path');
const R = require('../warranty-rules.js'), W = require('../warranty-checker.js');
const dir = path.join(__dirname, '..');
const data = R.toObjects(R.parseCSV(fs.readFileSync(path.join(dir, 'data.csv'), 'utf8')));
const v = W.validateDataset(R.parseCSV(fs.readFileSync(path.join(dir, 'warranty.csv'), 'utf8')), data);
const esc = s => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
const L = ['# Car Brand Guide verification report', '', 'Generated ' + new Date().toISOString().slice(0, 10) + ' by tools/verification-report.js. check.html shows the same checks in the browser.', ''];
L.push('## 1. Structured warranty records (warranty.csv)', '', W.reportMarkdown(v).replace(/^# .*\n\n/, ''));
const un = data.filter(d => ['Verified', 'Researched'].includes(d.Confidence) && W.unverifiedSource(d.Source, d['Source type'], /^https:\/\//.test(d['Source link']) ? d['Source link'] : ''));
L.push('## 2. data.csv rows labelled Verified or Researched without an identifiable source', '',
  un.length + ' rows. The app shows these as "Source not independently verified" and does not count them as confirmed. The original source wording is kept unchanged. To restore them, record the actual source (a document, page or organisation) in the Source column, or add a Source link.', '');
if (un.length) { L.push('| Row | Manufacturer | Country | Section | Detail | Confidence label | Source as recorded |', '|---|---|---|---|---|---|---|'); un.forEach(d => L.push('| ' + [d._row, d.Brand, d.Country, d.Section, d.Detail, d.Confidence, d.Source].map(esc).join(' | ') + ' |')) }
const groups = {}; data.forEach(d => { if (d.Section === 'Run by') groups[d.Brand + '|' + d.Country] = 1 });
const noStd = Object.keys(groups).filter(k => { const [b, c] = k.split('|'); return data.some(d => d.Brand === b && d.Country === c && d.Section === 'Warranty') && !v.records.some(r => r.brand === b && r.country === c && r.p === 'Standard' && r.y) });
L.push('', '## 3. Brands with warranty research but no usable standard warranty figure', '', noStd.length ? noStd.map(k => '- ' + k.replace('|', ' (') + ')').join('\n') : 'None.', '');
fs.writeFileSync(path.join(dir, 'VERIFICATION-REPORT.md'), L.join('\n'));
console.log('VERIFICATION-REPORT.md written: ' + v.issues.length + ' warranty issues, ' + un.length + ' unsourced rows, ' + noStd.length + ' brands without a standard figure.');

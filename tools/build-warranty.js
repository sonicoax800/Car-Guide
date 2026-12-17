// Rebuild warranty.csv from data.csv, keeping any rows already in warranty.csv
// whose original wording is unchanged. Usage (from the repo folder):
//   node tools/build-warranty.js
// The same thing can be done without Node from check.html.
const fs = require('fs'), path = require('path');
const R = require('../warranty-rules.js');
const dir = path.join(__dirname, '..');
const data = R.toObjects(R.parseCSV(fs.readFileSync(path.join(dir, 'data.csv'), 'utf8')));
const wp = path.join(dir, 'warranty.csv');
const existing = fs.existsSync(wp) ? R.toObjects(R.parseCSV(fs.readFileSync(wp, 'utf8'))) : [];
const res = R.build(data, existing);
fs.writeFileSync(wp, R.toCSV(res.records));
const v = R.validate(res.records);
console.log(res.records.length + ' records (' + res.added.length + ' new, ' + res.dropped.length + ' dropped because their wording changed).');
console.log(v.E.length + ' errors, ' + v.W.length + ' records need review.');
res.notes.forEach(n => console.log('Note: ' + n));
v.E.forEach(e => console.log('ERROR ' + e));

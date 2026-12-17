// Automated tests for the Car Brand Guide. No dependencies: run from the repo folder with
//   node tests/run-tests.js
// They use the real data.csv and warranty.csv and a fixed reference date (17 December 2026),
// so results do not change with the day the tests are run.
const fs = require('fs'), path = require('path'), assert = require('assert');
const dir = path.join(__dirname, '..');
const R = require(path.join(dir, 'warranty-rules.js'));
const W = require(path.join(dir, 'warranty-checker.js'));
const TODAY = '2026-12-17';
const data = R.toObjects(R.parseCSV(fs.readFileSync(path.join(dir, 'data.csv'), 'utf8')));
const wrows = R.toObjects(R.parseCSV(fs.readFileSync(path.join(dir, 'warranty.csv'), 'utf8')));
const recs = wrows.map(W.normalize);
const forBrand = (b, c) => recs.filter(r => r.brand === b && r.country === c);

let pass = 0, fail = 0;
function test(name, fn) { try { fn(); pass++; console.log('  ok   ' + name) } catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + e.message) } }
function check(brand, country, inp, today) {
  return W.evaluate(Object.assign({ records: forBrand(brand, country), unit: country === 'UK' ? 'miles' : 'km', brand, pt: '', svc: '', sa: '' }, inp), today || TODAY);
}
const sec = (res, key) => res.sections.find(s => s.key === key);
const orig = res => sec(res, 'original');
const has = (s, t) => assert.ok(s.lines.join(' ').includes(t), 'expected "' + t + '" in: ' + s.lines.join(' | '));

console.log('Registration dates: Mazda UK (terms changed 1 September 2025)');
test('August 2025 (just before the change) uses the older 3-year terms', () => { const s = orig(check('Mazda', 'UK', { year: 2025, month: 8, mileage: 5000 })); assert.strictEqual(s.status, 'Potentially active'); has(s, 'Terms: 3 years / 60,000 miles') });
test('September 2025 (the change month, so on or after 1 September) uses the 6-year terms', () => { const s = orig(check('Mazda', 'UK', { year: 2025, month: 9, mileage: 5000 })); assert.strictEqual(s.status, 'Potentially active'); has(s, 'Terms: 6 years / 100,000 miles') });
test('October 2025 (after the change) uses the 6-year terms', () => { has(orig(check('Mazda', 'UK', { year: 2025, month: 10, mileage: 5000 })), 'Terms: 6 years') });
test('2025 with the month unknown cannot be determined', () => { const s = orig(check('Mazda', 'UK', { year: 2025, month: '', mileage: 5000 })); assert.strictEqual(s.status, 'Cannot determine'); has(s, '1 September 2025') });
test('An older car (2024) never inherits the newer 6-year terms', () => { has(orig(check('Mazda', 'UK', { year: 2024, month: '', mileage: 5000 })), 'Terms: 3 years') });
test('Mazda Ireland has no date change and uses its own terms in km', () => { const s = orig(check('Mazda', 'Ireland', { year: 2025, month: '', mileage: 5000 })); assert.strictEqual(s.status, 'Potentially active'); has(s, '150,000 km') });

console.log('Registration dates: Opel Ireland (terms changed 1 October 2025)');
test('September 2025 uses the older 3-year terms', () => { has(orig(check('Opel', 'Ireland', { year: 2025, month: 9, mileage: 5000 })), 'Terms: 3 years') });
test('October 2025 uses the 5-year terms', () => { has(orig(check('Opel', 'Ireland', { year: 2025, month: 10, mileage: 5000 })), 'Terms: 5 years') });
test('November 2025 uses the 5-year terms', () => { has(orig(check('Opel', 'Ireland', { year: 2025, month: 11, mileage: 5000 })), 'Terms: 5 years') });
test('2025 with the month unknown cannot be determined', () => { assert.strictEqual(orig(check('Opel', 'Ireland', { year: 2025, month: '', mileage: 5000 })).status, 'Cannot determine') });
test('Over the later km limit while unlimited mileage may still apply cannot be determined', () => { assert.strictEqual(orig(check('Opel', 'Ireland', { year: 2025, month: 9, mileage: 120000 })).status, 'Cannot determine') });

console.log('End of the warranty period');
test('Registered August 2023: the 3-year period has ended by December 2026', () => { assert.strictEqual(orig(check('Mazda', 'UK', { year: 2023, month: 8, mileage: 10000 })).status, 'Potentially expired') });
test('Registered December 2023 (day unknown): ends during December 2026, so cannot determine', () => { assert.strictEqual(orig(check('Mazda', 'UK', { year: 2023, month: 12, mileage: 10000 })).status, 'Cannot determine') });
test('Registered January 2024: still inside the period', () => { assert.strictEqual(orig(check('Mazda', 'UK', { year: 2024, month: 1, mileage: 10000 })).status, 'Potentially active') });
test('Registered 2023, month unknown: could be either side of the end date', () => { assert.strictEqual(orig(check('Mazda', 'UK', { year: 2023, month: '', mileage: 10000 })).status, 'Cannot determine') });
test('Leap-year month end: February 2024 plus 3 years is handled', () => { assert.strictEqual(W.toIso(W.addYears({ y: 2024, m: 2, d: 29 }, 3)), '2027-02-28') });
test('Year end: 31 December rolls to the next year correctly', () => { assert.strictEqual(W.toIso(W.addYears({ y: 2023, m: 12, d: 31 }, 3)), '2026-12-31') });
test('A car registered this year with the month unknown is not treated as registered in the future', () => { const r = W.regRange(2026, 0, TODAY); assert.strictEqual(W.toIso(r.e), TODAY) });

console.log('Mileage limits');
test('Below the limit', () => { assert.strictEqual(orig(check('Mazda', 'UK', { year: 2025, month: 10, mileage: 99999 })).status, 'Potentially active') });
test('Exactly at the limit cannot be determined', () => { assert.strictEqual(orig(check('Mazda', 'UK', { year: 2025, month: 10, mileage: 100000 })).status, 'Cannot determine') });
test('Above the limit', () => { assert.strictEqual(orig(check('Mazda', 'UK', { year: 2025, month: 10, mileage: 100001 })).status, 'Potentially expired') });
test('A limit recorded in miles is converted for an Irish car in km (Suzuki 60,000 miles)', () => { const s = orig(check('Suzuki', 'Ireland', { year: 2025, month: 1, mileage: 100000 })); assert.strictEqual(s.status, 'Potentially expired'); has(s, 'converted from 60,000 miles') });
test('Unlimited mileage', () => { assert.strictEqual(orig(check('Hyundai', 'UK', { year: 2024, month: 6, mileage: 250000 })).status, 'Potentially active') });

console.log('Invalid entries');
test('A future year is rejected', () => { assert.ok(check('Mazda', 'UK', { year: 2027, month: '', mileage: 5 }).errors.length) });
test('A future month this year is rejected', () => { assert.ok(check('Mazda', 'UK', { year: 2026, month: 7, mileage: 5 }, '2026-06-15').errors.length) });
test('A very old year is rejected', () => { assert.ok(check('Mazda', 'UK', { year: 1980, month: '', mileage: 5 }).errors.length) });
test('Negative mileage is rejected', () => { assert.ok(check('Mazda', 'UK', { year: 2024, month: 1, mileage: -1 }).errors.length) });
test('Missing mileage gives no result', () => { assert.strictEqual(check('Mazda', 'UK', { year: 2024, month: 1, mileage: '' }).ready, false) });

console.log('Service-activated cover and batteries');
test('Toyota UK, 2021, 48,000 miles, serviced: original expired, Toyota Relax potentially available', () => { const r = check('Toyota', 'UK', { year: 2021, month: '', mileage: 48000, svc: 'yes', saName: 'Toyota Relax' }); assert.strictEqual(orig(r).status, 'Potentially expired'); assert.strictEqual(sec(r, 'sa').status, 'Programme potentially available') });
test('Service history not confirmed: eligibility not established', () => { assert.strictEqual(sec(check('Toyota', 'UK', { year: 2021, month: '', mileage: 48000 }), 'sa').status, 'Eligibility not established') });
test('Conditional hybrid battery cover is never shown as active', () => { assert.strictEqual(sec(check('Toyota', 'UK', { year: 2021, month: 3, mileage: 48000, pt: 'hev' }), 'battery').status, 'Insufficient vehicle-specific information') });
test('Records needing review are not used for battery conclusions', () => { const recs2 = forBrand('Land Rover', 'UK').map(r => r.p === 'Hybrid or PHEV battery' ? Object.assign({}, r, { rev: 'Needs review: test', yok: false }) : r); const s = sec(W.evaluate({ records: recs2, unit: 'miles', brand: 'Land Rover', year: 2023, month: 3, mileage: 20000, pt: 'phev' }, TODAY), 'battery'); assert.strictEqual(s.status, 'Insufficient vehicle-specific information'); has(s, 'waiting for a manual check') });
test('BMW UK plug-in hybrid battery depends on the battery generation, so it is not decided', () => { const s = sec(check('BMW', 'UK', { year: 2023, month: 3, mileage: 20000, pt: 'phev' }), 'battery'); assert.strictEqual(s.status, 'Insufficient vehicle-specific information'); has(s, 'generation 5') });
test('Land Rover UK plug-in hybrid battery: 6 years / 60,000 miles', () => { const s = sec(check('Land Rover', 'UK', { year: 2023, month: 3, mileage: 20000, pt: 'phev' }), 'battery'); assert.strictEqual(s.status, 'Potentially active') });
test('Volkswagen UK plug-in hybrid battery is first owner only', () => { assert.strictEqual(sec(check('Volkswagen', 'UK', { year: 2023, month: 3, mileage: 20000, pt: 'phev' }), 'transfer').status, 'Confirmed restrictions') });
test('Mitsubishi Ireland now has a standard warranty: 5 years / 100,000 km', () => { const s = orig(check('Mitsubishi', 'Ireland', { year: 2024, month: 3, mileage: 20000 })); assert.strictEqual(s.status, 'Potentially active'); has(s, '5 years / 100,000 km') });
test('A source that is only an assumption is not treated as verified', () => { assert.strictEqual(W.effectiveConfidence('Researched', 'Assumed: manufacturer-owned UK arm', 'Press or guide', ''), 'Unverified source') });

console.log('Data integrity');
test('warranty.csv has no validation errors', () => { const v = R.validate(wrows); assert.deepStrictEqual(v.E, []) });
test('Every structured record still matches wording in data.csv', () => { const set = new Set(data.map(d => [d.Brand, d.Country, d.Detail].join('|'))); const miss = wrows.filter(r => !set.has([r.Brand, r.Country, r['Original text']].join('|'))); assert.deepStrictEqual(miss.map(r => r.Brand + ' ' + r.Country), []) });
test('No battery record that needs review counts as confirmed', () => { const bad = recs.filter(r => r.rev && W.STATUS(r) === 'Confirmed'); assert.strictEqual(bad.length, 0) });
test('Plug-in hybrid rows that do not name the battery are not confirmed as battery cover', () => { const bad = recs.filter(r => r.p === 'Hybrid or PHEV battery' && !r.rev && /plug-in hybrids?:/i.test(r.txt) && !/battery/i.test(r.txt.split(/\.\s+/).find(s => /plug-in hybrids?:/i.test(s)))); const other = recs.filter(r => /^plug-in hybrids?:/i.test(r.txt) && (r.p === 'EV battery' || r.p === 'Hybrid or PHEV battery')); assert.deepStrictEqual(bad.concat(other).map(r => r.brand + ' ' + r.country), []) });
test('The migration rules flag an unnamed plug-in hybrid row for review', () => { const out = R.fromRow({ Brand: 'X', Country: 'UK', Section: 'Warranty', Category: 'Other', Detail: 'Plug-in hybrids: 6 years / 60,000 miles.', Confidence: 'Researched', Source: 's', 'Last checked': '2026-01-01' }, 'Direct'); assert.strictEqual(out[0].Programme, 'Other'); assert.ok(out[0].Review) });
test('Supplied data with no stated source is not treated as independently verified', () => { assert.strictEqual(W.effectiveConfidence('Verified', 'Supplied data update, 9 Dec 2026 (source not stated)', 'Press or guide', ''), 'Unverified source') });
test('A named source without a link stays confirmed', () => { assert.strictEqual(W.effectiveConfidence('Researched', 'Mazda UK press release, August 2025', 'Official or company', ''), 'Researched') });

console.log('Dataset validation (malformed, incomplete and contradictory warranty.csv)');
const rawRows = R.parseCSV(fs.readFileSync(path.join(dir, 'warranty.csv'), 'utf8'));
const H = rawRows[0], col = n => H.indexOf(n);
const clone = () => rawRows.map(r => r.slice());
const vd = rows => W.validateDataset(rows, data);
const findRow = (rows, b, c, p) => rows.findIndex((r, i) => i && r[col('Brand')] === b && r[col('Country')] === c && r[col('Programme')] === p);
test('The real file validates with nothing quarantined and no contradictions', () => { const v = vd(clone()); assert.strictEqual(v.fatal, null); assert.strictEqual(v.stats.quarantined, 0); assert.strictEqual(v.conflicts.length, 0) });
test('A missing essential column makes the file unusable', () => { const rows = clone().map(r => r.filter((x, j) => j !== col('Years'))); assert.ok(/missing essential column/.test(vd(rows).fatal)) });
test('An empty file is unusable', () => { assert.ok(vd([]).fatal) });
test('A row with the wrong number of fields is quarantined, the rest still work', () => { const rows = clone(), i = findRow(rows, 'Kia', 'UK', 'Standard'); rows[i] = rows[i].slice(0, 5); const v = vd(rows); assert.strictEqual(v.fatal, null); assert.strictEqual(v.stats.quarantined, 1); assert.ok(!v.records.some(r => r.brand === 'Kia' && r.country === 'UK' && r.p === 'Standard')); assert.ok(v.records.some(r => r.brand === 'MG' && r.country === 'UK' && r.p === 'Standard')) });
test('An unknown programme category is quarantined', () => { const rows = clone(), i = findRow(rows, 'Kia', 'UK', 'Standard'); rows[i][col('Programme')] = 'Lifetime'; assert.ok(vd(rows).issues.some(x => /not a recognised category/.test(x.problem))) });
test('Invalid mileage values are quarantined', () => { const rows = clone(), i = findRow(rows, 'Kia', 'UK', 'Standard'); rows[i][col('Mileage limit')] = '100,000 miles'; const v = vd(rows); assert.ok(v.issues.some(x => /Mileage limit must be/.test(x.problem) && x.row === i + 1)) });
test('An impossible duration is quarantined', () => { const rows = clone(), i = findRow(rows, 'Kia', 'UK', 'Standard'); rows[i][col('Years')] = '0'; assert.ok(vd(rows).issues.some(x => /Years must be/.test(x.problem))) });
test('An invalid registration date is quarantined', () => { const rows = clone(), i = findRow(rows, 'Opel', 'Ireland', 'Standard'); rows[i][col('Registered from')] = '2025-13-01'; assert.ok(vd(rows).issues.some(x => /not a valid date/.test(x.problem))) });
test('A duplicate record is quarantined', () => { const rows = clone(), i = findRow(rows, 'Kia', 'UK', 'Standard'); rows.push(rows[i].slice()); const v = vd(rows); assert.ok(v.issues.some(x => /Duplicate of row/.test(x.problem))); assert.strictEqual(v.records.filter(r => r.brand === 'Kia' && r.country === 'UK' && r.p === 'Standard').length, 1) });
test('An unknown manufacturer is quarantined', () => { const rows = clone(), i = findRow(rows, 'Kia', 'UK', 'Standard'); rows[i][col('Brand')] = 'Kiaa'; assert.ok(vd(rows).issues.some(x => /not in data.csv/.test(x.problem))) });
test('Conflicting periods for the same programme are both kept and marked Sources differ, never confirmed', () => { const rows = clone(), i = findRow(rows, 'Kia', 'UK', 'Standard'), dup = rows[i].slice(); dup[col('Years')] = '5'; dup[col('Part')] = '2'; rows.push(dup); const v = vd(rows); const k = v.records.filter(r => r.brand === 'Kia' && r.country === 'UK' && r.p === 'Standard'); assert.strictEqual(k.length, 2); assert.ok(k.every(r => W.STATUS(r) === 'Sources differ')); assert.strictEqual(v.conflicts.length, 1) });
test('Terms separated by registration dates are not a contradiction (Mazda UK)', () => { assert.ok(!vd(clone()).conflicts.some(c => c.brand === 'Mazda')) });
test('Missing source information means the record is not confirmed', () => { const rows = clone(), i = findRow(rows, 'Kia', 'UK', 'Standard'); rows[i][col('Source')] = ''; const r = vd(rows).records.find(r => r.brand === 'Kia' && r.country === 'UK' && r.p === 'Standard'); assert.notStrictEqual(W.STATUS(r), 'Confirmed') });
test('Missing confidence marks the record Needs review', () => { const rows = clone(), i = findRow(rows, 'Kia', 'UK', 'Standard'); rows[i][col('Confidence')] = ''; const r = vd(rows).records.find(r => r.brand === 'Kia' && r.country === 'UK' && r.p === 'Standard'); assert.strictEqual(W.STATUS(r), 'Needs review') });
test('When most rows are unreadable the whole file is unusable', () => { const rows = clone().map((r, i) => i ? r.slice(0, 3) : r); assert.ok(vd(rows).fatal) });
test('After a correction the file validates cleanly again (no stale problems)', () => { const rows = clone(), i = findRow(rows, 'Kia', 'UK', 'Standard'), keep = rows[i][col('Years')]; rows[i][col('Years')] = 'x'; assert.ok(vd(rows).issues.length); rows[i][col('Years')] = keep; const v = vd(rows); assert.strictEqual(v.stats.quarantined, 0); assert.strictEqual(v.conflicts.length, 0) });
test('The validation report lists row, manufacturer, country, programme, problem, value and action', () => { const rows = clone(), i = findRow(rows, 'Kia', 'UK', 'Standard'); rows[i][col('Years')] = '99'; const md = W.reportMarkdown(vd(rows)); assert.ok(md.includes('| ' + (i + 1) + ' | Kia | UK | Standard |')); assert.ok(/Recommended action/.test(md)) });

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

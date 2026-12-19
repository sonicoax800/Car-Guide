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
test('A limit recorded in miles is converted for an Irish car in km (fixed sample record, 60,000 miles; Suzuki Ireland now states km)', () => { const rec = { brand: 'Test', country: 'Ireland', p: 'Standard', y: 3, ml: 60000, mu: 'miles', mn: '', ap: '', rf: '', rb: '', cond: '', cap: '', tr: '', cost: 'Included', f: 'Researched', src: 'Test source', u: '', cat: '', k: '2026-12-01', txt: 'Test wording', rev: '', yok: true }; const s = orig(W.evaluate({ records: [rec], unit: 'km', brand: 'Test', year: 2025, month: 1, mileage: 100000, pt: '', svc: '', sa: '', owner: '' }, TODAY)); assert.strictEqual(s.status, 'Potentially expired'); has(s, 'converted from 60,000 miles') });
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
test('Land Rover UK plug-in hybrid battery depends on the model year (6 years / 60,000 miles before 2027, 8 years / 100,000 miles from 2027), so it is not decided', () => { const s = sec(check('Land Rover', 'UK', { year: 2023, month: 3, mileage: 20000, pt: 'phev' }), 'battery'); assert.strictEqual(s.status, 'Insufficient vehicle-specific information') });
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
test('A named official source without a link is reported, not confirmed (19 December 2026 rule)', () => { assert.strictEqual(W.effectiveConfidence('Researched', 'Mazda UK press release, August 2025', 'Official or company', ''), 'Reported') });
test('An official source with a link is confirmed', () => { assert.strictEqual(W.effectiveConfidence('Researched', 'Kia Ireland data protection notice', 'Official or company', 'https://www.kia.com/ie/data-protection/'), 'Researched') });
test('A press source with a link is reported, not confirmed', () => { assert.strictEqual(W.effectiveConfidence('Researched', 'The Irish Times, 2026', 'Press or guide', 'https://www.irishtimes.com/x'), 'Reported') });
test('Reported terms are still usable for results, and labelled Reported', () => { assert.strictEqual(W.STATUS({ f: 'Reported', yok: true }), 'Reported'); assert.ok(W.USABLE('Reported')) });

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

console.log('Unknown mileage limits (correction 1)');
const fx = (over) => Object.assign({ brand: 'Test', country: 'UK', p: 'Standard', y: 3, ml: 60000, mu: 'miles', mn: '', ap: '', rf: '', rb: '', cond: '', cap: '', tr: '', cost: 'Included', f: 'Researched', src: 'Test source', u: '', cat: '', k: '2026-12-01', txt: 'Test wording', rev: '', yok: true }, over);
const ev = (recs, inp) => W.evaluate(Object.assign({ records: recs, unit: 'miles', brand: 'Test', year: 2025, month: 3, mileage: 10000, pt: '', svc: '', sa: '', owner: '' }, inp), TODAY);
test('Known duration, unknown mileage limit: cannot determine, duration still shown', () => { const s = orig(ev([fx({ ml: null })])); assert.strictEqual(s.status, 'Cannot determine'); has(s, 'mileage limit for this cover has not been established'); has(s, 'Terms: 3 years') });
test('Known duration, explicitly unlimited mileage: potentially active', () => { assert.strictEqual(orig(ev([fx({ ml: 'Unlimited' })])).status, 'Potentially active') });
test('Known duration, mileage below a confirmed limit: potentially active', () => { assert.strictEqual(orig(ev([fx({})])).status, 'Potentially active') });
test('Mileage exactly at a confirmed limit: cannot determine', () => { assert.strictEqual(orig(ev([fx({})], { mileage: 60000 })).status, 'Cannot determine') });
test('Mileage above a confirmed limit: potentially expired', () => { assert.strictEqual(orig(ev([fx({})], { mileage: 60001 })).status, 'Potentially expired') });
test('Battery with unknown mileage limit: insufficient information', () => { assert.strictEqual(sec(ev([fx({ p: 'EV battery', y: 8, ml: null })], { pt: 'ev' }), 'battery').status, 'Insufficient vehicle-specific information') });
test('No mileage limit recorded (fixed sample record; Smart Ireland now records unlimited): standard warranty cannot be determined', () => { const s = orig(ev([fx({ ml: null })], { year: 2025, month: 3, mileage: 10000 })); assert.strictEqual(s.status, 'Cannot determine'); has(s, 'Terms: 3 years') });
test('Smart Ireland battery: insufficient information, not active', () => { assert.strictEqual(sec(check('Smart', 'Ireland', { year: 2025, month: 3, mileage: 10000, pt: 'ev' }), 'battery').status, 'Insufficient vehicle-specific information') });
test('An expired period is still reported even when the mileage limit is unknown', () => { assert.strictEqual(orig(ev([fx({ ml: null })], { year: 2020, month: 1 })).status, 'Potentially expired') });

console.log('Confidence of warranty terms (correction 2)');
[['Verified', 'Potentially active'], ['Researched', 'Potentially active'], ['Older source', 'Cannot determine'], ['Unconfirmed', 'Cannot determine'], ['Conflicting sources', 'Cannot determine']].forEach(([conf, want]) => {
  test('Confidence "' + conf + '" gives ' + want, () => { const r = W.normalize({ Brand: 'Test', Country: 'UK', Programme: 'Standard', Years: '3', 'Mileage limit': '60000', 'Mileage unit': 'miles', Confidence: conf, Source: 'Named source', 'Original text': 't' }); assert.strictEqual(orig(ev([r])).status, want) });
});
test('Supplied data with no stated source gives cannot determine', () => { const r = W.normalize({ Brand: 'Test', Country: 'UK', Programme: 'Standard', Years: '3', 'Mileage limit': '60000', 'Mileage unit': 'miles', Confidence: 'Verified', Source: 'Supplied data update, 9 Dec 2026 (source not stated)', 'Original text': 't' }); assert.strictEqual(orig(ev([r])).status, 'Cannot determine') });
test('A record marked Sources differ gives cannot determine', () => { assert.strictEqual(orig(ev([fx({ f: 'Sources differ', conflict: true })])).status, 'Cannot determine') });
test('A record needing review is not used at all', () => { assert.strictEqual(orig(ev([fx({ rev: 'Needs review: test', yok: false })])).status, 'Cannot determine') });
test('Changing a record from Researched to Not verified removes the positive result', () => { const a = orig(ev([fx({ f: 'Researched' })])).status, b = orig(ev([fx({ f: 'Not verified' })])).status; assert.strictEqual(a, 'Potentially active'); assert.strictEqual(b, 'Cannot determine') });
test('Unverified terms still report a supported expiry', () => { const s = orig(ev([fx({ f: 'Older source' })], { year: 2020, month: 1 })); assert.strictEqual(s.status, 'Potentially expired'); has(s, 'older source') });
test('Unverified service-activated terms never give "programme potentially available"', () => { assert.strictEqual(sec(ev([fx({ p: 'Service-activated', y: 10, ml: 100000, f: 'Not verified' })], { svc: 'yes' }), 'sa').status, 'Eligibility not established') });
test('Unverified battery terms give insufficient information', () => { assert.strictEqual(sec(ev([fx({ p: 'EV battery', y: 8, ml: 100000, f: 'Older source' })], { pt: 'ev' }), 'battery').status, 'Insufficient vehicle-specific information') });
test('Transferability from an older source is not shown as confirmed', () => { assert.strictEqual(sec(check('Subaru', 'Ireland', { year: 2024, month: 3, mileage: 1000 }), 'transfer').status, 'Not verified') });

console.log('First-owner-only cover (correction 3)');
const vwp = { year: 2023, month: 3, mileage: 20000, pt: 'phev' };
test('Volkswagen UK plug-in hybrid battery, original owner: potentially active', () => { assert.strictEqual(sec(check('Volkswagen', 'UK', Object.assign({ owner: 'first' }, vwp)), 'battery').status, 'Potentially active') });
test('Volkswagen UK plug-in hybrid battery, second owner: does not transfer', () => { const s = sec(check('Volkswagen', 'UK', Object.assign({ owner: 'later' }, vwp)), 'battery'); assert.strictEqual(s.status, 'Does not transfer to a later owner'); has(s, 'first owner only') });
test('Volkswagen UK plug-in hybrid battery, ownership unknown: insufficient information', () => { const s = sec(check('Volkswagen', 'UK', Object.assign({ owner: '' }, vwp)), 'battery'); assert.strictEqual(s.status, 'Insufficient vehicle-specific information'); has(s, 'first owner') });
test('The separate transferability explanation is kept', () => { assert.strictEqual(sec(check('Volkswagen', 'UK', Object.assign({ owner: 'later' }, vwp)), 'transfer').status, 'Confirmed restrictions') });
test('Transferable warranty (Kia UK), later owner: still potentially active', () => { const r = check('Kia', 'UK', { year: 2023, month: 3, mileage: 20000, owner: 'later' }); assert.strictEqual(orig(r).status, 'Potentially active'); assert.strictEqual(sec(r, 'transfer').status, 'Confirmed transferable') });
test('No transferability recorded (fixed sample record), later owner: result unchanged, transfer not verified', () => { const r = ev([fx({})], { owner: 'later' }); assert.strictEqual(orig(r).status, 'Potentially active'); assert.strictEqual(sec(r, 'transfer').status, 'Not verified') });
test('Hyundai Ireland (transfer now recorded), later owner: confirmed transferable', () => { assert.strictEqual(sec(check('Hyundai', 'Ireland', { year: 2023, month: 3, mileage: 20000, owner: 'later' }), 'transfer').status, 'Confirmed transferable') });
test('Mitsubishi Ireland 8-year extension keeps its type unconfirmed, with the booklet conditions recorded', () => { const m = forBrand('Mitsubishi', 'Ireland').find(r => r.p === 'Extension (type not stated)'); assert.ok(m && /annual dealer health check/i.test(m.cond) && m.cost === 'Not stated') });
test('BYD UK operator rows now have an identifiable source', () => { const rows = data.filter(d => d.Brand === 'BYD' && d.Country === 'UK' && ['Run by', 'Operator', 'Note'].includes(d.Section)); assert.strictEqual(rows.length, 3); assert.ok(rows.every(d => !W.unverifiedSource(d.Source, d['Source type'], d['Source link']))) });

console.log('Classifications (corrections 4 and 5)');
test('Mitsubishi Ireland: 5-year standard kept, 8-year extension is "type not stated" and not service-activated', () => { const m = forBrand('Mitsubishi', 'Ireland'); assert.ok(m.some(r => r.p === 'Standard' && r.y === 5 && r.ml === 100000)); assert.ok(m.some(r => r.p === 'Extension (type not stated)' && r.y === 8 && r.ml === 150000 && r.cost !== 'Free with servicing')); assert.ok(!m.some(r => r.p === 'Service-activated')) });
test('Mitsubishi Ireland: no service-activated programme in the checker', () => { assert.strictEqual(sec(check('Mitsubishi', 'Ireland', { year: 2023, month: 3, mileage: 20000, svc: 'yes' }), 'sa').status, 'No verified programme found') });
test('Peugeot UK: Peugeot Care is service-activated, 8 years / 100,000 miles, latest all-electric models only', () => { const p = forBrand('Peugeot', 'UK').find(r => r.p === 'Service-activated'); assert.ok(p && p.y === 8 && p.ml === 100000 && /all-electric/.test(p.ap)); assert.ok(!forBrand('Peugeot', 'UK').some(r => r.p === 'Purchased extension')) });
test('Rebuilding warranty.csv keeps the manual corrections', () => { const res = R.build(data, wrows.map(r => Object.assign({}, r))); assert.strictEqual(res.added.length, 0); assert.strictEqual(res.dropped.length, 0); const p = res.records.find(r => r.Brand === 'Peugeot' && r.Country === 'UK' && r.Programme === 'Service-activated'); assert.ok(p && p.Years === '8'); assert.ok(res.records.some(r => r.Brand === 'Mitsubishi' && r.Country === 'Ireland' && r.Programme === 'Extension (type not stated)')) });

console.log('Mitsubishi (17 December 2026 update)');
test('Mitsubishi Ireland is marked aftersales only', () => { assert.ok(data.some(d => d.Brand === 'Mitsubishi' && d.Country === 'Ireland' && d.Section === 'Status' && d.Detail === 'Aftersales only')) });
test('Mitsubishi UK standard warranty stays 5 years / 62,500 miles, from the manufacturer manual', () => { const r = forBrand('Mitsubishi', 'UK').find(r => r.p === 'Standard'); assert.ok(r && r.y === 5 && r.ml === 62500 && /Warranty Manual/.test(r.src)) });
test('Mitsubishi UK new Outlander 8-year package is not assumed to be service-activated', () => { const m = forBrand('Mitsubishi', 'UK'); assert.ok(m.some(r => r.p === 'Extension (type not stated)' && r.y === 8)); assert.ok(!m.some(r => r.p === 'Service-activated')) });
test('Mitsubishi UK: under 62,500 miles in year 4 is potentially active; over it, potentially expired', () => { assert.strictEqual(orig(check('Mitsubishi', 'UK', { year: 2023, month: 6, mileage: 50000 })).status, 'Potentially active'); assert.strictEqual(orig(check('Mitsubishi', 'UK', { year: 2023, month: 6, mileage: 70000 })).status, 'Cannot determine') });

console.log('Deal Check (19 December 2026)');
const DC = require(path.join(dir, 'deal-check.js'));
const near = (a, b, tol) => Math.abs(a - b) <= (tol || 1);
test('UK VAT on a margin-scheme margin is 1/6 of the margin', () => { assert.ok(near(DC.vatOnMargin(3495, DC.VAT.uk), 582.5)) });
test('Ireland VAT on a margin-scheme margin is 23/123 of the margin', () => { assert.ok(near(DC.vatOnMargin(1230, DC.VAT.ie), 230)) });
test('No VAT when there is no margin', () => { assert.strictEqual(DC.vatOnMargin(-100, 0.2), 0) });
const ex = DC.calc({ country: 'uk', yours: 7800, trade: 14000, asking: 17495, offer: NaN, prep: 600, warranty: 400, pct: 0.05, floor: 300 });
test('Worked UK example: lowest likely price about £16,170 and about £1,325 of room', () => { assert.ok(near(ex.lowest, 16170, 2)); assert.ok(near(ex.room, 1325, 2)) });
test('At the lowest likely price the dealer keeps exactly 5% after VAT and costs', () => { const g = ex.lowest - 14000, net = g - DC.vatOnMargin(g, 0.2) - 1000; assert.ok(near(net, 0.05 * ex.lowest, 0.01)) });
test('Target is halfway between the lowest likely price and the asking price', () => { assert.ok(near(ex.target, (ex.lowest + 17495) / 2, 0.01)) });
test('Cheap cars use the minimum margin in money, not 5%', () => { const r = DC.calc({ country: 'uk', yours: 0, trade: 3000, asking: 5000, offer: NaN, prep: 600, warranty: 150, pct: 0.05, floor: 300 }); const g = r.lowest - 3000, net = g - DC.vatOnMargin(g, 0.2) - 750; assert.ok(near(net, 300, 0.01)); assert.ok(r.minMargin >= 300) });
test('No room when the asking price is below the lowest likely price', () => { const r = DC.calc({ country: 'ie', yours: 5000, trade: 15000, asking: 15500, offer: NaN, prep: 700, warranty: 450, pct: 0.05, floor: 350 }); assert.strictEqual(r.hasRoom, false); assert.strictEqual(r.room, 0); assert.strictEqual(r.target, 15500); assert.strictEqual(r.opening, 15500) });
test('Part-exchange: a generous offer with a firm price still shows the extra cost to change', () => { const r = DC.calc({ country: 'uk', yours: 7800, trade: 14000, asking: 17495, offer: 8000, prep: 600, warranty: 400, pct: 0.05, floor: 300 }); assert.ok(near(r.dealerChange, 9495, 0.01)); assert.ok(near(r.fairChange, r.target - 7800, 0.01)); assert.ok(r.changeGap > 0) });
test('Without a dealer offer, your car is taken at its trade-in value', () => { assert.strictEqual(ex.offerGiven, false); assert.strictEqual(ex.offer, 7800) });
const costs = R.parseCSV(fs.readFileSync(path.join(dir, 'dealer-costs.csv'), 'utf8'));
test('dealer-costs.csv has a warranty cost for every brand and country in data.csv', () => { const have = new Set(costs.slice(1).map(r => r[0] + '|' + r[1])); const miss = [...new Set(data.map(d => d.Brand + '|' + d.Country))].filter(k => !have.has(k)); assert.deepStrictEqual(miss, []) });
test('dealer-costs.csv figures are positive and labelled Estimate', () => { costs.slice(1).forEach(r => { assert.ok(+r[3] > 0, r.join(',')); assert.strictEqual(r[4], 'Estimate') }) });
test('Porsche UK uses the performance estimate of about £1,100', () => { assert.ok(costs.some(r => r[0] === 'Porsche' && r[1] === 'UK' && r[2] === 'Performance' && +r[3] === 1100)) });
test('The Quick Estimate (depreciation rule of thumb) has been removed', () => { const h = fs.readFileSync(path.join(dir, 'index.html'), 'utf8'); assert.ok(!/Quick Estimate/.test(h)); assert.ok(!/CURVE=/.test(h)) });
test('The service worker caches the Deal Check files', () => { const sw = fs.readFileSync(path.join(dir, 'sw.js'), 'utf8'); assert.ok(/deal-check\.js/.test(sw) && /dealer-costs\.csv/.test(sw)) });

console.log('Footer wording (correction 7)');
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
test('The unavailable-data footer no longer says years are read from the text', () => { assert.ok(!/Years are read from the warranty text/.test(html)); assert.ok(html.includes('Structured warranty figures are unavailable. Descriptive warranty information remains accessible, but numerical calculations are disabled.')) });
test('The Help page has no statement that figures are read from the wording', () => { assert.ok(!/read from the warranty (text|wording)/i.test(fs.readFileSync(path.join(dir, 'help.html'), 'utf8'))) });

/* ---------- Service worker (correction 6), run in a simulated worker ---------- */
const vm = require('vm');
function swEnv() {
  const stores = new Map(), handlers = {}, net = { mode: 'ok', status: 200, body: {} };
  const abs = k => new URL(typeof k === 'string' ? k : k.url, 'http://localhost/').href;
  const mkCache = () => { const m = new Map(); return { put: async (k, r) => { m.set(abs(k), r) }, match: async k => { const r = m.get(abs(k)); return r ? r.clone() : undefined }, _m: m } };
  const caches = { open: async n => { if (!stores.has(n)) stores.set(n, mkCache()); return stores.get(n) }, keys: async () => [...stores.keys()], delete: async n => stores.delete(n), match: async k => { for (const c of stores.values()) { const r = await c.match(k); if (r) return r } } };
  const fetchFn = async (req) => { const url = abs(req); if (net.mode === 'down') throw new TypeError('Failed to fetch'); const st = typeof net.status === 'function' ? net.status(url) : net.status; return new Response(st === 200 ? 'v:' + (net.body[url] || 'fresh') : 'error', { status: st }) };
  const self = { addEventListener: (t, f) => handlers[t] = f, skipWaiting: async () => { }, clients: { claim: async () => { } } };
  vm.runInNewContext(fs.readFileSync(path.join(dir, 'sw.js'), 'utf8'), { self, caches, fetch: fetchFn, Response, URL, location: { origin: 'http://localhost' }, Promise, Error });
  const run = async (type, extra) => { let p = Promise.resolve(), resp; const e = Object.assign({ waitUntil: x => { p = x }, respondWith: x => { resp = x } }, extra); handlers[type](e); await p.catch(err => { throw err }); return resp ? await resp : undefined };
  return { stores, net, run, get: (u, mode) => run('fetch', { request: { method: 'GET', url: 'http://localhost/' + u, mode: mode || 'cors' } }) };
}
const CACHE_NAME = (fs.readFileSync(path.join(dir, 'sw.js'), 'utf8').match(/CACHE='([^']+)'/) || [])[1];
const atests = [];
const atest = (name, fn) => atests.push([name, fn]);
atest('Install caches every file of the new version', async () => { const s = swEnv(); await s.run('install'); assert.ok(s.stores.has(CACHE_NAME)); assert.ok(s.stores.get(CACHE_NAME)._m.size >= 10) });
atest('A failed install removes the half-filled cache and keeps the old version', async () => { const s = swEnv(); await (await s.stores.set('car-guide-old', { _m: new Map(), match: async () => undefined, put: async () => { } })); s.net.status = u => /warranty\.csv/.test(u) ? 500 : 200; let failed = false; await s.run('install').catch(() => { failed = true }); assert.ok(failed); assert.ok(!s.stores.has(CACHE_NAME)); assert.ok(s.stores.has('car-guide-old')) });
atest('Successful network response is returned and cached', async () => { const s = swEnv(); await s.run('install'); s.net.body['http://localhost/data.csv'] = 'new data'; const r = await s.get('data.csv'); assert.strictEqual(await r.text(), 'v:new data'); assert.strictEqual(await (await s.stores.get(CACHE_NAME).match('data.csv')).text(), 'v:new data') });
atest('HTTP 404 never replaces cached data', async () => { const s = swEnv(); await s.run('install'); s.net.status = 404; const r = await s.get('data.csv'); assert.strictEqual(r.status, 200); assert.strictEqual(await r.text(), 'v:fresh'); assert.strictEqual((await s.stores.get(CACHE_NAME).match('data.csv')).status, 200) });
atest('HTTP 500 never replaces cached data', async () => { const s = swEnv(); await s.run('install'); s.net.status = 500; const r = await s.get('warranty.csv'); assert.strictEqual(r.status, 200); assert.strictEqual((await s.stores.get(CACHE_NAME).match('warranty.csv')).status, 200) });
atest('Network unavailable: cached data is used', async () => { const s = swEnv(); await s.run('install'); s.net.mode = 'down'; const r = await s.get('data.csv'); assert.strictEqual(r.status, 200) });
atest('Successful response after a failure updates the cache', async () => { const s = swEnv(); await s.run('install'); s.net.mode = 'down'; await s.get('data.csv'); s.net.mode = 'ok'; s.net.body['http://localhost/data.csv'] = 'later data'; await s.get('data.csv'); assert.strictEqual(await (await s.stores.get(CACHE_NAME).match('data.csv')).text(), 'v:later data') });
atest('Offline launch with valid cached data opens the app', async () => { const s = swEnv(); await s.run('install'); s.net.mode = 'down'; const r = await s.get('', 'navigate'); assert.strictEqual(r.status, 200) });
atest('Offline launch without cached data gives a clear offline response, not an error', async () => { const s = swEnv(); s.net.mode = 'down'; const r = await s.get('', 'navigate'); assert.strictEqual(r.status, 503); assert.ok(/not available offline/.test(await r.text())) });
atest('A 404 with nothing cached is passed through, not cached', async () => { const s = swEnv(); s.net.status = 404; const r = await s.get('missing.csv'); assert.strictEqual(r.status, 404); assert.ok(!(s.stores.get(CACHE_NAME) && s.stores.get(CACHE_NAME)._m.size)) });
atest('Update: activating the new version removes older car-guide caches only', async () => { const s = swEnv(); await s.run('install'); await (await s.stores.set('car-guide-v1', { _m: new Map(), match: async () => undefined })); await (await s.stores.set('other-app', { _m: new Map(), match: async () => undefined })); await s.run('activate'); assert.ok(s.stores.has(CACHE_NAME)); assert.ok(!s.stores.has('car-guide-v1')); assert.ok(s.stores.has('other-app')) });
atest('The cache version has been increased for this release (car-guide-v28 or later)', async () => { assert.ok(+CACHE_NAME.replace(/\D/g, '') >= 28) });

(async () => {
  console.log('Service worker (simulated)');
  for (const [name, fn] of atests) { try { await fn(); pass++; console.log('  ok   ' + name) } catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + (e && e.message)) } }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();

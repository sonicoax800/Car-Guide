/* Car Brand Guide: Used Car Warranty Checker logic.
   Pure functions with no dependencies, used by index.html and by the tests in
   tests/run-tests.js (node tests/run-tests.js). Dates are handled as calendar
   dates (year, month, day) so time zones and daylight saving cannot move them.

   Rules:
   - A result is only "potentially active" when every possible registration date
     and the mileage keep the car inside the recorded terms.
   - Anything that depends on information we do not have is "cannot determine"
     (or the equivalent wording for each section), never a positive result.
   - Records marked for review are never used for a conclusion. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WarrantyChecker = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CMAP = { Verified: 'Researched', Unconfirmed: 'Not verified', 'Conflicting sources': 'Sources differ', Assumed: 'Not verified' };
  const KM_PER_MILE = 1.609344;
  const SUPPLIED = /source not stated|supplied data update|^assumed\b/i;

  /* Is a source independently identifiable? A clickable link is not required:
     a named, credible source is enough. Supplied material with no stated
     origin, and assumptions, are not. */
  function unverifiedSource(source, sourceType, link) {
    if (!String(source || '').trim() && !link) return true;
    if (sourceType === 'Assumed' || /^no published source/i.test(sourceType || '')) return true;
    return !link && SUPPLIED.test(source || '');
  }
  /* Effective confidence: an imported "Verified"/"Researched" label is not taken
     as proof when no identifiable source is recorded. */
  /* A researched fact counts as Confirmed only when it comes from an official
     source (the manufacturer, the official importer or a public body) AND has a
     link to it. Anything else that is researched is "Reported": usable, but shown
     as reported rather than confirmed, and not counted as confirmed. */
  const OFFICIAL = /^(official|manufacturer documentation|government)/i;
  function effectiveConfidence(conf, source, sourceType, link) {
    const f = CMAP[conf] || conf || 'Researched';
    if (f !== 'Researched') return f;
    if (unverifiedSource(source, sourceType, link)) return 'Unverified source';
    return link && OFFICIAL.test(sourceType || '') ? 'Researched' : 'Reported';
  }
  const USABLE = s => s === 'Confirmed' || s === 'Reported';

  const iso = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') ? s : '';
  /* Turn one warranty.csv row (an object keyed by column name) into a record. */
  function normalize(r) {
    const g = k => String(r[k] == null ? '' : r[k]).trim();
    const y = g('Years'), m = g('Mileage limit'), rev = g('Review'), lk = g('Source link');
    const yv = /^\d{1,2}$/.test(y) && +y > 0 && +y <= 30 ? +y : null;
    return {
      brand: g('Brand'), country: g('Country'), p: g('Programme'), y: yv,
      ml: m === 'Unlimited' ? 'Unlimited' : (/^\d+$/.test(m) && +m > 0 ? +m : null),
      mu: g('Mileage unit') === 'km' ? 'km' : 'miles', mn: g('Mileage note'), ap: g('Applies to'),
      rf: iso(g('Registered from')), rb: iso(g('Registered before')), cond: g('Conditions'), cap: g('Battery min capacity'),
      tr: g('Transferable'), cost: g('Cost'),
      f: effectiveConfidence(g('Confidence'), g('Source'), g('Source category'), /^https:\/\/\S+$/.test(lk) ? lk : ''),
      src: g('Source'), u: /^https:\/\/\S+$/.test(lk) ? lk : '', cat: g('Source category'), k: g('Last checked'),
      txt: g('Original text'), rev, yok: yv !== null && !rev
    };
  }
  const STATUS = r => !r ? null : r.rev ? 'Needs review' : r.f === 'Researched' ? 'Confirmed' : r.f === 'Reported' ? 'Reported'
    : r.f === 'Not verified' ? 'Not yet verified' : r.f === 'Sources differ' ? 'Sources differ'
    : r.f === 'Unverified source' ? 'Source not independently verified' : 'Older source';

  /* Calendar dates as {y,m,d} */
  const isLeap = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const dim = (y, m) => [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
  const key = d => d.y * 10000 + d.m * 100 + d.d;
  const fromIso = s => ({ y: +s.slice(0, 4), m: +s.slice(5, 7), d: +s.slice(8, 10) });
  const toIso = d => d.y + '-' + String(d.m).padStart(2, '0') + '-' + String(d.d).padStart(2, '0');
  function addYears(d, n) { const y = d.y + n; return { y, m: d.m, d: Math.min(d.d, dim(y, d.m)) } }
  function yearsBetween(a, b) { // whole and fractional years from a to b, for display only
    let n = b.y - a.y; if (b.m < a.m || (b.m === a.m && b.d < a.d)) n--;
    const anniv = addYears(a, n), next = addYears(a, n + 1);
    const days = (x, z) => (Date.UTC(z.y, z.m - 1, z.d) - Date.UTC(x.y, x.m - 1, x.d)) / 864e5;
    return n + days(anniv, b) / days(anniv, next);
  }
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const fmtDate = s => { const d = fromIso(s); return d.d + ' ' + MONTHS[d.m - 1] + ' ' + d.y };
  const fmtN = v => Math.round(v).toLocaleString('en-GB');

  /* Validate the user's entries. today: 'YYYY-MM-DD'. */
  function validate(inp, today) {
    const E = [], t = fromIso(today);
    const y = inp.year === '' || inp.year == null ? NaN : +inp.year, m = inp.month ? +inp.month : 0, mi = inp.mileage === '' || inp.mileage == null ? NaN : +inp.mileage;
    if (inp.year !== '' && inp.year != null && !(Number.isInteger(y) && y >= 1990 && y <= t.y)) E.push('Year of first registration must be between 1990 and ' + t.y + '.');
    if (m && !(Number.isInteger(m) && m >= 1 && m <= 12)) E.push('Month must be between 1 and 12.');
    if (Number.isInteger(y) && y === t.y && m > t.m) E.push('That month has not happened yet this year.');
    if (inp.mileage !== '' && inp.mileage != null && !(mi >= 0 && mi <= 2000000)) E.push('Mileage must be zero or more, and under 2,000,000.');
    return { E, y, m, mi, ready: !E.length && Number.isInteger(y) && !isNaN(mi) };
  }
  /* The earliest and latest possible registration dates, never later than today. */
  function regRange(y, m, today) {
    const t = fromIso(today);
    let s = m ? { y, m, d: 1 } : { y, m: 1, d: 1 }, e = m ? { y, m, d: dim(y, m) } : { y, m: 12, d: 31 };
    if (key(e) > key(t)) e = t;
    return { s, e };
  }
  /* Time test: is the car still inside an n-year period from registration? */
  function timeState(range, n, today) {
    const t = key(fromIso(today));
    if (t >= key(addYears(range.e, n))) return 'expired';     // even the latest possible registration has run out
    if (t < key(addYears(range.s, n))) return 'within';       // even the earliest possible registration is still inside
    return 'unclear';
  }
  /* Mileage test against a record's limit, in the user's unit. */
  function mileState(r, mi, unit) {
    if (r.ml === 'Unlimited') return { s: 'ok', why: 'unlimited mileage' };
    if (!r.ml) return { s: 'unknown', why: 'the mileage limit is not confirmed' };
    const lim = r.mu === unit ? r.ml : (unit === 'km' ? r.ml * KM_PER_MILE : r.ml / KM_PER_MILE);
    const conv = r.mu !== unit ? ' (converted from ' + fmtN(r.ml) + ' ' + r.mu + ')' : '';
    const limTxt = fmtN(lim) + ' ' + unit + conv, tol = r.mu === unit ? 0 : lim * 0.005;
    const phase = /unlimited mileage at first/i.test(r.mn || '');
    if (Math.abs(mi - lim) <= tol) return { s: 'at', why: 'the mileage is at the ' + limTxt + ' limit' };
    if (mi > lim) return phase ? { s: 'phase', why: 'the mileage is above the ' + limTxt + ' limit, which only applies in the later part of the period' } : { s: 'over', why: 'the mileage is above the ' + limTxt + ' limit' };
    return { s: 'ok', why: 'the mileage is under the ' + limTxt + ' limit' };
  }
  /* Combine time and mileage for one record. */
  function assess(r, range, mi, unit, today) {
    const ts = timeState(range, r.y, today), ms = mileState(r, mi, unit);
    if (ms.s === 'over') return { s: 'expired', why: cap(ms.why) + '.' };
    if (ts === 'expired') return { s: 'expired', why: 'The ' + r.y + '-year period has ended for any registration date you entered.' };
    if (ts === 'unclear') return { s: 'unclear', why: 'The car is close to the end of the ' + r.y + '-year period, so it depends on the exact registration date.' };
    if (ms.s === 'at' || ms.s === 'phase') return { s: 'unclear', why: cap(ms.why) + ', so it depends on the exact terms.' };
    if (ms.s === 'unknown') return { s: 'unclear', why: 'The car is inside the ' + r.y + '-year period, but the mileage limit for this cover has not been established, so it cannot be confirmed. A blank limit is not treated as unlimited.' };
    return { s: 'within', why: 'The car is inside the ' + r.y + '-year period and ' + ms.why + '.' };
  }
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  /* Positive results need confirmed terms and, for first-owner-only cover, a known
     ownership position. Returns null when the positive result can stand. */
  const restricted = r => r.tr === 'Restricted' || /first owner/i.test(r.cond || '');
  function gate(r, owner) {
    const st = STATUS(r);
    if (!USABLE(st)) return { s: 'unclear', why: 'The recorded terms would keep the car inside this cover, but their status is "' + st.toLowerCase() + '", so cover cannot be confirmed from this information.' };
    if (restricted(r)) {
      if (owner === 'later') return { s: 'notransfer', why: 'This cover is recorded as first owner only, so it does not pass to a later owner, subject to confirmation of the applicable terms.' };
      if (owner !== 'first') return { s: 'unclear', why: 'This cover is recorded as first owner only, and it is not known whether the car is still with its first owner.' };
    }
    return null;
  }
  /* Which records cover this registration range? */
  function applicable(recs, range) {
    const s = toIso(range.s), e = toIso(range.e);
    const may = recs.filter(r => (!r.rf || e >= r.rf) && (!r.rb || s < r.rb));
    const sure = may.filter(r => (!r.rf || s >= r.rf) && (!r.rb || e < r.rb));
    return { may, sure };
  }

  /* Main entry point.
     inp: {records, unit:'km'|'miles', country, brand, saName, year, month, mileage, pt:''|'ice'|'hev'|'phev'|'ev', svc:''|'yes'|'no', sa:''|'yes'|'no', owner:''|'first'|'later'}
     today: 'YYYY-MM-DD'. Returns {errors, ready, age, sections:[{key, head, status, tone, lines, recs}]} */
  function evaluate(inp, today) {
    const v = validate(inp, today);
    if (!v.ready) return { errors: v.E, ready: false, sections: [] };
    const recs = inp.records || [], unit = inp.unit, range = regRange(v.y, v.m, today), t = fromIso(today);
    const ageMin = yearsBetween(range.e, t), ageMax = yearsBetween(range.s, t);
    const out = { errors: [], ready: true, range: { from: toIso(range.s), to: toIso(range.e) }, age: { min: ageMin, max: ageMax }, sections: [] };
    const add = (key, head, status, tone, lines, used) => out.sections.push({ key, head, status, tone, lines: lines.filter(Boolean), recs: (used || []).filter(Boolean) });
    const review = recs.filter(r => r.rev);
    const terms = r => 'Terms: ' + r.y + ' years' + (r.ml === 'Unlimited' ? ', unlimited mileage' : r.ml ? ' / ' + fmtN(r.ml) + ' ' + r.mu : '') + (r.ap ? ' (' + r.ap + ')' : '') + (r.cond ? '. ' + r.cond : '');
    const stNote = r => STATUS(r) === 'Reported' ? 'These terms are reported by a named source but not confirmed from an official one.' : STATUS(r) !== 'Confirmed' ? 'Status of these terms: ' + STATUS(r).toLowerCase() + '.' : '';

    // 1. Original manufacturer warranty
    {
      const std = recs.filter(r => r.p === 'Standard' && !r.rev), ap = applicable(std, range);
      let status, tone = '', lines = [], used = [];
      if (!std.length) { status = 'Cannot determine'; lines.push((inp.quarantined || []).includes('Standard') ? 'The standard warranty record could not be read, so it is waiting to be corrected.' : recs.some(r => r.p === 'Standard' && r.rev) ? 'The standard warranty record is waiting for a manual check.' : 'No standard warranty is recorded for this brand.') }
      else if (ap.may.length > 1 || (ap.may.length === 1 && !ap.sure.length)) {
        const cut = std.map(r => r.rf || r.rb).filter(Boolean).sort()[0];
        status = 'Cannot determine'; lines.push('The terms changed on ' + (cut ? fmtDate(cut) : 'a date in this period') + '. The registration ' + (v.m ? 'month' : 'year') + ' you entered could fall either side of it, so ' + (v.m ? 'the exact date is needed.' : 'add the month.'));
        used = ap.may;
      } else if (!ap.may.length) { status = 'Cannot determine'; lines.push('No terms are recorded for a car registered at that time.') }
      else {
        const r = ap.sure[0]; used = [r];
        if (!r.y) { status = 'Cannot determine'; lines.push('The length of cover is not confirmed.') }
        else { let a = assess(r, range, v.mi, unit, today); const gt = a.s === 'within' ? gate(r, inp.owner) : null; const why0 = a.why; if (gt) a = gt; status = a.s === 'within' ? 'Potentially active' : a.s === 'expired' ? 'Potentially expired' : a.s === 'notransfer' ? 'Does not transfer to a later owner' : 'Cannot determine'; tone = a.s === 'within' ? 'g' : a.s === 'expired' || a.s === 'notransfer' ? 'a' : ''; lines.push(gt ? why0 : '', a.why, terms(r), stNote(r)) }
      }
      add('original', 'Original manufacturer warranty', status, tone, lines, used);
    }
    // 2. Service-activated warranty
    {
      const all = recs.filter(r => r.p === 'Service-activated' && r.y), ok = all.filter(r => !r.rev), r = ok.sort((a, b) => b.y - a.y)[0];
      const unk = recs.filter(r => r.p === 'Extension (type not stated)' && r.y)[0];
      let status, tone = '', lines = [];
      if (inp.sa === 'no') { status = 'Not shown'; lines.push('You said a service-activated programme is not relevant.') }
      else if (!r) { status = 'No verified programme found'; lines.push(unk ? 'An extension is recorded (up to ' + unk.y + ' years), but its type is not confirmed, so eligibility cannot be judged.' : all.length ? 'A programme is recorded but is waiting for a manual check.' : 'No service-activated programme is recorded for ' + (inp.brand || 'this brand') + '.') }
      else {
        const a = assess(r, range, v.mi, unit, today), name = inp.saName || 'The programme';
        if (a.s === 'expired') { status = 'Eligibility not established'; lines.push('The car may be past the programme limit. ' + a.why) }
        else if (a.s === 'unclear') { status = 'Eligibility not established'; lines.push(a.why) }
        else if (inp.svc === 'yes' && !r.ap && !gate(r, inp.owner)) { status = 'Programme potentially available'; tone = 'g'; lines.push(name + ' may offer additional cover, subject to programme eligibility.') }
        else if (restricted(r) && inp.owner === 'later') { status = 'Does not transfer to a later owner'; tone = 'a'; lines.push(gate(r, 'later').why) }
        else {
          status = 'Eligibility not established';
          const gt = gate(r, inp.owner); lines.push(r.ap ? 'The programme applies to: ' + r.ap + '.' : '', inp.svc === 'no' ? 'Gaps in authorised servicing can end eligibility.' : inp.svc === 'yes' ? '' : 'Eligibility depends on the service history, which you have not confirmed.', gt ? gt.why : '', stNote(r));
        }
        lines.push(terms(r));
      }
      add('sa', 'Service-activated warranty', status, tone, lines, r ? [r] : []);
    }
    // 3. Battery
    {
      const head = inp.pt === 'hev' || inp.pt === 'phev' ? 'Hybrid or plug-in hybrid battery warranty' : 'EV battery warranty';
      let status, tone = '', lines = [], used = [];
      if (inp.pt === 'ice') { status = 'Not relevant'; lines.push('Petrol or diesel selected.') }
      else if (!inp.pt) { status = 'Insufficient vehicle-specific information'; lines.push('Select the powertrain to check battery cover.') }
      else {
        const pool = inp.pt === 'ev' ? recs.filter(r => r.p === 'EV battery') : [...recs.filter(r => r.p === 'Hybrid or PHEV battery'), ...recs.filter(r => r.p === 'EV battery' && /plug-in/i.test(r.ap))];
        const flagged = recs.filter(r => r.rev && (r.p === 'EV battery' || r.p === 'Hybrid or PHEV battery' || /battery|plug-in|hybrid/i.test(r.txt)));
        const withY = pool.filter(r => r.y && !r.rev); used = withY;
        if (!withY.length) { status = 'Insufficient vehicle-specific information'; lines.push('No ' + (inp.pt === 'ev' ? 'EV' : 'hybrid or plug-in hybrid') + ' battery warranty with a confirmed period is recorded.') }
        else if (withY.length > 1 || withY.some(r => r.ap && !/plug-in/i.test(r.ap)) || withY.some(r => /varies/i.test(r.cond + r.mn))) { status = 'Insufficient vehicle-specific information'; lines.push('Battery terms depend on the model: ' + withY.map(r => r.y + ' years' + (r.ap ? ' (' + r.ap + ')' : '')).join('; ') + '. Check the terms for your exact model.') }
        else if (/depend|conditional/i.test(withY[0].cond)) { const r = withY[0]; status = 'Insufficient vehicle-specific information'; lines.push('Cover of up to ' + r.y + ' years may be available, but only under conditions.', r.cond, 'Check the applicable model-specific terms.') }
        else { const r = withY[0]; let a = assess(r, range, v.mi, unit, today); const gt = a.s === 'within' ? gate(r, inp.owner) : null; const why0 = a.why; if (gt) a = gt; status = a.s === 'within' ? 'Potentially active' : a.s === 'expired' ? 'Potentially expired' : a.s === 'notransfer' ? 'Does not transfer to a later owner' : 'Insufficient vehicle-specific information'; tone = a.s === 'within' ? 'g' : a.s === 'expired' || a.s === 'notransfer' ? 'a' : ''; lines.push(gt ? why0 : '', a.why, terms(r) + (r.cap ? ', minimum ' + r.cap + ' capacity' : ''), stNote(r)) }
        if (flagged.length) lines.push('Not used, because they are waiting for a manual check: ' + flagged.map(r => r.txt).join(' | '));
      }
      add('battery', head, status, tone, lines, used);
    }
    // 4. Transferability
    {
      const tr = recs.filter(r => r.p === 'Transferability' && !r.rev), rs = recs.filter(r => r.tr === 'Restricted' && !r.rev);
      let status, tone = '', lines;
      const conf = a => a.every(r => USABLE(STATUS(r)));
      const restr = [...rs, ...tr.filter(r => r.tr !== 'Yes')];
      if (restr.length && conf(restr)) { status = 'Confirmed restrictions'; tone = 'a'; lines = restr.map(r => r.p + ': ' + (r.cond || r.txt)) }
      else if (restr.length) { status = 'Not verified'; lines = ['A restriction is recorded but its source is not confirmed: ' + restr.map(r => r.p + ': ' + (r.cond || r.txt) + ' (' + STATUS(r).toLowerCase() + ')').join('; ')] }
      else if (tr.length && conf(tr)) { status = 'Confirmed transferable'; tone = 'g'; lines = tr.map(r => (r.ap ? r.ap + ': ' : '') + r.txt) }
      else if (tr.length) { status = 'Not verified'; lines = ['Transfer to later owners is recorded, but not confirmed: ' + tr.map(r => r.txt + ' (' + STATUS(r).toLowerCase() + ')').join('; ')] }
      else { status = 'Not verified'; lines = ['Transfer terms are not recorded in this app.'] }
      add('transfer', 'Warranty transferability', status, tone, lines, [...tr, ...rs]);
    }
    return out;
  }

  /* ---------- Dataset validation (section 4B) ----------
     rows: warranty.csv parsed into arrays (first row = headers).
     dataRows: data.csv as objects (Brand, Country, Section, Detail).
     Returns {fatal, records, issues, conflicts, stats}. fatal is a message when the
     file cannot be used at all. Otherwise invalid records are quarantined (left out
     of every calculation), and records that disagree are marked Sources differ. */
  const ESSENTIAL = ['Brand', 'Country', 'Programme', 'Years', 'Mileage limit', 'Mileage unit', 'Confidence', 'Source', 'Original text'];
  const PROGRAMMES = ['Standard', 'Service-activated', 'Purchased extension', 'Extension (type not stated)', 'EV battery', 'Hybrid or PHEV battery', 'Corrosion', 'Paint', 'Roadside', 'Transferability', 'Approved used', 'Other'];
  const CONFS = ['Verified', 'Researched', 'Older source', 'Unconfirmed', 'Conflicting sources', 'Not verified', 'Sources differ'];
  const CONFLICT_PROGS = ['Standard', 'Service-activated', 'Purchased extension', 'EV battery'];
  function validateDataset(rows, dataRows) {
    const res = { fatal: null, records: [], issues: [], conflicts: [], stats: { rows: 0, valid: 0, quarantined: 0, flagged: 0 } };
    if (!Array.isArray(rows) || !rows.length) { res.fatal = 'warranty.csv is empty.'; return res }
    const h = rows[0].map(x => String(x).trim()), miss = ESSENTIAL.filter(c => !h.includes(c));
    if (miss.length) { res.fatal = 'warranty.csv is missing essential column' + (miss.length > 1 ? 's' : '') + ': ' + miss.join(', ') + '.'; return res }
    const known = new Set(), texts = new Set();
    (dataRows || []).forEach(d => { known.add(d.Brand + '|' + d.Country); texts.add(d.Brand + '|' + d.Country + '|' + d.Detail) });
    const seen = new Map();
    const issue = (n, o, problem, value, action, kind) => res.issues.push({ row: n, brand: o.Brand || '', country: o.Country || '', programme: o.Programme || '', text: o['Original text'] || o.txt || '', problem, value: value == null ? '' : String(value), action, kind: kind || 'quarantined' });
    const body = rows.slice(1); res.stats.rows = body.length;
    body.forEach((arr, i) => {
      const n = i + 2, o = {}; h.forEach((k, j) => o[k] = (arr[j] == null ? '' : String(arr[j])).trim());
      const bad = [];
      if (arr.length !== h.length) bad.push(['Row has ' + arr.length + ' fields, expected ' + h.length, arr.length, 'Check for a missing or extra comma, or an unclosed quote, and save as CSV UTF-8.']);
      if (!['Ireland', 'UK'].includes(o.Country)) bad.push(['Country must be Ireland or UK', o.Country, 'Correct the country.']);
      else if (dataRows && !known.has(o.Brand + '|' + o.Country)) bad.push(['Manufacturer is not in data.csv for this country', o.Brand, 'Correct the brand name so it matches data.csv exactly, or add the brand to data.csv.']);
      if (!PROGRAMMES.includes(o.Programme)) bad.push(['Programme is not a recognised category', o.Programme, 'Use one of: ' + PROGRAMMES.join(', ') + '.']);
      if (o.Years !== '' && !(/^\d{1,2}$/.test(o.Years) && +o.Years > 0 && +o.Years <= 30)) bad.push(['Years must be a whole number from 1 to 30, or blank', o.Years, 'Enter the period stated by the source, or leave it blank if it is not stated.']);
      if (o['Mileage limit'] !== '' && o['Mileage limit'] !== 'Unlimited' && !(/^\d+$/.test(o['Mileage limit']) && +o['Mileage limit'] > 0)) bad.push(['Mileage limit must be a positive whole number, Unlimited or blank', o['Mileage limit'], 'Remove commas and units, for example 60000.']);
      if (/^\d+$/.test(o['Mileage limit']) && !['km', 'miles'].includes(o['Mileage unit'])) bad.push(['Mileage unit must be km or miles', o['Mileage unit'], 'Enter km or miles.']);
      ['Registered from', 'Registered before'].forEach(f => { if (o[f] && !(/^\d{4}-\d{2}-\d{2}$/.test(o[f]) && +o[f].slice(5, 7) >= 1 && +o[f].slice(5, 7) <= 12 && +o[f].slice(8) >= 1 && +o[f].slice(8) <= dim(+o[f].slice(0, 4), +o[f].slice(5, 7)))) bad.push([f + ' is not a valid date', o[f], 'Use the format 2025-09-01.']) });
      if (o['Registered from'] && o['Registered before'] && o['Registered from'] >= o['Registered before']) bad.push(['Registered from is not before Registered before', o['Registered from'] + ' to ' + o['Registered before'], 'Check the date range.']);
      if (dataRows && o['Original text'] && !texts.has(o.Brand + '|' + o.Country + '|' + o['Original text'])) bad.push(['Original text no longer matches data.csv', o['Original text'], 'Rebuild warranty.csv in check.html, then re-apply any manual correction.']);
      if (!o['Original text']) bad.push(['Original text is empty', '', 'Copy the exact Detail wording from data.csv.']);
      const dk = [o.Brand, o.Country, o.Programme, o['Original text'], o.Part || '1'].join('|');
      if (seen.has(dk)) bad.push(['Duplicate of row ' + seen.get(dk), dk, 'Delete the duplicate row.']); else seen.set(dk, n);
      if (bad.length) { bad.forEach(b => issue(n, o, b[0], b[1], b[2])); res.stats.quarantined++; return }
      const r = normalize(o); r.row = n;
      if (!o.Confidence || !CONFS.includes(o.Confidence)) { r.rev = (r.rev ? r.rev + ' ' : '') + 'Confidence is missing or not recognised.'; r.yok = false; issue(n, o, 'Confidence is missing or not recognised', o.Confidence, 'Enter Verified, Researched, Older source, Unconfirmed or Conflicting sources.', 'needs review') }
      if (!o.Source) { r.f = 'Unverified source'; issue(n, o, 'Source is missing', '', 'Record where the information came from.', 'not confirmed') }
      if (r.rev && !/Confidence is missing/.test(r.rev)) { issue(n, o, 'Marked for review: ' + r.rev, o.Years, 'Check the source, fill in or correct the figure, and clear the Review cell.', 'needs review') }
      res.records.push(r);
    });
    // Contradictions: same brand, country and programme, both with figures, overlapping dates, same scope, different terms.
    const groups = {};
    res.records.forEach(r => { if (CONFLICT_PROGS.includes(r.p) && r.y && !r.rev) (groups[[r.brand, r.country, r.p, r.ap].join('|')] = groups[[r.brand, r.country, r.p, r.ap].join('|')] || []).push(r) });
    Object.values(groups).forEach(g => {
      for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
        const a = g[i], b = g[j];
        const overlap = (!a.rb || !b.rf || b.rf < a.rb) && (!b.rb || !a.rf || a.rf < b.rb);
        const differ = a.y !== b.y || (a.ml && b.ml && (String(a.ml) !== String(b.ml) || (a.ml !== 'Unlimited' && a.mu !== b.mu)));
        if (overlap && differ) {
          [a, b].forEach(r => { r.f = 'Sources differ'; r.conflict = true });
          res.conflicts.push({ brand: a.brand, country: a.country, programme: a.p, rows: [a.row, b.row], values: [a.y + ' years ' + (a.ml || ''), b.y + ' years ' + (b.ml || '')] });
          [a, b].forEach(r => issue(r.row, { Brand: r.brand, Country: r.country, Programme: r.p, txt: r.txt }, 'Contradicts row ' + (r === a ? b.row : a.row) + ' for the same programme', r.txt, 'Check both sources. Keep the right one, or add Registered from/before dates if the terms changed over time.', 'sources differ'));
        }
      }
    });
    res.stats.valid = res.records.length; res.stats.flagged = res.records.filter(r => r.rev || r.conflict).length;
    if (res.stats.rows && res.stats.valid / res.stats.rows < 0.5) res.fatal = 'Fewer than half of the rows in warranty.csv could be read (' + res.stats.valid + ' of ' + res.stats.rows + '), so the file cannot be used reliably.';
    if (!res.stats.valid && !res.fatal) res.fatal = 'warranty.csv has no usable records.';
    return res;
  }
  function reportMarkdown(v) {
    const esc = s => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
    const lines = ['# warranty.csv validation report', '', v.fatal ? '**File cannot be used: ' + v.fatal + '**' : 'Rows: ' + v.stats.rows + '. Usable: ' + v.stats.valid + '. Quarantined: ' + v.stats.quarantined + '. Usable but flagged: ' + v.stats.flagged + '. Contradictions: ' + v.conflicts.length + '.', ''];
    if (!v.issues.length) lines.push('No problems found.');
    else { lines.push('| Row | Manufacturer | Country | Programme | Result | Problem | Original value | Recommended action |', '|---|---|---|---|---|---|---|---|'); v.issues.forEach(i => lines.push('| ' + [i.row, i.brand, i.country, i.programme, i.kind, i.problem, i.value, i.action].map(esc).join(' | ') + ' |')) }
    return lines.join('\n') + '\n';
  }

  return { CMAP, OFFICIAL, USABLE, PROGRAMMES, ESSENTIAL, validateDataset, reportMarkdown, normalize, STATUS, effectiveConfidence, unverifiedSource, evaluate, validate, regRange, timeState, mileState, addYears, toIso, fromIso };
});

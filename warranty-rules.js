/* Car Brand Guide: warranty migration rules.
   Turns the descriptive warranty and benefit rows in data.csv into structured
   records (warranty.csv). Used by check.html in the browser and by
   tools/build-warranty.js in Node. No dependencies.

   Principle: a value is only filled in when the wording states it plainly.
   Anything that could be read more than one way is left blank and flagged
   in the Review column for a person to check. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WarrantyRules = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const COLS = ['Brand', 'Country', 'Programme', 'Years', 'Mileage limit', 'Mileage unit', 'Mileage note',
    'Applies to', 'Registered from', 'Registered before', 'Conditions', 'Battery min capacity', 'Transferable',
    'Cost', 'Confidence', 'Source', 'Source link', 'Source category', 'Last checked', 'Original text', 'Part', 'Review'];

  const PROGRAMMES = ['Standard', 'Service-activated', 'Purchased extension', 'Extension (type not stated)',
    'EV battery', 'Hybrid or PHEV battery', 'Corrosion', 'Paint', 'Roadside', 'Transferability',
    'Approved used', 'Other'];

  const MONTHS = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12, jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };

  function parseCSV(t) {
    t = t.replace(/^\uFEFF/, ''); const rows = []; let r = [], f = '', q = false;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++ } else q = false } else f += c }
      else if (c === '"') q = true; else if (c === ',') { r.push(f); f = '' }
      else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; r.push(f); f = ''; if (r.length > 1 || r[0] !== '') rows.push(r); r = [] }
      else f += c
    }
    if (f !== '' || r.length) { r.push(f); rows.push(r) }
    return rows;
  }
  function toObjects(rows) {
    if (!rows.length) return [];
    const h = rows[0].map(x => x.trim());
    return rows.slice(1).map((r, i) => { const o = { _row: i + 2 }; h.forEach((k, j) => o[k] = (r[j] || '').trim()); return o });
  }
  function toCSV(records) {
    const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    return '\uFEFF' + [COLS.map(q).join(',')].concat(records.map(r => COLS.map(c => q(r[c])).join(','))).join('\r\n') + '\r\n';
  }

  const n = s => +String(s).replace(/,/g, '');
  const DIST = /(\d{1,3}(?:,\d{3})+|\d+)\s*(?:-\s*)?(km|kilometres|kilometers|miles?)\b/gi;
  function distances(t) {
    return [...t.matchAll(DIST)].map(m => ({ v: n(m[1]), u: /^k/i.test(m[2]) ? 'km' : 'miles', at: m.index }));
  }
  function dateOf(s) {
    const m = s.match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
    if (!m || !MONTHS[m[2].toLowerCase()]) return '';
    return m[3] + '-' + String(MONTHS[m[2].toLowerCase()]).padStart(2, '0') + '-' + String(+m[1]).padStart(2, '0');
  }
  function sourceCategory(row, runBy) {
    const t = (row['Source type'] || '').toLowerCase();
    if (t === 'assumed') return 'No published source (assumed)';
    if (!row['Source link'] && /source not stated|supplied data update|^assumed\b/i.test(row.Source || '')) return 'Supplied data, source not stated';
    if (t === 'official or company') return runBy === 'Importer' ? 'Official importer documentation' : 'Manufacturer documentation';
    if (t === 'press or guide') return 'Independent automotive reporting';
    if (t === 'dealer or retailer') return 'Other published information';
    if (/gov|seai|revenue|dvla|ofgem/i.test(row['Source'] || '')) return 'Government documentation';
    return 'Other published information';
  }

  // Phrases that describe how mileage works within the period, not the period itself.
  const MILEAGE_PHASE = /unlimited\s+(?:mileage|km)?\s*(?:for|in)\s+(?:the\s+)?(?:first\s+)?(?:\d+\s+(?:years?|months?)|year\s+\d)|(?:third|3rd)\s+year[^.,;]*|in\s+years?\s+\d(?:\s*[–-]\s*\d)?|for\s+\d+\s+years?(?=,|\s+then)|first\s+\d+\s+(?:years?|months?)|until\s+year\s+\d/gi;
  const PAREN_ELIG = /\(([^)]*(?:taxi|commercial|self-hire|hire)[^)]*)\)/i;

  function yearsIn(t) {
    return [...t.matchAll(/(\d+)(?:\s*|-)years?\b|(\d+)\s*years?['’]/gi)].map(m => +(m[1] || m[2]));
  }
  function upTo(t) { const m = t.match(/up to (?:the )?(\d+)(?:-|\s*)years?/i); return m ? +m[1] : null }

  function base(row, runBy) {
    return {
      Brand: row.Brand, Country: row.Country, Programme: '', Years: '', 'Mileage limit': '', 'Mileage unit': '', 'Mileage note': '',
      'Applies to': '', 'Registered from': '', 'Registered before': '', Conditions: '', 'Battery min capacity': '', Transferable: '',
      Cost: '', Confidence: row.Confidence, Source: row.Source, 'Source link': row['Source link'] || '',
      'Source category': sourceCategory(row, runBy), 'Last checked': row['Last checked'], 'Original text': row.Detail, Part: '1', Review: ''
    };
  }
  const flag = (r, why) => { r.Review = r.Review ? r.Review + ' ' + why : why };

  function setMileage(r, t, opts) {
    opts = opts || {};
    if (/disagree|differ/i.test(t)) { flag(r, 'Sources disagree on the mileage limit, so it is left blank.'); return }
    let main = t.replace(PAREN_ELIG, '');
    if (/unlimited\s+(?:mileage|km)|no mileage limit/i.test(main) && !MILEAGE_PHASE.test(main)) {
      MILEAGE_PHASE.lastIndex = 0;
      const rest = distances(main);
      if (!rest.length) { r['Mileage limit'] = 'Unlimited'; return }
    }
    MILEAGE_PHASE.lastIndex = 0;
    const phase = main.match(MILEAGE_PHASE);
    const ds = distances(main);
    if (opts.afterUpTo) {
      const m = main.match(/up to (?:the )?\d+(?:-|\s*)years?\s*(?:or|\/)\s*((?:\d{1,3}(?:,\d{3})+|\d+)\s*(?:km|miles?))/i);
      if (m) { const d = distances(m[1])[0]; r['Mileage limit'] = d.v; r['Mileage unit'] = d.u; return }
      if (/no mileage limit|unlimited/i.test(main)) { r['Mileage limit'] = 'Unlimited'; return }
      return;
    }
    if (!ds.length) { if (/unlimited|no mileage limit/i.test(main)) r['Mileage limit'] = 'Unlimited'; return }
    const uniq = [...new Set(ds.map(d => d.v + d.u))];
    if (/\d\s*[–-]\s*\d{1,3},\d{3}\s*(miles|km)/i.test(main)) { r['Mileage note'] = 'Range depends on model: ' + main.match(/[\d,]+\s*[–-]\s*[\d,]+\s*(?:miles|km)/i)[0]; flag(r, 'Mileage limit varies by model.'); return }
    const d = ds[0];
    r['Mileage limit'] = d.v; r['Mileage unit'] = d.u;
    if (phase && /unlimited/i.test(main)) r['Mileage note'] = 'Unlimited mileage at first; limit applies later in the period.';
    if (uniq.length > 1) {
      const conv = ds.slice(1).every(x => x.u !== d.u && Math.abs((x.u === 'km' ? x.v / 1.609 : x.v * 1.609) - d.v) / d.v < 0.1);
      if (conv) r['Mileage note'] = (r['Mileage note'] ? r['Mileage note'] + ' ' : '') + 'Also given as ' + ds.slice(1).map(x => x.v.toLocaleString('en-GB') + ' ' + x.u).join(', ') + '.';
      else if (!/\(([^)]*)\)/.test(main) || ds.length > 2) flag(r, 'More than one mileage figure in the wording.');
      else r['Mileage note'] = (r['Mileage note'] ? r['Mileage note'] + ' ' : '') + 'Other figure in the wording: ' + ds.slice(1).map(x => x.v.toLocaleString('en-GB') + ' ' + x.u).join(', ') + '.';
    }
  }
  function capacity(r, t) { const m = t.match(/(\d{2})%\s*(?:capacity|state of health)|minimum\s+(\d{2})%|(\d{2})%\s*capacity/i) || t.match(/\((\d{2})% capacity\)/i); if (m) r['Battery min capacity'] = (m[1] || m[2] || m[3]) + '%' }
  function eligibility(r, t) {
    const p = t.match(PAREN_ELIG); if (p) r.Conditions = cap(p[1].trim());
    if (/registered from (\d{1,2} \w+ \d{4})/i.test(t)) r['Registered from'] = dateOf(t.match(/registered from (\d{1,2} \w+ \d{4})/i)[1]);
    if (/registered before (\d{1,2} \w+ \d{4})/i.test(t)) r['Registered before'] = dateOf(t.match(/registered before (\d{1,2} \w+ \d{4})/i)[1]);
    if (/\(from (\d{1,2} \w+ \d{4})\)/i.test(t)) addCond(r, 'Applies from ' + t.match(/\(from (\d{1,2} \w+ \d{4})\)/i)[1] + ' (the wording does not say whether this is the order or registration date).');
    if (/bought from (\d{1,2} \w+ \d{4})/i.test(t)) addCond(r, 'Cars bought from ' + t.match(/bought from (\d{1,2} \w+ \d{4})/i)[1] + '.');
    if (/servicing to the prescribed schedule is required/i.test(t)) addCond(r, 'Servicing to the prescribed schedule is required.');
    if (/first owner/i.test(t)) { r.Transferable = 'Restricted'; addCond(r, 'First owner only.') }
  }
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const addCond = (r, s) => { r.Conditions = r.Conditions ? r.Conditions + ' ' + s : s };
  function appliesTo(r, t) {
    const m = t.match(/\(((?:Leaf|[A-Z][\w-]*(?: [A-Za-z][\w-]*)?))\)/) ;
    if (m && !/^(as|UK|EV|PHEV)\b/.test(m[1]) && !/\d/.test(m[1])) r['Applies to'] = m[1];
    if (/^e Vitara/i.test(t)) r['Applies to'] = 'e Vitara';
    if (/selected models/i.test(t)) r['Applies to'] = 'Selected models';
    if (/latest all-electric models only/i.test(t)) r['Applies to'] = 'Latest all-electric models only';
    if (/^Outlander plug-in hybrid/i.test(t)) r['Applies to'] = 'Outlander plug-in hybrid';
    if (/^Passenger vehicles/i.test(t)) r['Applies to'] = 'Passenger vehicles';
    if (/passenger cars/i.test(t)) r['Applies to'] = 'Passenger cars';
    if (/engine and drivetrain/i.test(t)) addCond(r, 'Engine and drivetrain only.');
    if (/^ev and phev battery/i.test(t) || /electric and plug-in hybrid/i.test(t)) r['Applies to'] = 'Electric and plug-in hybrid models';
    if (/^Battery, BMS and driveline/i.test(t)) r['Applies to'] = 'Battery, battery management system and driveline';
  }
  function sentences(t) {
    return t.replace(/\.\s+(?=[A-Z])/g, '.\u0001').split('\u0001').map(s => s.trim()).filter(Boolean);
  }
  const SA = /servic|relax|renew/i;

  function classify(row) {
    const S = row.Section, C = row.Category, t = row.Detail;
    if (S === 'Warranty') {
      if (C === 'Standard') return 'Standard';
      if (C === 'Battery') {
        if (/components/i.test(t)) return 'Other';
        if (/^(phev|hybrid|plug-in hybrid)\b/i.test(t)) return 'Hybrid or PHEV battery';
        return 'EV battery';
      }
      if (C === 'Corrosion') return 'Corrosion';
      if (C === 'Paint') return 'Paint';
      if (C === 'Extended') return /battery/i.test(t) ? 'Hybrid or PHEV battery' : 'EXT';
      if (/passes to later owners|transfer/i.test(t)) return 'Transferability';
      if (/^registered (before|from)/i.test(t)) return 'Standard';
      if (/hybrid components.*battery/i.test(t)) return 'Hybrid or PHEV battery';
      return 'Other';
    }
    if (S === 'Benefit') {
      if (C === 'Roadside') return 'Roadside';
      if (/transfer|change of owner|stays with the vehicle|follows the car|later owners/i.test(t)) return 'Transferability';
      if (C === 'Servicing') {
        if (/battery/i.test(t)) return 'Hybrid or PHEV battery';
        if (/relax|each service|service activated/i.test(t)) return 'Service-activated';
        return null;
      }
      if (/extended warranty/i.test(t)) return 'EXT';
      if (/corrosion/i.test(t)) return 'Corrosion';
      return null;
    }
    return null;
  }

  function fromRow(row, runBy) {
    const kind = classify(row); if (!kind) return [];
    const t = row.Detail, out = [];
    const mk = (prog, text, part) => { const r = base(row, runBy); r.Programme = prog; r.Part = String(part || 1); return r };

    if (kind === 'Standard') {
      const r = mk('Standard'); r.Cost = 'Included';
      let main = t.replace(/\((earlier cars:[^)]*)\)/i, '');
      const earlier = t.match(/\(earlier cars:\s*([^)]*)\)/i);
      let scan = main.replace(PAREN_ELIG, ''); MILEAGE_PHASE.lastIndex = 0; scan = scan.replace(MILEAGE_PHASE, ' ');
      const ys = yearsIn(scan);
      if (ys.length) r.Years = ys[0];
      else { const m = scan.match(/(\d+)-year/); if (m) r.Years = +m[1] }
      if (new Set(ys).size > 1) { r.Years = ''; flag(r, 'The wording gives more than one period (for example a manufacturer warranty plus extra years), so the standard period needs a person to decide.') }
      setMileage(r, main); eligibility(r, t); appliesTo(r, t);
      if (/^registered before/i.test(t)) { r.Programme = 'Standard' }
      if (/disagree|differ/i.test(t)) r.Confidence = row.Confidence;
      out.push(r);
      if (earlier) {
        const e = mk('Standard', earlier[1], 2); e.Cost = 'Included';
        const ey = yearsIn(earlier[1]); if (ey.length) e.Years = ey[0]; setMileage(e, earlier[1]);
        if (r['Registered from']) e['Registered before'] = r['Registered from'];
        out.push(e);
      }
      if (/including the ev battery/i.test(t)) {
        const b = mk('EV battery', t, 3); b.Years = r.Years; b['Mileage limit'] = r['Mileage limit']; b['Mileage unit'] = r['Mileage unit'];
        b.Conditions = 'Included in the standard warranty.'; b.Cost = 'Included'; out.push(b);
      }
      return out;
    }

    if (kind === 'EXT' || kind === 'EV battery' || kind === 'Hybrid or PHEV battery' && row.Section === 'Warranty' && row.Category === 'Battery') {
      const parts = kind === 'EV battery' && /;\s*[A-Z]/.test(t) && /^[^:]+:\s*[A-Z]/.test(t)
        ? splitModels(t) : sentences(t);
      parts.forEach((s, i) => {
        if (!/\d+\s*-?\s*years?|\d+-year/i.test(s)) return;
        let prog = kind;
        if (kind === 'EXT') prog = /\bpaid\b|purchase/i.test(s) ? 'Purchased extension' : SA.test(s) ? 'Service-activated' : 'Extension (type not stated)';
        if (kind === 'EV battery' && /^plug-in hybrids?:/i.test(s)) prog = 'Hybrid or PHEV battery';
        const unnamed = /^plug-in hybrids?:/i.test(s) && !/battery/i.test(s);
        const r = mk(prog, s, i + 1);
        const u = upTo(s); const ys = yearsIn(s.replace(/\(.*?\)/g, ''));
        r.Years = u != null ? u : (ys[0] != null ? ys[0] : '');
        if (prog === 'Service-activated' || prog === 'Purchased extension' || prog === 'Extension (type not stated)') {
          setMileage(r, s, { afterUpTo: u != null }); if (u == null) setMileage(r, s);
        } else setMileage(r, s.replace(/\((?:\d[\d,]*\s*(?:miles|km))\)/g, ''));
        capacity(r, s); if (!r['Battery min capacity']) capacity(r, t); eligibility(r, s); appliesTo(r, s);
        if (prog === 'Service-activated') { r.Cost = 'Free with servicing'; addCond(r, 'Depends on servicing at an authorised dealer.') }
        if (prog === 'Purchased extension') r.Cost = 'Optional purchase';
        if (prog === 'Extension (type not stated)') { r.Cost = 'Not stated'; flag(r, 'The wording does not say whether this extension is service-activated, included or paid for.') }
        if (/conditional on annual ev health checks/i.test(s)) addCond(r, 'Conditional on annual EV health checks.');
        if (/^Battery and drive unit/i.test(s)) r['Applies to'] = 'Battery and drive unit';
        if (/\(([\d,]+\s*km) on ([^)]+)\)/i.test(s)) { const m = s.match(/\(([\d,]+\s*km) on ([^)]+)\)/i); r['Mileage note'] = m[1] + ' on ' + m[2] + '.' }
        if (/\bmodel\b|depending on model/i.test(s) && !r['Applies to']) addCond(r, 'Varies by model.');
        if (unnamed) flag(r, 'Needs review: the wording gives a plug-in hybrid period without saying which parts it covers, so it is not confirmed as battery cover.');
        if (kind === 'EV battery' && !r['Mileage limit'] && !r.Review && !/varies/i.test(r['Mileage note'])) r['Mileage note'] = r['Mileage note'] || 'No mileage limit stated.';
        out.push(r);
      });
      if (!out.length) { const r = mk(kind === 'EXT' ? 'Extension (type not stated)' : kind); flag(r, 'No period found in the wording.'); out.push(r) }
      return out;
    }

    const r = mk(kind);
    if (kind === 'Service-activated') {
      r.Cost = 'Free with servicing'; r.Years = upTo(t) != null ? upTo(t) : '';
      setMileage(r, t, { afterUpTo: true });
      if (!r.Years) r.Conditions = t;
      else addCond(r, 'Depends on servicing at an authorised dealer.');
      if (/applies to used cars/i.test(t)) addCond(r, 'Also applies to used cars.');
    } else if (kind === 'Hybrid or PHEV battery') {
      r.Years = upTo(t) != null ? upTo(t) : (yearsIn(t)[0] || ''); setMileage(r, t, { afterUpTo: upTo(t) != null }); if (!r['Mileage limit']) setMileage(r, t);
      if (/serviced|health check/i.test(t)) { addCond(r, /health check/i.test(t) ? 'Depends on a Hybrid Health Check.' : 'Depends on servicing in the dealer network.'); r.Cost = 'Free with servicing' }
      if (/hybrid components/i.test(t)) r['Applies to'] = 'All hybrid components, including the hybrid battery';
      if (/can extend to/i.test(t)) { r.Years = (t.match(/extend to (\d+) years/i) || [])[1] || r.Years; flag(r, 'Gives the extended maximum but not the base battery period.') }
    } else if (kind === 'Roadside') {
      const ys = yearsIn(t); const one = /\b1 year\b/i.test(t);
      r.Years = ys[0] != null ? ys[0] : one ? 1 : '';
      if (/warranty period/i.test(t)) r.Conditions = 'For the warranty period.';
      if (/renew/i.test(t)) addCond(r, 'Renewed through authorised servicing.');
      if (/current offers/i.test(t)) flag(r, 'Linked to current offers, so it may not be a standing benefit.');
      setMileage(r, t);
    } else if (kind === 'Transferability') {
      r.Transferable = 'Yes';
      if (/service activated/i.test(t)) r['Applies to'] = 'Service-activated warranty';
      r.Conditions = t;
    } else if (kind === 'Corrosion' || kind === 'Paint') {
      const ys = yearsIn(t); r.Years = ys[0] != null ? ys[0] : (t.match(/(\d+)-year/) || [])[1] || '';
      if (/6 to 12 years/i.test(t)) { r.Years = ''; r.Conditions = 'Depends on model (6 to 12 years).'; flag(r, 'Period varies by model.') }
      if (/\(UK guide\)/i.test(t)) flag(r, 'Source is a UK guide for an Irish entry.');
      setMileage(r, t);
    } else if (kind === 'EXT') {
      r.Programme = 'Extension (type not stated)'; r.Years = upTo(t) || ''; r.Cost = /optional/i.test(t) ? 'Optional' : 'Not stated';
      flag(r, 'The wording does not say whether this extension is paid for or service-activated.');
    } else {
      const ys = yearsIn(t); r.Years = ys[0] != null ? ys[0] : '';
      setMileage(r, t);
      if (/^plug-in hybrids?:/i.test(t)) { r['Applies to'] = 'Plug-in hybrids'; flag(r, 'Needs review: the wording gives a plug-in hybrid period without saying which parts it covers, so it is not confirmed as battery cover.') }
      if (/components/i.test(t)) { appliesTo(r, t); flag(r, 'Covers battery-electric components, not clearly the battery itself.') }
      if (/powertrain/i.test(t)) r['Applies to'] = 'Hybrid and electric powertrain';
    }
    return [r];
  }
  function splitModels(t) {
    const body = t.replace(/^[^:]+:\s*/, '');
    return body.split(/;\s*/).map(s => {
      const m = s.match(/^(.*?)\s+(up to\s+)?(\d+\s*years.*)$/i);
      return m ? m[3].replace(/\.$/, '') + ' (' + m[1] + ').' : s;
    });
  }

  /* Build all structured records from data.csv rows.
     existing: rows already in warranty.csv. A row whose Original text and Part
     still match is kept exactly as it is, so manual corrections survive. */
  function build(dataRows, existing) {
    existing = existing || [];
    const runBy = {}; dataRows.forEach(r => { if (r.Section === 'Run by') runBy[r.Brand + '|' + r.Country] = r.Detail });
    const keep = new Map(existing.map(r => [[r.Brand, r.Country, r['Original text'], r.Part || '1', r.Programme].join('|'), r]));
    const keepByText = new Map(); existing.forEach(r => { const k = [r.Brand, r.Country, r['Original text']].join('|'); (keepByText.get(k) || keepByText.set(k, []).get(k)).push(r) });
    const out = [], fresh = [], used = new Set();
    dataRows.forEach(row => {
      if (row.Section !== 'Warranty' && row.Section !== 'Benefit') return;
      const k = [row.Brand, row.Country, row.Detail].join('|');
      if (keepByText.has(k)) {
        keepByText.get(k).forEach(r => { const c = Object.assign({}, r); delete c._row; c.Confidence = row.Confidence; c.Source = row.Source; c['Source link'] = row['Source link'] || ''; c['Last checked'] = row['Last checked']; c['Source category'] = sourceCategory(row, runBy[row.Brand + '|' + row.Country]); out.push(c) });
        used.add(k); return;
      }
      fromRow(row, runBy[row.Brand + '|' + row.Country]).forEach(r => { out.push(r); fresh.push(r) });
    });
    const dropped = existing.filter(r => !used.has([r.Brand, r.Country, r['Original text']].join('|')));
    // Brand-level checks
    const by = {}; out.forEach(r => { (by[r.Brand + '|' + r.Country] = by[r.Brand + '|' + r.Country] || []).push(r) });
    const notes = [];
    Object.keys(runBy).forEach(k => {
      const rs = by[k] || [], st = rs.filter(r => r.Programme === 'Standard');
      const [b, c] = k.split('|');
      if (!rs.length) return;
      if (!st.length) notes.push(b + ' (' + c + '): no standard warranty found.');
      const undated = st.filter(r => !r['Registered from'] && !r['Registered before']);
      if (undated.length > 1) notes.push(b + ' (' + c + '): ' + undated.length + ' standard warranty records with no registration dates to tell them apart.');
    });
    out.sort((a, b) => a.Brand.localeCompare(b.Brand) || a.Country.localeCompare(b.Country) || PROGRAMMES.indexOf(a.Programme) - PROGRAMMES.indexOf(b.Programme));
    return { records: out, added: fresh, dropped, notes };
  }

  function validate(records) {
    const E = [], W = [];
    records.forEach((r, i) => {
      const lab = 'warranty.csv row ' + (i + 2) + ' (' + r.Brand + ', ' + r.Country + ', ' + r.Programme + ')';
      if (!PROGRAMMES.includes(r.Programme)) E.push(lab + ': programme "' + r.Programme + '" is not recognised');
      if (r.Years !== '' && !(/^\d{1,2}$/.test(String(r.Years)) && +r.Years > 0 && +r.Years <= 30)) E.push(lab + ': years must be a whole number from 1 to 30, or blank');
      const m = String(r['Mileage limit']);
      if (m && m !== 'Unlimited' && !(/^\d+$/.test(m) && +m > 0)) E.push(lab + ': mileage limit must be a number, Unlimited or blank');
      if (m && m !== 'Unlimited' && !['km', 'miles'].includes(r['Mileage unit'])) E.push(lab + ': mileage unit must be km or miles');
      ['Registered from', 'Registered before', 'Last checked'].forEach(f => { if (r[f] && !/^\d{4}-\d{2}-\d{2}$/.test(r[f])) E.push(lab + ': ' + f.toLowerCase() + ' must look like 2025-09-01') });
      if (r['Source link'] && !/^https:\/\/\S+$/.test(r['Source link'])) E.push(lab + ': source link must start with https://');
      if (r.Transferable && !['Yes', 'Restricted', 'No'].includes(r.Transferable)) E.push(lab + ': transferable must be Yes, Restricted, No or blank');
      if (r.Review) W.push(lab + ': needs review. ' + r.Review);
    });
    return { E, W };
  }

  return { COLS, PROGRAMMES, parseCSV, toObjects, toCSV, build, validate, fromRow };
});

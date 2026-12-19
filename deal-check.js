/* Deal Check calculations (Car Brand Guide by Mark Robbins).
   Pure maths, no page code, so it can be tested with Node (tests/run-tests.js).

   Basis: both cars are valued at TRADE-IN value from the same valuation site,
   so the gap between the dealer's asking price and the trade-in value of the car
   you want is the dealer's gross margin. From that come VAT on the margin
   (margin scheme), preparation, the warranty the dealer includes, and the
   dealer's own margin, set as a percentage of the sale price with a small minimum. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DealCheck = factory();
})(this, function () {
  'use strict';

  // Standard VAT rates. Most used cars are sold under the margin scheme,
  // where VAT is due only on the dealer's margin: rate / (1 + rate) of it.
  const VAT = { uk: 0.20, ie: 0.23 };

  // Starting assumptions, all editable in the app for each deal.
  // Warranty costs per brand come from dealer-costs.csv; the tier figures
  // below are only used if that file cannot be loaded or a brand is missing.
  const DEFAULTS = {
    uk: { prep: 600, floor: 300, independent: 150, tiers: { Mainstream: 400, Premium: 700, Performance: 1100 } },
    ie: { prep: 700, floor: 350, independent: 175, tiers: { Mainstream: 450, Premium: 800, Performance: 1250 } }
  };
  const MARGIN_PCT = 0.05;

  const vatOnMargin = (gross, rate) => gross > 0 ? gross * rate / (1 + rate) : 0;

  /* The lowest price at which the dealer still keeps its minimum margin after
     VAT on the margin and its costs:
       (price - trade) / (1 + rate) - costs >= max(pct * price, floor)  */
  function lowestPrice(o) {
    const k = 1 / (1 + o.rate);
    const byPct = o.pct < k ? (k * o.trade + o.costs) / (k - o.pct) : Infinity;
    const byFloor = o.trade + (o.costs + o.floor) / k;
    return Math.max(byPct, byFloor);
  }

  /* i: { country, yours, trade, asking, offer (NaN if none), prep, warranty, pct, floor } */
  function calc(i) {
    const rate = VAT[i.country];
    const costs = i.prep + i.warranty;
    const gross = i.asking - i.trade;
    const vat = vatOnMargin(gross, rate);
    const net = gross - vat - costs;
    const lowest = lowestPrice({ trade: i.trade, costs, pct: i.pct, floor: i.floor, rate });
    const hasRoom = lowest < i.asking;
    const opening = Math.min(lowest, i.asking);
    const target = hasRoom ? (lowest + i.asking) / 2 : i.asking;
    const offerGiven = Number.isFinite(i.offer);
    const offer = offerGiven ? i.offer : i.yours;
    const fairChange = target - i.yours;
    const dealerChange = i.asking - offer;
    return {
      rate, costs, gross, grossPct: gross / i.asking, vat, net, netPct: net / i.asking,
      lowest, hasRoom, room: Math.max(0, i.asking - lowest), opening, target,
      minMargin: Math.max(i.pct * lowest, i.floor),
      swapGap: i.trade - i.yours, offerGiven, offer,
      fairChange, dealerChange, changeGap: dealerChange - fairChange
    };
  }

  return { VAT, DEFAULTS, MARGIN_PCT, vatOnMargin, lowestPrice, calc };
});

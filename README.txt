Car Brand Guide by Mark Robbins

Files: index.html (the app), data.csv (ALL the brand information shown in the app),
warranty.csv (structured warranty figures built from data.csv), schemes.csv,
dealer-costs.csv (Deal Check warranty-cost estimates per brand), deal-check.js (Deal Check maths),
help.html, sw.js, manifest.webmanifest and the icon PNG files.
check.html, warranty-rules.js and the tools and tests folders are maintenance tools.
warranty-checker.js holds the Warranty Checker logic and the warranty.csv validation used by the app.

To update the information: edit data.csv (Excel, Numbers or Google Sheets),
save it as CSV UTF-8, then open check.html, choose data.csv and your current
warranty.csv, fix any errors, and download the rebuilt warranty.csv.
Upload both files to GitHub with the same names, and bump the cache name in sw.js.

warranty.csv
- One row per warranty programme: Standard, Service-activated, Purchased
  extension, Extension (type not stated), EV battery, Hybrid or PHEV battery,
  Corrosion, Paint, Roadside, Transferability or Other.
- Figures are only filled in when the wording in data.csv states them plainly.
  Rows with text in the Review column need a person to check them.
- To correct a row, edit it in warranty.csv and clear the Review cell. Keep the
  Original text unchanged: check.html keeps your corrected rows as long as the
  same wording is still in data.csv.

Powertrain (optional section in data.csv)
- A row with Section "Powertrain" lists the types a brand sells in that country,
  separated by semicolons: Petrol; Diesel; Hybrid; Plug-in hybrid; Battery electric.
- Only rows with Confidence Verified or Researched are used. Help me choose
  uses them to filter by type of car. Brands without a row stay on the list,
  marked "range not verified".

Checks and reports
- The app validates warranty.csv every time it loads. Unreadable records are left
  out, contradictory records are marked Sources differ, and if the file cannot be
  used the app says so and switches off warranty figures. It never falls back to
  reading figures from the wording. Problems are logged in the browser console.
- check.html shows the same validation and can download a validation report.
- With Node installed: node tests/run-tests.js runs the automated tests, and
  node tools/verification-report.js writes VERIFICATION-REPORT.md (records needing
  manual verification, and rows labelled Verified with no identifiable source).

Status (optional section in data.csv)
- A row with Section "Status" and Detail "Aftersales only" marks a brand that sells
  no new cars in that country. It is labelled in the app and left out of Help me choose.

Deal Check (Used car > Deal Check)
- Both cars are valued at trade-in value from the same valuation site. The dealer's
  gross margin is the asking price minus the trade-in value of the car you want.
- VAT on the margin (margin scheme): UK 20%, Ireland 23%. Preparation: £600 / €700.
  Dealer minimum margin: 5% of the price, at least £300 / €350. All are set in
  deal-check.js (DEFAULTS) and can be changed in the app for each deal.
- Approved-used warranty cost per brand and country is in dealer-costs.csv
  (Mainstream £400 / €450, Premium £700 / €800, Performance £1,100 / €1,250).
  Edit the figure for any brand there. Independent dealers use £150 / €175.
- Backup of the app before this change: GitHub branch backup-v45-before-deal-check.

Confirmed and reported (from v48)
- A fact counts as Confirmed only when its Source type is "Official or company"
  (or the warranty.csv Source category is manufacturer or official importer
  documentation) AND it has a Source link. Other researched facts show as
  Reported: they are still used in rankings and comparisons, but are not counted
  as confirmed. To confirm a fact, add the official page in the Source link column.
- VERIFICATION-REPORT.md section 4 lists what is still only reported.
- Source links are checked every Monday by GitHub Actions
  (.github/workflows/check-links.yml); results go in LINK-REPORT.md.
  Run it by hand with: node tools/check-links.js
  The same weekly run also checks that each brand website, approved-used and
  offers link still loads and really is that brand's site.

Automatic fact checking (from v56)
- Every Monday the same workflow also runs tools/check-facts.js. For every fact
  with an official source link it fetches the page and checks that the fact's
  key figures (for example 150,000 or 12) still appear there. It also records a
  fingerprint of each page (tools/source-state.json) and lists pages that have
  changed since the week before. Results go in FACT-CHECK.md:
    - "Figures not found": re-check these facts first.
    - "Changed pages": the brand changed its page; the facts may still be right.
    - "Could not be read": pages built by script or blocking robots; these
      need a person (or the monthly Claude check) to look.
- A monthly scheduled Claude task reads FACT-CHECK.md and LINK-REPORT.md,
  re-checks flagged facts against official pages, updates the data and change
  log, and publishes. Anything it cannot confirm is left as Reported and listed
  for a person.
- Brand pages have a "Report an error" link that opens a GitHub issue.

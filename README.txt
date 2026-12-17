Car Brand Guide by Mark Robbins

Files: index.html (the app), data.csv (ALL the information shown in the app),
warranty.csv (structured warranty figures built from data.csv), schemes.csv,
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

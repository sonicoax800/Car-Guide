Car Brand Guide by Mark Robbins

Files: index.html (the app), data.csv (ALL the information shown in the app),
warranty.csv (structured warranty figures built from data.csv), schemes.csv,
help.html, sw.js, manifest.webmanifest and the icon PNG files.
check.html and warranty-rules.js are maintenance tools.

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

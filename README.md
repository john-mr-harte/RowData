# RowData

A phone-friendly app for rowing results and prognostics:

- **Records**: fastest, average and slowest winning times (with progs) for any class and level at each competition, and the results for every year. The Met's two days are kept separate.
- **VIIIs**: up to six eights compared through a season against the champs target progs, with results, line-ups, changes between races, rower histories and a ranking for each race.
- **Builder**: put a crew together from the Rowing Ireland points list and see its points, the lowest level it can enter and the points to spare. The limits work out at 250 points a rower for Club and 700 for Inter.
- **Clubs**: every result for one club across all competitions, by competition, year and class.
- **Calc**: time or split to prog, target prog to time, and training speeds at each stroke rate.
- **More**: training sessions, benchmark prog times, and what data is loaded.

It is a static web app (plain HTML, CSS and JavaScript modules, no build step) that reads JSON files from `data/`. It can be hosted free on GitHub Pages, installs on a phone's home screen, and works offline with the last data it loaded.

## Project layout

```
index.html              page structure
css/app.css             styles
js/app.js               entry point: tabs, loading, service worker
js/data.js              loads data/ and keeps an offline copy
js/format.js            pure helpers (times, dates, prog); unit tested
js/rules.js             points limits and the rate/speed model; unit tested
js/clubs.js             merges the different spellings of each club; unit tested
js/chart.js             the VIIIs season chart
js/dom.js               DOM and saved-choice helpers
js/views/*.js           one file per tab
sw.js                   offline support
manifest.webmanifest    name, icon and colours for "Add to Home Screen"
icons/                  app icons (made by tools/generate_icons.py from reference/)
data/                   the data the app reads (generated, do not edit by hand)
  index.json            list of data files and the date they were made
  import.json           validation report from the last import
  bench.json            benchmark 2k times (RI, WR, U23) and championship target progs
  progs.json            training sessions
  lineups.json          who sat where in each VIII race
  points.json           rower points lists and the points limits
  results/*.json        one file per event per year
  heads/*.json          one file per season of VIII races
tools/update_data.py    rebuilds data/ from the progs workbook
tools/config.json       VIII race events to leave out, two-day regattas, and the head-race benchmark class
scripts/                local server and Android packaging helpers
tests/                  importer and app tests
android/                Capacitor Android project
```

To add a tab: create `js/views/<name>.js` with `init()` and `update()`, list it in `VIEWS` in `js/app.js`, add its section and button to `index.html`, and add the file to `SHELL` in `sw.js` (a test checks this).

## Publishing

On GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch**, branch `main`, folder `/ (root)`, **Save**. After a minute or so the app is live at `https://john-mr-harte.github.io/RowData/`.

## Updating the data

Whenever you add results to the workbook:

```bash
python -m pip install -r requirements.txt
python tools/update_data.py path/to/JHarte-Progs.xlsm
git add data
git commit -m "Add Dublin Head results"
git push
```

It finds each table by its header row and reads columns by name, so columns can move and sheets can grow. If a table or column heading it needs is missing, it stops and leaves `data/` unchanged. It reads:

| Sheet | What it takes | Becomes |
|---|---|---|
| Irish Event Data | every result | `data/results/irl-*.json` |
| British Event Data | every result | `data/results/brit-*.json` |
| VIII Races | season, date, event, VIII, level, distance, time | `data/heads/<season>.json` |
| VIII Seats | crew, seat, rower, club, sweep points | `data/lineups.json` |
| Rower Points, MasterData (points limits) | scull and sweep points for each list | `data/points.json` |
| Progs | session, crew names, rate, distance, time, prog, rate-adjusted prog | `data/progs.json` |
| MasterData | benchmark times and race rates | `data/bench.json` |
| Irish Event Data (Championships Averages) | BM8+ winning averages, used as target progs | `data/bench.json` |

Seasons come from the workbook's own Season column. After an import, check the printed warnings: exact duplicate rows and rows with no level, no class, or neither a time nor a position are listed in `data/import.json`. Placings published without a time are shown, but never count towards records or averages.

To add a competition, add its rows to `BritEvent` or `IreEvent`. Use `Head` in the Final column for a head race. If it is a regatta where each day is a separate competition, add its name to `two_day_events` in `tools/config.json`. If a club shows up twice in the Clubs tab, add the odd spelling to `js/clubs.js`.

The workbook itself is not committed (see `.gitignore`).

**Leaving events out:** VIII races whose event is listed under `exclude_head_events` in `tools/config.json` are not exported. It starts with `"Pieces"` (training pieces, not races).

Phones pick up new data the next time the app is opened with a connection. Result JSON is loaded on demand, and indexed data remains available offline. A change to the app itself can take one extra open to appear, because the old version is served from the offline cache first; bump `CACHE` in `sw.js` when you change the app so old copies are cleared.

## Installing on a phone

Open the link, then:

- **iPhone (Safari):** Share → Add to Home Screen.
- **Android (Chrome):** menu ⋮ → Add to Home screen / Install app.

It then opens full-screen with its own icon, like any other app.

### Download the Android APK

The repository includes a direct-install APK at:

- [RowData.apk](./releases/RowData.apk)

On Android, open the repository or downloaded APK, allow installation from browser/file-manager downloads if prompted, and select **Install**. For a Play Store release, generate a signed release AAB in Android Studio.

### Rebuilding the APK

```bash
npm run android:build                      # test, build and check releases/RowData.apk
npm run android:build -- --import-data     # read JHarte-Progs.xlsm into data/ first
npm run android:build -- --install         # then install it on a phone connected by USB
```

This needs Node, JDK 21 and the Android SDK (Android Studio includes the SDK). The APK carries its own copy of `data/`, so rebuild it after a data update; it does not fetch new results from GitHub as the web app does.

The APK is signed with this PC's debug key, `~/.android/debug.keystore`. Keep a copy of that file: an APK built with a different key will not install over the old one until the old app is uninstalled.

## How prog is worked out

`prog = benchmark 2k time ÷ (time ÷ distance × 2000)`

Race results use the Rowing Ireland time for the crew's class (for example BM8+ for a club or inter eight). Head results use the BM8+ time for every crew, as the workbook does; the dotted target lines are the average winning BM8+ progs at the Irish Championships, from the workbook.

## Testing locally

```bash
npm start
```

then open http://localhost:8000. Use this rather than `python -m http.server`, which on some Windows PCs serves `.js` files with the wrong type so the app does not start.

Run all the tests (importer and app; GitHub runs them on every push):

```bash
npm test
```

## Later: app stores

The Android app already wraps this code with [Capacitor](https://capacitorjs.com/), which can also build an iOS app. The data is packed into the app, so new results need a new release unless the app is changed to fetch them. Apple usually rejects apps that are just a website in a wrapper (App Review guideline 4.2), so an iOS store version would need more native features than this.

## Licence

Copyright (c) 2026 John Harte. All rights reserved. You may use the published app for personal, non-commercial purposes, but not copy, modify, redistribute or sell the code or data without written permission. See [LICENSE](./LICENSE).

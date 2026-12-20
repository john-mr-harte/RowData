# RowData

A phone-friendly app for rowing results and prognostics:

- **Records**: fastest, average and slowest winning times (with progs) for any class and level at the Irish Championships, BUCS and HWR, and every A final by year.
- **VIIIs**: an eight's head-race progs through the season against previous seasons, against the champs target progs, and against another crew. Plus a ranking by prog for any head race.
- **Prog times**: raw 2k benchmark times and splits for Rowing Ireland, world records and U23 classes.
- **Calc**: time or split to prog, split, 2k equivalent and speed; target prog to the time and split needed.

It is a static web app (plain HTML, CSS and JavaScript modules, no build step) that reads JSON files from `data/`. It can be hosted free on GitHub Pages, installs on a phone's home screen, and works offline with the last data it loaded.

## Project layout

```
index.html              page structure
css/app.css             styles
js/app.js               entry point: tabs, loading, service worker
js/data.js              loads data/ and keeps an offline copy
js/format.js            pure helpers (times, dates, prog); unit tested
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
  results/*.json        one file per event per year
  heads/*.json          one file per season of VIII races
tools/update_data.py    rebuilds data/ from the progs workbook
tools/config.json       VIII race events to leave out, and the head-race benchmark class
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
| Progs | session, rate, distance, time, prog, rate-adjusted prog | `data/progs.json` |
| MasterData | benchmark times and race rates | `data/bench.json` |
| Irish Event Data (Championships Averages) | BM8+ winning averages, used as target progs | `data/bench.json` |

Seasons come from the workbook's own Season column. After an import, check the printed warnings: exact duplicate rows and rows with no level, class or time are listed in `data/import.json`.

The workbook itself is not committed (see `.gitignore`).

**Leaving events out:** VIII races whose event is listed under `exclude_head_events` in `tools/config.json` are not exported. It starts with `"Pieces"` (training pieces, not races).

Phones pick up new data the next time the app is opened with a connection. Result JSON is loaded on demand, and indexed data remains available offline. A change to the app itself can take one extra open to appear, because the old version is served from the offline cache first; bump `CACHE` in `sw.js` when you change the app so old copies are cleared.

## Installing on a phone

Open the link, then:

- **iPhone (Safari):** Share → Add to Home Screen.
- **Android (Chrome):** menu ⋮ → Add to Home screen / Install app.

It then opens full-screen with its own icon, like any other app.

### Download the Android APK

The repository includes a direct-install debug APK at:

- [RowData.apk](./releases/RowData.apk)

On Android, open the repository or downloaded APK, allow installation from browser/file-manager downloads if prompted, and select **Install**. For a Play Store release, generate a signed release AAB in Android Studio.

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

The same code can be wrapped with [Capacitor](https://capacitorjs.com/) to build Android and iOS apps. The data would still update from this repository without a store release. Apple usually rejects apps that are just a website in a wrapper (App Review guideline 4.2), so an iOS store version would need more native features than this.

## Licence

No licence is included yet, which means others may use the app but not copy or reuse the code. If you want others to be able to contribute or reuse it, add a `LICENSE` file (MIT is the usual choice for small projects).

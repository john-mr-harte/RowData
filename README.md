# Rowing progs

A phone-friendly app for rowing results and prognostics:

- **Records**: fastest, average and slowest winning times (with progs) for any class and level at the Irish Championships, BUCS and HWR, and every A final by year.
- **VIIIs**: an eight's head-race progs through the season against previous seasons, against the champs target progs, and against another crew. Plus a ranking by prog for any head race.
- **Prog times**: raw 2k benchmark times and splits for Rowing Ireland, world records and U23 classes.
- **Calc**: time or split to prog, split, 2k equivalent and speed; target prog to the time and split needed.

It is a static web app (plain HTML and JavaScript, no build step) that reads JSON files from `data/`. It runs on GitHub Pages for free, installs on a phone's home screen, and works offline with the last data it loaded.

## Project layout

```
index.html              the app
manifest.webmanifest    name, icon and colours for "Add to Home Screen"
sw.js                   offline support
icons/                  app icons
data/                   the data the app reads (generated, do not edit by hand)
  index.json            list of data files and the date they were made
  bench.json            benchmark 2k times (RI, WR, U23) and head-race target progs
  results/*.json        one file per event per year
  heads/*.json          one file per season of head-race results
  crews/*.json          crew-register summaries (no athlete names)
  progs.json            training and rate-adjusted prog sessions (no athlete names)
tools/update_data.py    rebuilds data/ from the progs workbook
tools/config.json       head-race events to keep private, target progs, head-race benchmark class
```

## First-time setup

1. Create a new repository on GitHub, for example `rowing-progs`. Public is needed for free GitHub Pages.
2. Put these files in it. From a terminal in this folder:
   ```bash
   git init
   git add .
   git commit -m "First version"
   git branch -M main
   git remote add origin https://github.com/<your-username>/rowing-progs.git
   git push -u origin main
   ```
3. On GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch**, branch `main`, folder `/ (root)`, **Save**.
4. After a minute or so the app is live at `https://<your-username>.github.io/rowing-progs/`.

## Updating the data

Whenever you add results to the workbook:

```bash
python tools/update_data.py path/to/JHarte-Progs.xlsm
git add data
git commit -m "Add Dublin Head results"
git push
```

The script needs `openpyxl` (`pip install openpyxl`). It finds each table by its header row, so it keeps working as sheets grow and new `VIIIs` season sheets are added. It reads:

| Sheet | Table it looks for | Becomes |
|---|---|---|
| Irish Event Data | Event, Day, Level, Date, Class, Final, Position, Num, Crew, Club, Lane, Time, Dist(m) | `data/results/irl-*.json` |
| British Event Data | same columns | `data/results/brit-*.json` |
| every sheet starting `VIIIs` | Date, VIII, Prog, Level, Event, Distance, Time (and Level, Target Prog) | `data/heads/<season>.json` |
| MasterData | Class, Event, Year, Club Country, Time | `data/bench.json` |
| VIII crew register sheets | Crew ID, club, target level, line-up summary | `data/crews/<season>.json` |
| `Progs` | date, class, rate, distance, time, prog and rate-adjusted prog | `data/progs.json` |

Seasons run from August to July, so a head on 14 Nov 2026 goes into `2026-27`.

The workbook itself is never committed (see `.gitignore`): it contains athletes' names and private training data. Only the tables above go into `data/`.

**Keeping things private:** head-race rows whose event is listed under `exclude_head_events` in `tools/config.json` are left out of the public data. It starts with `"Pieces"` (internal training pieces). Add any other event names you don't want published.

Phones pick up new data the next time the app is opened with a connection. Result JSON is loaded on demand, and indexed data remains available offline. A change to the app itself (`index.html`) can take one extra open to appear, because the old version is served from the offline cache first; bump `CACHE` in `sw.js` when you change the app so old copies are cleared.

## Installing on a phone

Open the link, then:

- **iPhone (Safari):** Share → Add to Home Screen.
- **Android (Chrome):** menu ⋮ → Add to Home screen / Install app.

It then opens full-screen with its own icon, like any other app.

### Download the Android APK

The repository includes a direct-install debug APK at:

- [Rowing-Progs.apk](./releases/Rowing-Progs.apk)

On Android, open the repository or downloaded APK, allow installation from browser/file-manager downloads if prompted, and select **Install**. For a Play Store release, generate a signed release AAB in Android Studio.

## How prog is worked out

`prog = benchmark 2k time ÷ (time ÷ distance × 2000)`

Race results use the Rowing Ireland time for the crew's class (for example BM8+ for a club or inter eight). Head results use the BM8+ time for every crew, as the workbook does; the dotted target lines are the levels' champs target progs from the workbook.

## Testing locally

```bash
python -m http.server 8000
```

then open http://localhost:8000. (Opening `index.html` straight from the disk won't work, because browsers block it from reading the data files.)

Run the focused workbook-export tests with:

```bash
python -m unittest discover -s tests -v
```

## Later: app stores

The same code can be wrapped with [Capacitor](https://capacitorjs.com/) to build Android and iOS apps. The data would still update from this repository without a store release. Apple usually rejects apps that are just a website in a wrapper (App Review guideline 4.2), so an iOS store version would need more native features than this.

## Licence

No licence is included yet, which means others may use the app but not copy or reuse the code. If you want others to be able to contribute or reuse it, add a `LICENSE` file (MIT is the usual choice for small projects).

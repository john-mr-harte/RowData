// Loads the generated JSON in data/, with an IndexedDB copy as the offline fallback.
// Files store rows as arrays; toObjects names the values using the file's own "cols" list.

const DB_NAME = 'rowing-progs';
const DB_STORE = 'json';

export const state = {
  updated: null,
  resultIndex: [],
  results: new Map(), // file -> { year, perDay, rows: [objects] }
  heads: [], // [{ season, rows: [objects] }]
  sessions: [],
  lineups: [],
  points: { rows: [], dates: {}, limits: {} },
  bench: { rows: [], headTargets: {}, headClass: 'BM8+' },
  benchTimes: {}, // "RI|BM8+" -> seconds
};

const toObjects = doc => doc.rows.map(row => Object.fromEntries(doc.cols.map((col, i) => [col, row[i]])));

export async function fetchJson(path) {
  const response = await fetch(path, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`${path} (${response.status})`);
  return response.json();
}

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(DB_STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Run one request against the store; resolves undefined if IndexedDB is unavailable. */
async function withStore(mode, action) {
  try {
    const db = await openDb();
    try {
      return await new Promise((resolve, reject) => {
        const request = action(db.transaction(DB_STORE, mode).objectStore(DB_STORE));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    } finally {
      db.close();
    }
  } catch {
    return undefined;
  }
}

/** Network first, then the saved copy. Resolves undefined when neither has the file. */
async function loadFile(name) {
  try {
    const doc = await fetchJson('data/' + name);
    await withStore('readwrite', store => store.put(doc, name));
    return doc;
  } catch {
    return withStore('readonly', store => store.get(name));
  }
}

export async function loadCoreData() {
  const index = await loadFile('index.json');
  if (!index) throw new Error('No data index available');
  state.updated = index.updated;
  state.resultIndex = index.resultIndex;

  // Result files are big, so each competition is loaded when it is first opened.
  const names = index.files.filter(name => !name.startsWith('results/'));
  const docs = new Map(await Promise.all(names.map(async name => [name, await loadFile(name)])));

  state.heads = names
    .filter(name => name.startsWith('heads/') && docs.get(name))
    .map(name => ({ season: docs.get(name).season, rows: toObjects(docs.get(name)) }));
  const sessions = docs.get('progs.json');
  if (sessions) state.sessions = toObjects(sessions);
  const lineups = docs.get('lineups.json');
  if (lineups) state.lineups = toObjects(lineups);
  const points = docs.get('points.json');
  if (points) state.points = { ...points, rows: toObjects(points) };
  const bench = docs.get('bench.json');
  if (bench) {
    state.bench = { ...bench, rows: toObjects(bench) };
    state.benchTimes = Object.fromEntries(state.bench.rows.map(row => [`${row.type}|${row.class}`, row.t]));
  }
}

export async function loadCompetition(event) {
  const missing = state.resultIndex.filter(entry => entry.event === event && !state.results.has(entry.file));
  await Promise.all(missing.map(async ({ file, year, perDay }) => {
    const doc = await loadFile(file);
    if (!doc) throw new Error('Could not load ' + file);
    state.results.set(file, { year, perDay, rows: toObjects(doc) });
  }));
}

export const resultsFor = event => state.resultIndex
  .filter(entry => entry.event === event && state.results.has(entry.file))
  .flatMap(({ file }) => {
    const { year, perDay, rows } = state.results.get(file);
    return rows.map(row => ({ ...row, year, perDay }));
  });

/** Rowing Ireland benchmark time for a class. */
export const riBenchmark = cls => state.benchTimes['RI|' + cls];

/** Head races all use one benchmark, as the workbook does. */
export const headBenchmark = () => riBenchmark(state.bench.headClass);

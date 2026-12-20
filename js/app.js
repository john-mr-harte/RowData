// Entry point: tab navigation, data loading and the service worker.
import { $, recall, remember } from './dom.js';
import { loadCoreData } from './data.js';
import * as records from './views/records.js';
import * as crews from './views/crews.js';
import * as builder from './views/builder.js';
import * as clubs from './views/clubs.js';
import * as calc from './views/calc.js';
import * as training from './views/training.js';
import * as progTimes from './views/prog-times.js';
import * as dataInfo from './views/data-info.js';

// Each view has init() to attach its listeners and update() to fill it once the data is in.
const VIEWS = [records, crews, builder, clubs, calc, training, progTimes, dataInfo];
const tabs = [...document.querySelectorAll('nav button')];
const links = [...document.querySelectorAll('[data-go]')]; // tabs, and the list on the More page
const UNDER_MORE = ['training', 'prog-times', 'data'];
const sections = [...document.querySelectorAll('section[data-v]')];

function show(name) {
  sections.forEach(section => section.classList.toggle('on', section.dataset.v === name));
  tabs.forEach(tab => tab.setAttribute('aria-current', tab.dataset.go === (UNDER_MORE.includes(name) ? 'more' : name)));
  remember('view', name);
  if (name === 'clubs') clubs.open();
}

async function start() {
  VIEWS.forEach(view => view.init());
  links.forEach(link => link.addEventListener('click', () => { show(link.dataset.go); scrollTo(0, 0); }));
  const lastView = recall('view');
  if (links.some(link => link.dataset.go === lastView)) show(lastView);

  const slow = setTimeout(() => { $('upd').textContent = 'Still loading… check your connection'; }, 10000);
  try {
    await loadCoreData();
    await Promise.all(VIEWS.map(view => view.update()));
    if (recall('view') === 'clubs') await clubs.open();
  } catch (error) {
    console.error(error);
    $('upd').textContent = 'Could not load data';
  } finally {
    clearTimeout(slow);
  }
}

start();
if ('serviceWorker' in navigator) {
  if (window.Capacitor?.isNativePlatform?.()) {
    // The APK already holds every file; a cache would only show the old version after an update.
    navigator.serviceWorker.getRegistrations().then(found => found.forEach(worker => worker.unregister())).catch(() => {});
  } else {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

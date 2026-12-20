// Entry point: tab navigation, data loading and the service worker.
import { $, recall, remember } from './dom.js';
import { loadCoreData } from './data.js';
import * as records from './views/records.js';
import * as crews from './views/crews.js';
import * as calc from './views/calc.js';
import * as training from './views/training.js';
import * as progTimes from './views/prog-times.js';
import * as dataInfo from './views/data-info.js';

// Each view has init() to attach its listeners and update() to fill it once the data is in.
const VIEWS = [records, crews, calc, training, progTimes, dataInfo];
const tabs = [...document.querySelectorAll('nav button')];
const sections = [...document.querySelectorAll('section[data-v]')];

function show(name) {
  sections.forEach(section => section.classList.toggle('on', section.dataset.v === name));
  tabs.forEach(tab => tab.setAttribute('aria-current', tab.dataset.go === name));
  remember('view', name);
}

async function start() {
  VIEWS.forEach(view => view.init());
  tabs.forEach(tab => tab.addEventListener('click', () => show(tab.dataset.go)));
  const lastView = recall('view');
  if (tabs.some(tab => tab.dataset.go === lastView)) show(lastView);

  const slow = setTimeout(() => { $('upd').textContent = 'Still loading… check your connection'; }, 10000);
  try {
    await loadCoreData();
    await Promise.all(VIEWS.map(view => view.update()));
  } catch (error) {
    console.error(error);
    $('upd').textContent = 'Could not load data';
  } finally {
    clearTimeout(slow);
  }
}

start();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

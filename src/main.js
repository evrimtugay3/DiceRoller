import '@fontsource-variable/manrope';
import '@fontsource-variable/space-grotesk';
import './style.css';
import { createDiceVisual } from './dice-visual.js';
import { icon } from './icons.js';
import { DICE, MAX_PER_TYPE, describePool, rollPool, setCount, sumRoll } from './roller.js';

const materials = [
  { name: 'Ametist', color: '#8761ec', accent: '#a98aff', finish: 'gloss' },
  { name: 'Obsidyen', color: '#637c9b', accent: '#a7bfdc', finish: 'metal' },
  { name: 'Nefrit', color: '#26a483', accent: '#65e3be', finish: 'matte' },
];
const diceColors = ['#c4a5fa', '#9eb8fc', '#7bd8d7', '#f7ae82', '#f5a9cf', '#c3a7ff', '#edc881'];
const storageKey = 'dice-roller/preferences-v1';
const historyLimit = 12;
const timeFormat = new Intl.DateTimeFormat('tr', { hour: '2-digit', minute: '2-digit' });
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const smallScreen = window.matchMedia('(max-width: 680px)');
const pool = new Map([[20, 1]]);
const previewValues = new Map(DICE.map(sides => [sides, sides]));

function readPreferences() {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey));
    const history = Array.isArray(data?.history) ? data.history.filter(entry => (
      typeof entry?.time === 'number' && Number.isFinite(new Date(entry.time).getTime()) &&
      typeof entry.formula === 'string' && Array.isArray(entry.results) &&
      entry.results.length > 0 && entry.results.length <= DICE.length * MAX_PER_TYPE &&
      entry.results.every(die => DICE.includes(die?.sides) && Number.isInteger(die.value) && die.value >= 1 && die.value <= die.sides)
    )).slice(0, historyLimit) : [];
    return { history, material: materials.find(item => item.name === data?.material) ?? materials[0] };
  } catch {
    return { history: [], material: materials[0] };
  }
}

let { history, material } = readPreferences();
let rolling = false;
let results = [];

function savePreferences() {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ history, material: material.name }));
  } catch {
    // Rolls still work when the browser disallows local storage.
  }
}

const app = document.querySelector('#app');
app.innerHTML = `
  <header class="topbar">
    <div class="shell topbar-inner">
      <a class="brand" href="./" aria-label="DiceRoller ana sayfa">
        <img src="/dice.svg" alt="" width="36" height="36" />
        <span>Dice<span class="brand-accent">Roller</span></span>
      </a>
      <div class="material-control">
        <button class="material-trigger quiet-button" type="button" aria-expanded="false" aria-controls="material-picker">
          <span class="swatch current-swatch"></span><span class="material-name"></span>${icon('chevron', 15)}
        </button>
        <div class="material-picker" id="material-picker" hidden>
          <p>Zar görünümü</p>
          ${materials.map((item, index) => `
            <button type="button" data-material="${index}" aria-pressed="false">
              <span class="swatch" style="--swatch:${item.color}"></span><span>${item.name}</span><span class="material-check">${icon('check', 15)}</span>
            </button>
          `).join('')}
        </div>
      </div>
    </div>
  </header>

  <main class="shell main-content">
    <div class="page-heading">
      <h1>Zar <span>masası</span></h1>
      <p>Masaüstü rol yapma oyunları için 3B zar atıcı.</p>
    </div>

    <div class="workspace">
      <section class="stage-panel" aria-label="Zar masası">
        <div class="stage-scene" id="stage-scene">
          <div class="table-light" aria-hidden="true"></div>
          <div class="table-grid" aria-hidden="true"></div>
          <div class="stage-status" aria-hidden="true"><span class="status-dot"></span><span id="stage-state">Hazır</span></div>
          <div id="dice-visual" class="dice-visual" aria-hidden="true"></div>
          <div id="empty-stage" class="empty-stage" hidden>
            <span class="empty-stage-icon">${icon('d20', 34)}</span>
            <span>Masaya bir zar ekle</span>
          </div>
          <div class="scene-total" id="scene-total" hidden><span>Toplam</span><strong id="scene-number"></strong></div>
        </div>
        <div class="stage-controls">
          <div class="formula-block">
            <span class="small-label">Seçili zarlar</span>
            <span class="formula" id="formula">1d20</span>
          </div>
          <button class="roll-button" id="roll-button" type="button" aria-keyshortcuts="Space">
            ${icon('d20', 22)}<span id="roll-label">Zar at</span><kbd aria-hidden="true">Boşluk</kbd>
          </button>
        </div>
      </section>

      <section class="pool-panel panel" aria-labelledby="pool-title">
        <div class="pool-header">
          <div><h2 id="pool-title">Zar havuzu</h2><p>Eklemek için zarın üzerine tıkla.</p></div>
          <button class="quiet-button clear-button" id="clear-pool" type="button">${icon('trash', 15)}<span>Temizle</span></button>
        </div>
        <div class="dice-list">
          ${DICE.map((sides, index) => `
            <div class="die-row" data-die-row="${sides}" style="--die-color: ${diceColors[index]}">
              <button class="die-tile" type="button" data-change="1" data-sides="${sides}" aria-label="d${sides} ekle">
                <span class="die-icon">${icon(`d${sides}`, 22)}</span><span>d${sides}</span>
              </button>
              <div class="stepper" aria-label="d${sides} adedi">
                <button class="step-button" type="button" data-change="-1" data-sides="${sides}" aria-label="d${sides} çıkar">${icon('minus', 16)}</button>
                <span class="die-count" id="count-${sides}">0</span>
                <button class="step-button" type="button" data-change="1" data-sides="${sides}" aria-label="d${sides} artır">${icon('plus', 16)}</button>
              </div>
            </div>
          `).join('')}
        </div>
        <div class="pool-footer"><span id="pool-count">1 zar</span><span>Tür başına en fazla ${MAX_PER_TYPE}</span></div>
      </section>
    </div>

    <div class="activity-grid">
      <section class="panel activity-panel" aria-labelledby="results-title">
        <div class="section-heading"><span class="section-icon">${icon('layers', 18)}</span><h2 id="results-title">Son atış</h2></div>
        <div class="content-empty" id="empty-result">Atılan zarlar burada görünür.</div>
        <div class="results" id="results" hidden></div>
      </section>
      <section class="panel activity-panel" aria-labelledby="history-title">
        <div class="section-heading">
          <span class="section-icon">${icon('history', 18)}</span><h2 id="history-title">Atış geçmişi</h2>
          <button class="quiet-button clear-button" type="button" id="clear-history" hidden>${icon('trash', 15)}<span>Temizle</span></button>
        </div>
        <div class="content-empty" id="empty-history">Henüz atış yok.</div>
        <div id="history-list" class="history-list" hidden></div>
      </section>
    </div>
    <p class="sr-only" id="announcement" role="status" aria-atomic="true"></p>
  </main>
`;

const byId = id => document.getElementById(id);
const diceRows = [...document.querySelectorAll('[data-die-row]')];
const picker = byId('material-picker');
const materialTrigger = document.querySelector('.material-trigger');
const visual = createDiceVisual(byId('dice-visual'));
const rollButton = byId('roll-button');

function getPreview() {
  return DICE.flatMap(sides => Array.from({ length: pool.get(sides) ?? 0 }, () => ({
    sides,
    value: previewValues.get(sides),
  })));
}

function renderPool() {
  for (const row of diceRows) {
    const sides = Number(row.dataset.dieRow);
    const count = pool.get(sides) ?? 0;
    row.classList.toggle('selected', count > 0);
    byId(`count-${sides}`).textContent = count;
    row.querySelector('[data-change="-1"]').disabled = count === 0;
    row.querySelectorAll('[data-change="1"]').forEach(button => {
      button.disabled = count === MAX_PER_TYPE;
    });
  }

  const count = [...pool.values()].reduce((sum, number) => sum + number, 0);
  byId('pool-count').textContent = `${count} zar`;
  byId('formula').textContent = describePool(pool) || '—';
  byId('clear-pool').disabled = count === 0;
  rollButton.disabled = rolling || count === 0;
}

function renderStagePreview() {
  const preview = getPreview();
  byId('empty-stage').hidden = preview.length > 0;
  byId('scene-total').hidden = true;
  byId('stage-state').textContent = preview.length ? 'Hazır' : 'Boş masa';
  visual.preview(preview, material);
}

function renderMaterial() {
  document.documentElement.style.setProperty('--scene-accent', material.accent);
  document.querySelector('.current-swatch').style.setProperty('--swatch', material.color);
  document.querySelector('.material-name').textContent = material.name;
  picker.querySelectorAll('[data-material]').forEach((button, index) => {
    button.setAttribute('aria-pressed', String(material === materials[index]));
  });
}

function diceDetails(dice) {
  const groups = new Map();
  for (const { sides, value } of dice) {
    if (!groups.has(sides)) groups.set(sides, []);
    groups.get(sides).push(value);
  }
  return [...groups].map(([sides, values]) => `
    <div class="result-group" style="--die-color:${diceColors[DICE.indexOf(sides)]}">
      <span class="result-type">${icon(`d${sides}`, 17)}<span>${values.length}d${sides}</span></span>
      <span class="result-values">${values.map(value => `<span class="result-value">${value}</span>`).join('')}</span>
    </div>
  `).join('');
}

function renderResults() {
  byId('empty-result').hidden = results.length > 0;
  const container = byId('results');
  container.hidden = results.length === 0;
  container.innerHTML = diceDetails(results);
}

function renderHistory() {
  byId('empty-history').hidden = history.length > 0;
  byId('history-list').hidden = history.length === 0;
  byId('clear-history').hidden = history.length === 0;

  const rows = history.map(entry => {
    const details = document.createElement('details');
    details.className = 'history-entry';
    details.innerHTML = `
      <summary><span class="history-formula"></span><time></time><strong>${sumRoll(entry.results)}</strong>${icon('chevron', 15)}</summary>
      <div class="history-results">${diceDetails(entry.results)}</div>
    `;
    details.querySelector('.history-formula').textContent = entry.formula;
    details.querySelector('time').textContent = timeFormat.format(new Date(entry.time));
    return details;
  });
  byId('history-list').replaceChildren(...rows);
}

function closeMaterialPicker(returnFocus = false) {
  picker.hidden = true;
  materialTrigger.setAttribute('aria-expanded', 'false');
  if (returnFocus) materialTrigger.focus();
}

materialTrigger.addEventListener('click', () => {
  if (!picker.hidden) {
    closeMaterialPicker();
    return;
  }
  picker.hidden = false;
  materialTrigger.setAttribute('aria-expanded', 'true');
});

picker.addEventListener('click', event => {
  const button = event.target.closest('[data-material]');
  if (!button) return;
  material = materials[Number(button.dataset.material)];
  renderMaterial();
  savePreferences();
  closeMaterialPicker(true);
  if (!rolling) {
    if (byId('scene-total').hidden) renderStagePreview();
    else visual.preview(results, material);
  }
});

document.addEventListener('click', event => {
  if (!picker.hidden && !event.target.closest('.material-control')) closeMaterialPicker();
});

document.querySelector('.dice-list').addEventListener('click', event => {
  const button = event.target.closest('[data-change]');
  if (!button || button.disabled) return;
  const sides = Number(button.dataset.sides);
  setCount(pool, sides, (pool.get(sides) ?? 0) + Number(button.dataset.change));
  renderPool();
  if (!rolling) renderStagePreview();
});

byId('clear-pool').addEventListener('click', () => {
  pool.clear();
  renderPool();
  if (!rolling) renderStagePreview();
});

byId('clear-history').addEventListener('click', () => {
  history = [];
  savePreferences();
  renderHistory();
  byId('announcement').textContent = 'Atış geçmişi temizlendi.';
});

async function roll() {
  const formula = describePool(pool);
  if (!formula || rolling) return;

  rolling = true;
  renderPool();
  byId('roll-label').textContent = 'Atılıyor';
  byId('stage-state').textContent = 'Atılıyor';
  byId('scene-total').hidden = true;
  byId('announcement').textContent = `${formula} atılıyor.`;
  if (smallScreen.matches) {
    byId('stage-scene').scrollIntoView({ behavior: reducedMotion.matches ? 'instant' : 'smooth', block: 'nearest' });
  }
  const nextResults = rollPool(pool);
  const rolledMaterial = material;

  try {
    await visual.roll(nextResults, { ...rolledMaterial, reducedMotion: reducedMotion.matches });
  } catch (error) {
    console.error('Zar animasyonu tamamlanamadı.', error);
  }

  results = nextResults;
  const total = sumRoll(results);
  if (rolledMaterial !== material) visual.preview(results, material);
  history = [{ formula, results, time: Date.now() }, ...history].slice(0, historyLimit);
  savePreferences();
  renderResults();
  renderHistory();
  rolling = false;
  renderPool();
  byId('roll-label').textContent = 'Zar at';
  byId('stage-state').textContent = 'Atış tamamlandı';
  byId('scene-number').textContent = total;
  byId('scene-total').hidden = false;
  byId('announcement').textContent = `${formula} sonucu ${total}. ${results.map(die => `d${die.sides}: ${die.value}`).join(', ')}.`;
}

rollButton.addEventListener('click', roll);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !picker.hidden) closeMaterialPicker(true);
  if (event.code !== 'Space' || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.target.closest('button, a, input, select, textarea, summary, [contenteditable="true"]') || rollButton.disabled) return;
  event.preventDefault();
  roll();
});

renderMaterial();
renderPool();
renderStagePreview();
renderHistory();

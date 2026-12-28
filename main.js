/* ============================================================
   СЛОЙ ЗА СЛОЕМ — 3D Print Shop Tycoon
   Полностью процедурная браузерная игра:
   Three.js из локальной папки vendor/ + CanvasTexture + WebAudio. Без внешних ассетов.
   ============================================================ */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/* ---------------- Утилиты ---------------- */
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const fmt = (n) => Math.floor(n).toLocaleString('ru-RU');
function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

window.addEventListener('error', (e) => {
  const loader = $('loading');
  if (loader && !loader.classList.contains('hidden')) {
    const t = $('loading-text');
    if (t) t.textContent = 'Ошибка: ' + (e.message || 'неизвестная');
  }
});

/* ---------------- Данные игры ---------------- */
// rewardMult/costMult/timeMult — пересчёт заказа под выбранный игроком пластик
// относительно рекомендуемого: PLA дешевле и быстрее, люминофор дороже и дольше.
const PLASTICS = {
  pla:  { name: 'PLA',       color: 0x9fb591, glow: 0x000000, rough: 0.85, metal: 0.05, packPrice: 40, packAmount: 100, rewardMult: 0.75, costMult: 0.8, timeMult: 0.92 },
  petg: { name: 'PETG',      color: 0x3f8cff, glow: 0x000000, rough: 0.45, metal: 0.15, packPrice: 65, packAmount: 100, rewardMult: 1.0,  costMult: 1.0, timeMult: 1.0 },
  lum:  { name: 'Люминофор', color: 0x27e0c0, glow: 0x27e0c0, rough: 0.35, metal: 0.10, packPrice: 90, packAmount: 80,  rewardMult: 1.5,  costMult: 1.3, timeMult: 1.12 }
};

const ITEMS = {
  organizer: { name: 'Куб-органайзер',        icon: '📦', plastic: 'pla', cost: 12, time: 12.0, reward: 30,  story: null,   scale: 1.8  },
  gear:      { name: 'Шестерёнка',            icon: '⚙️', plastic: 'pla', cost: 16, time: 15.0, reward: 45,  story: null,   scale: 1.35 },
  vase:      { name: 'Ваза «Спираль»',        icon: '🏺', plastic: 'pla', cost: 26, time: 20.0, reward: 75,  story: null,   scale: 1.0  },
  cat:       { name: 'Кот-Капиталист',        icon: '🐱', plastic: 'pla', cost: 22, time: 18.0, reward: 65,  story: null,   scale: 1.0  },
  drone:     { name: 'Корпус дрона',          icon: '🛸', plastic: 'petg', cost: 34, time: 24.0, reward: 115, story: null,   scale: 1.15 },
  crystal:   { name: 'Светильник-Кристалл',   icon: '💎', plastic: 'lum', cost: 34, time: 22.0, reward: 110, story: null,   scale: 1.2  },
  key:       { name: 'Ключ-Резонатор',        icon: '🔑', plastic: 'petg', cost: 36, time: 26.0, reward: 170, story: 'key',   scale: 1.1  },
  ring:      { name: 'Кольцо стабилизатора',  icon: '⭕', plastic: 'lum', cost: 52, time: 28.0, reward: 230, story: 'ring',  scale: 1.1  },
  omega:     { name: 'Ядро «Омега»',          icon: '🔮', plastic: 'lum', cost: 70, time: 30.0, reward: 550, story: 'omega', scale: 1.15 },
  mug:       { name: 'Кружка «Лучший 3D-мастер»', icon: '☕', plastic: 'pla', cost: 14, time: 14.0, reward: 40, story: null, scale: 1.35 }
};

const HUMOR = [
  { item: 'cat',   name: 'Статуя кота-капиталиста в монокле', icon: '🎩', mult: 1.3  },
  { item: 'gear',  name: 'Запасная челюсть робота-садовника', icon: '🦷', mult: 1.25 },
  { item: 'mug',   name: 'Кружка «Лучший 3D-мастер»',        icon: '☕', mult: 1.2  },
  { item: 'vase',  name: 'Ваза для неудачных экспериментов',  icon: '🧪', mult: 1.2  },
  { item: 'drone', name: 'Летающий чайник для бабушки',       icon: '🫖', mult: 1.2  }
];

const UPGRADES = {
  turbo1:    { name: 'Турбо-сопло I',         icon: '🔥', price: 110, desc: 'Печать быстрее на 12%', req: null },
  turbo2:    { name: 'Турбо-сопло II',        icon: '⚡', price: 240, desc: 'Ещё −12% времени (нужно Турбо I)', req: 'turbo1' },
  doser:     { name: 'Умный дозатор',         icon: '🧮', price: 130, desc: '−25% расхода пластика', req: null },
  thermobed: { name: 'Термостол 300×300',     icon: '🌡️', price: 140, desc: '+10% к цене обычных заказов, открывает Ядро «Омега»', req: null },
  showcase:  { name: 'Витрина и кофемашина',  icon: '☕', price: 170, desc: '+25% к награде обычных заказов, клиенты приходят чаще', req: null },
  secondPrinter: { name: 'Второй принтер',    icon: '🖨️', price: 350, desc: 'Параллельная печать: фоновый принтер работает в Автопилоте', req: null },
  quantum:   { name: 'Квантовый Экструдер',   icon: '🌀', price: 500, desc: 'Печать ещё на 35% быстрее, элитные заказы ×2.5', req: 'finale' }
};

/* ---------------- Кампания и репутация ---------------- */
const REPUTATION_LEVELS = [
  { level: 1, min: 0,  title: 'Новичок',                 benefit: 'Базовые заказы из PLA' },
  { level: 2, min: 3,  title: 'Надёжный мастер',         benefit: 'Новые заказы: корпус дрона (PETG)' },
  { level: 3, min: 6,  title: 'Свой человек в квартале', benefit: 'Заказы из люминофора, юмор-заказы мастерской' },
  { level: 4, min: 10, title: 'Звезда очереди',          benefit: 'Срочные заказы ×2 и +10 с терпения клиентам' },
  { level: 5, min: 15, title: 'Легенда мастерской',      benefit: 'Скидка 10% в магазине и больше элитных заказов после финала' }
];

const CHAPTERS = [
  {
    chapter: 1,
    title: 'Выжить',
    reward: 'доступ в магазин и переход к главе 2'
  },
  {
    chapter: 2,
    title: 'Тайна Профессора',
    reward: 'история про Омега-Принтер и переход к давлению «Полимер-Мега»'
  },
  {
    chapter: 3,
    title: 'Давление «Полимер-Мега»',
    reward: 'финальный чертёж Профессора и переход к главе 4'
  },
  {
    chapter: 4,
    title: 'Финал',
    reward: 'победа, Квантовый Экструдер, элитные заказы и бесконечный режим «Легенда»'
  }
];

function defaultCampaign() {
  return {
    chapter: 1,
    legend: false,
    ordinaryOrders: 0,
    earnedChapter1: 0,
    peakMoney: 120,
    totalEarned: 0,
    legendEarned: 0,
    bestEarned: 0,
    successfulPrints: 0,
    perfectPrints: 0,
    failedPrints: 0,
    cleanStreak: 0,
    chapterCleanBest: 0,
    reputationPoints: 0
  };
}

function reputationLevelForPoints(points) {
  let level = 1;
  for (const row of REPUTATION_LEVELS) {
    if ((points || 0) >= row.min) level = row.level;
  }
  return level;
}

function currentReputationLevel() {
  const fromPoints = reputationLevelForPoints(state.campaign ? state.campaign.reputationPoints || 0 : 0);
  const fromState = Math.floor(Number(state.level) || 1);
  return clamp(Math.max(fromPoints, Math.min(5, fromState)), 1, 5);
}

function syncReputation() {
  const next = currentReputationLevel();
  state.level = next;
  return next;
}

function reputationRow(level) {
  return REPUTATION_LEVELS.find((r) => r.level === level) || REPUTATION_LEVELS[0];
}

function shopUnlocked() {
  return !!state.campaign && (state.campaign.legend || state.campaign.chapter >= 2);
}

function shopPrice(basePrice) {
  return currentReputationLevel() >= 5 ? Math.ceil(basePrice * 0.9) : basePrice;
}

function currentRentAmount() {
  return state.campaign && !state.campaign.legend && state.campaign.chapter >= 3 ? 60 : 25;
}

function syncPeakMoney() {
  if (!state.campaign) return;
  state.campaign.peakMoney = Math.max(state.campaign.peakMoney || 0, state.money || 0, 120);
  state.campaign.bestEarned = Math.max(state.campaign.bestEarned || 0, state.campaign.totalEarned || 0);
}

function migrateCampaignState(saved) {
  const c = state.campaign;
  const hadCampaign = !!(saved && saved.campaign);
  if (!hadCampaign) {
    c.successfulPrints = state.completedOrders || 0;
    c.ordinaryOrders = state.completedOrders || 0;
    c.reputationPoints = state.completedOrders || 0;
    c.totalEarned = state.completedOrders > 0 ? state.completedOrders * 60 : 0;
    c.earnedChapter1 = c.totalEarned;
    c.bestEarned = c.totalEarned;
    c.legendEarned = state.story.finale ? c.totalEarned : 0;
  }
  c.peakMoney = Math.max(c.peakMoney || 0, state.money || 0, 120);
  if (state.story.finale || state.story.omegaDone) {
    c.chapter = 4;
    c.legend = true;
  } else if (state.story.ringDone) {
    c.chapter = 3;
  } else if (state.story.kimDone) {
    c.chapter = c.peakMoney >= 250 ? 3 : 2;
  } else if (state.story.stage >= 1 || state.completedOrders >= 3 || Object.values(state.upgrades || {}).some(Boolean)) {
    c.chapter = Math.max(c.chapter || 1, 2);
    if (state.story.stage === 0) state.story.stage = 1;
    if (!hadCampaign) {
      c.ordinaryOrders = Math.max(c.ordinaryOrders || 0, 5);
      c.earnedChapter1 = Math.max(c.earnedChapter1 || 0, 200);
    }
  }
  if (c.legend) c.chapter = 4;
  syncPeakMoney();
  syncReputation();
}

/* ---------------- Состояние и сохранение ---------------- */
const SAVE_KEY = 'szs3d_save_v1';
const defaultState = () => ({
  money: 120,
  plastic: { pla: 220, petg: 80, lum: 0 },
  upgrades: { turbo1: false, turbo2: false, doser: false, thermobed: false, showcase: false, quantum: false, secondPrinter: false },
  completedOrders: 0,
  level: 1,
  campaign: defaultCampaign(),
  story: { stage: 0, kimDone: false, ringDone: false, omegaDone: false, finale: false },
  muted: false,
  tutorialDone: false
});
let state = defaultState();

function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
}
function load() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    const d = JSON.parse(raw);
    const base = defaultState();
    state = Object.assign(base, d);
    state.plastic = Object.assign({ pla: 0, petg: 0, lum: 0 }, d.plastic || {});
    state.upgrades = Object.assign(defaultState().upgrades, d.upgrades || {});
    state.campaign = Object.assign(defaultCampaign(), d.campaign || {});
    state.story = Object.assign(defaultState().story, d.story || {});
    migrateCampaignState(d);
  } catch (e) { state = defaultState(); }
}

/* ---------------- Задачи кампании, трекер и переходы глав ---------------- */
function getChapterMeta(chapter) {
  return CHAPTERS.find((c) => c.chapter === chapter) || CHAPTERS[0];
}

function getChapterTasks(chapter) {
  const c = state.campaign || defaultCampaign();
  const ch = chapter || c.chapter || 1;
  if (c.legend && ch === 4) {
    return [
      { label: 'Ядро «Омега» напечатано — квартал спасён', done: true },
      { label: `Элитные заказы ×2.5 доступны в режиме «Легенда»`, done: true },
      { label: `Рекорд заработка: ${fmt(c.bestEarned || 0)} 💰`, done: true },
      { label: `Идеальных деталей: ${perfectPercent()}%`, done: (c.perfectPrints || 0) > 0 }
    ];
  }
  switch (ch) {
    case 1:
      return [
        { label: `Выполнить обычные заказы: ${Math.min(c.ordinaryOrders || 0, 5)}/5`, done: (c.ordinaryOrders || 0) >= 5 },
        { label: `Заработать монеты: ${fmt(Math.min(c.earnedChapter1 || 0, 200))}/200`, done: (c.earnedChapter1 || 0) >= 200 }
      ];
    case 2:
      return [
        { label: 'Напечатать и выдать Ключ-Резонатор', done: !!state.story.kimDone },
        { label: `Накопить 250 монет · максимальный баланс: ${fmt(Math.min(c.peakMoney || 0, 250))}/250`, done: (c.peakMoney || 0) >= 250 }
      ];
    case 3:
      return [
        { label: 'Купить Термостол 300×300 в магазине', done: !!state.upgrades.thermobed },
        { label: 'Напечатать Кольцо стабилизатора', done: !!state.story.ringDone },
        { label: `Выполнить 4 заказа подряд без брака · лучшая серия в главе: ${Math.min(c.chapterCleanBest || 0, 4)}/4`, done: (c.chapterCleanBest || 0) >= 4 }
      ];
    case 4:
      return [
        { label: 'Напечатать Ядро «Омега» в усиленном режиме', done: !!state.story.omegaDone },
        { label: 'Не допустить третьего дефекта во время финальной печати', done: !!state.story.omegaDone }
      ];
    default:
      return [];
  }
}

function chapterTasksComplete(chapter) {
  const tasks = getChapterTasks(chapter);
  return tasks.length > 0 && tasks.every((t) => t.done);
}

function renderGoalTracker() {
  const titleEl = $('goalChapterTitle');
  const badgeEl = $('goalChapterBadge');
  const listEl = $('goalTaskList');
  const rewardEl = $('goalReward');
  const levelEl = $('repLevel');
  const fillEl = $('repFill');
  const benefitEl = $('repBenefit');
  const nextEl = $('repNext');
  if (!titleEl || !badgeEl || !listEl || !rewardEl || !levelEl || !fillEl || !benefitEl || !nextEl || !state.campaign) return;

  const c = state.campaign;
  const meta = getChapterMeta(c.chapter || 1);
  if (c.legend) {
    titleEl.textContent = 'Бесконечный режим · Легенда';
    badgeEl.textContent = '∞';
  } else {
    titleEl.textContent = `Глава ${meta.chapter} · ${meta.title}`;
    badgeEl.textContent = `${meta.chapter}/4`;
  }

  const tasks = getChapterTasks(c.chapter || 1);
  listEl.innerHTML = tasks.map((t) =>
    `<li class="${t.done ? 'done' : ''}"><span class="goal-check">${t.done ? '✓' : '○'}</span><span>${t.label}</span></li>`
  ).join('');

  let reward = meta.reward;
  if (!c.legend && c.chapter === 1) reward = `Награда: ${reward}`;
  else if (!c.legend && c.chapter === 3) reward = `Награда: ${reward}. Аренда уже ${currentRentAmount()} 💰, саботаж «Полимер-Мега» активен.`;
  else if (c.legend) reward = `Рекорд заработка: <b>${fmt(c.bestEarned || 0)} 💰</b> · заработано в «Легенде»: <b>${fmt(c.legendEarned || 0)} 💰</b>`;
  else reward = `Награда: ${reward}`;
  rewardEl.innerHTML = reward;

  const level = currentReputationLevel();
  const row = reputationRow(level);
  const points = c.reputationPoints || 0;
  levelEl.textContent = `Ур. ${level}/5`;
  let pct = 100;
  if (level < 5) {
    const nextRow = reputationRow(level + 1);
    pct = clamp(((points - row.min) / Math.max(1, nextRow.min - row.min)) * 100, 0, 100);
  }
  fillEl.style.width = pct.toFixed(0) + '%';
  benefitEl.textContent = `Сейчас: ${row.title}. ${row.benefit}.`;
  if (level >= 5) {
    nextEl.textContent = 'Максимальный уровень репутации.';
  } else {
    const nextRow = reputationRow(level + 1);
    nextEl.textContent = `До Ур. ${level + 1} «${nextRow.title}»: ${Math.max(0, nextRow.min - points)} очк. — ${nextRow.benefit}.`;
  }
}

function updateCampaign() {
  const c = state.campaign;
  if (!c) return false;
  syncPeakMoney();
  syncReputation();
  if (c.legend) {
    renderGoalTracker();
    return false;
  }
  let changed = false;
  for (let guard = 0; guard < 4; guard++) {
    if (c.chapter === 1 && chapterTasksComplete(1)) {
      c.chapter = 2;
      changed = true;
      if (state.story.stage === 0) state.story.stage = 1;
      if (!pendingSpecial) pendingSpecial = 'key';
      toast('🎯 Глава 1 «Выжить» завершена! Магазин открыт, а Профессор Ким уже идёт с Ключом-Резонатором.', 'success');
    } else if (c.chapter === 2 && chapterTasksComplete(2)) {
      c.chapter = 3;
      c.cleanStreak = 0;
      c.chapterCleanBest = 0;
      changed = true;
      if (!pendingSpecial && state.story.kimDone) pendingSpecial = 'ring';
      toast('🕵️ Глава 3: «Полимер-Мега» подняла аренду до 60 монет и запустила саботаж.', 'error');
      audio.beep();
    } else if (c.chapter === 3 && chapterTasksComplete(3)) {
      c.chapter = 4;
      changed = true;
      if (!pendingSpecial) pendingSpecial = 'omega';
      toast('🔮 Глава 4 «Финал»: Профессор Ким принёс чертёж Ядра «Омега». Контроль будет усиленным!', 'success');
    } else {
      break;
    }
  }
  if (changed) save();
  renderGoalTracker();
  return changed;
}

function perfectPercent() {
  const c = state.campaign || {};
  const total = c.successfulPrints || 0;
  return total > 0 ? Math.floor(((c.perfectPrints || 0) / total) * 100) : 0;
}

function workshopRankTitle() {
  const pct = perfectPercent();
  const total = (state.campaign && state.campaign.successfulPrints) || 0;
  if (pct >= 60 && total >= 12) return '🏆 Легенда мастерской';
  if (pct >= 40) return '⭐ Хранитель квартала';
  if (pct >= 25) return '🎯 Мастер слоёв';
  if (total >= 12) return '🔧 Надёжный мастер квартала';
  return '🧱 Спаситель квартала';
}

function campaignJournalHTML() {
  const c = state.campaign || defaultCampaign();
  let html = '<h4>📋 Кампания по главам</h4><div class="campaign-list">';
  for (const meta of CHAPTERS) {
    const tasks = getChapterTasks(meta.chapter);
    let stateClass = 'locked';
    let stateLabel = '🔒 закрыта';
    if (c.legend || meta.chapter < c.chapter) {
      stateClass = 'done';
      stateLabel = '✓ пройдена';
    } else if (meta.chapter === c.chapter) {
      stateClass = 'current';
      stateLabel = '▶ текущая';
    }
    html += `<div class="campaign-chapter ${stateClass}">`;
    html += `<div class="campaign-chapter-head"><b>Глава ${meta.chapter}. ${meta.title}</b><span>${stateLabel}</span></div>`;
    html += '<ul>' + tasks.map((t) => `<li class="${t.done ? 'done' : ''}">${t.done ? '✓' : '○'} ${t.label}</li>`).join('') + '</ul>';
    html += `<p><b>Награда:</b> ${meta.reward}</p>`;
    html += '</div>';
  }
  html += '</div>';
  html += `<h4>⭐ Репутация мастерской · Ур. ${currentReputationLevel()}/5 (${c.reputationPoints || 0} очк.)</h4>`;
  html += '<ul class="rep-list">';
  for (const row of REPUTATION_LEVELS) {
    const mark = currentReputationLevel() >= row.level ? '✓' : '○';
    html += `<li>${mark} <b>Ур. ${row.level} · ${row.title}</b> (${row.min}+ очк.) — ${row.benefit}</li>`;
  }
  html += '</ul>';
  html += `<p><b>Статистика:</b> заработано всего ${fmt(c.totalEarned || 0)} 💰 · идеальных деталей ${perfectPercent()}% · рекорд заработка ${fmt(c.bestEarned || 0)} 💰.</p>`;
  return html;
}

/* ---------------- Звук (WebAudio, процедурный) ---------------- */
class AudioEngine {
  constructor() {
    this.ctx = null; this.master = null; this.muted = false; this.hum = null;
  }
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }
  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.5;
    if (!this.ctx) return;
    // при выключении звука приостанавливаем весь AudioContext (пауза),
    // при включении — возобновляем
    if (m) {
      if (this.ctx.state === 'running') this.ctx.suspend();
    } else if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }
  tone(freq, dur, type = 'sine', vol = 0.2, delay = 0, glideTo = null) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(this.master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  click() { this.ensure(); this.tone(880, 0.06, 'square', 0.05); }
  ding() { this.ensure(); this.tone(1318, 0.4, 'sine', 0.2); this.tone(1760, 0.5, 'sine', 0.14, 0.08); }
  cash() {
    this.ensure();
    [1046, 1318, 1568, 2093].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.15, i * 0.07));
  }
  beep() { this.ensure(); for (let i = 0; i < 3; i++) this.tone(988, 0.12, 'square', 0.14, i * 0.18); }
  defect() { this.ensure(); this.tone(740, 0.14, 'square', 0.13); this.tone(520, 0.18, 'square', 0.1, 0.12); }
  mystic() {
    this.ensure();
    [110, 164.8, 220, 277.2].forEach((f, i) => this.tone(f, 2.4, 'sine', 0.08, i * 0.13));
    this.tone(55, 3.0, 'sine', 0.11);
  }
  fanfare() {
    this.ensure();
    [[523, 0], [659, 0.15], [784, 0.3], [1046, 0.45], [784, 0.7], [1046, 0.85], [1318, 1.0]]
      .forEach(([f, d]) => this.tone(f, 0.5, 'triangle', 0.17, d));
    this.tone(1318, 1.4, 'sine', 0.11, 1.15);
  }
  startHum() {
    this.ensure();
    if (!this.ctx || this.hum) return;
    const o1 = this.ctx.createOscillator();
    const o2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const f = this.ctx.createBiquadFilter();
    o1.type = 'sawtooth'; o1.frequency.value = 57;
    o2.type = 'square'; o2.frequency.value = 86;
    f.type = 'lowpass'; f.frequency.value = 230;
    g.gain.value = 0;
    o1.connect(f); o2.connect(f); f.connect(g); g.connect(this.master);
    o1.start(); o2.start();
    g.gain.linearRampToValueAtTime(0.05, this.ctx.currentTime + 0.4);
    this.hum = { o1, o2, g };
  }
  updateHum(progress) {
    if (this.hum && this.ctx) {
      const w = 57 + Math.sin(progress * Math.PI * 6) * 22;
      this.hum.o1.frequency.value = w;
      this.hum.o2.frequency.value = w * 1.5 + 8;
    }
  }
  stopHum() {
    if (this.hum && this.ctx) {
      const { o1, o2, g } = this.hum;
      this.hum = null;
      g.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 0.3);
      setTimeout(() => { try { o1.stop(); o2.stop(); } catch (e) { /* ignore */ } }, 400);
    }
  }
}
const audio = new AudioEngine();
document.addEventListener('pointerdown', () => audio.ensure());

/* ---------------- Рендерер, сцена, камера ---------------- */
const container = $('scene-container');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.localClippingEnabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x141126);
scene.fog = new THREE.Fog(0x4a3873, 26, 95); // сумеречный туман — растворяет дальний план

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 100);
const CAM_HOME = {
  pos: new THREE.Vector3(4.2, 2.9, 3.35),
  target: new THREE.Vector3(-0.6, 1.05, -0.9)
};
camera.position.copy(CAM_HOME.pos);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(CAM_HOME.target);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 1.4;
controls.maxDistance = 9;   // дальше диагонали комнаты — не разлетишься
controls.minPolarAngle = 0.12;
controls.maxPolarAngle = Math.PI * 0.495;
controls.enablePan = true;
controls.panSpeed = 0.6;

const FOCUS = {
  printer:  { pos: new THREE.Vector3(2.9, 2.0, 1.4), target: new THREE.Vector3(0.5, 0.9, -1.0) },
  printer2: { pos: new THREE.Vector3(0.8, 2.0, 1.15), target: new THREE.Vector3(-1.6, 0.9, -1.25) },
  counter: { pos: new THREE.Vector3(-2.0, 1.9, 3.3), target: new THREE.Vector3(-3.4, 1.15, 1.2) },
  finale:  { pos: new THREE.Vector3(3.0, 3.35, 3.3), target: new THREE.Vector3(0, 1.4, 0) }
};

let camAnim = null;
function focusOn(pos, target, dur = 1.6) {
  camAnim = {
    t: 0, dur,
    fromPos: camera.position.clone(), toPos: pos.clone(),
    fromTgt: controls.target.clone(), toTgt: target.clone()
  };
  controls.enabled = false;
}
let downPt = null;
const defectRaycaster = new THREE.Raycaster();
const defectNdc = new THREE.Vector2();
function castAt(e, objects) {
  const rect = renderer.domElement.getBoundingClientRect();
  defectNdc.set(
    ((e.clientX - rect.left) / rect.width) * 2 - 1,
    -((e.clientY - rect.top) / rect.height) * 2 + 1
  );
  defectRaycaster.setFromCamera(defectNdc, camera);
  return defectRaycaster.intersectObjects(objects, true);
}
renderer.domElement.addEventListener('pointerdown', (e) => {
  downPt = { x: e.clientX, y: e.clientY };
  if (camAnim) { camAnim = null; controls.enabled = true; }
});
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!downPt) return;
  const moved = Math.hypot(e.clientX - downPt.x, e.clientY - downPt.y);
  downPt = null;
  if (moved > 7) return; // это было вращение камеры, а не клик

  // 1) дефекты на любом принтере
  const sprites = jobs.flatMap((j) => j.defects);
  if (sprites.length) {
    const hits = castAt(e, sprites);
    if (hits.length) {
      const sp = hits[0].object;
      for (const j of jobs) {
        if (j.defects.includes(sp)) {
          removeDefect(j, sp);
          audio.click();
          toast(`🛠 Дефект на ${j.printer.name} устранён`, 'success');
          return;
        }
      }
    }
  }
  // 2) калибровка: клик по модели на столе
  for (const j of jobs) {
    if (j.state === 'calibrating' && j.model) {
      const targets = [j.model, j.printer.calGuide && j.printer.calGuide.visible ? j.printer.calGuide : null].filter(Boolean);
      const hits = castAt(e, targets);
      if (hits.length) { calibrateClick(j); return; }
    }
  }
  // 3) выбор принтера кликом по корпусу
  const phits = castAt(e, printers.map((p) => p.group));
  if (phits.length) {
    let obj = phits[0].object;
    while (obj) {
      const found = printers.find((p) => p.group === obj);
      if (found) {
        if (activePrinter !== found) {
          setActivePrinter(found);
          toast(`Выбран ${found.name}`, 'info');
        }
        return;
      }
      obj = obj.parent;
    }
  }
});
$('camResetBtn').addEventListener('click', () => { audio.click(); focusOn(CAM_HOME.pos, CAM_HOME.target, 1.2); });

/* ---------------- Свет ---------------- */
scene.add(new THREE.HemisphereLight(0x8090b0, 0x2a2016, 0.55));

const keyLight = new THREE.DirectionalLight(0xffd9a6, 1.7);
keyLight.position.set(6, 9, 4);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.left = -10;
keyLight.shadow.camera.right = 10;
keyLight.shadow.camera.top = 10;
keyLight.shadow.camera.bottom = -10;
keyLight.shadow.camera.near = 2;
keyLight.shadow.camera.far = 25;
keyLight.shadow.bias = -0.0004;
scene.add(keyLight);

const ceilingWarm = new THREE.PointLight(0xffc98a, 30, 18, 2);
ceilingWarm.position.set(0, 3.3, 0.5);
scene.add(ceilingWarm);

const rimCyan = new THREE.PointLight(0x22d3ee, 26, 16, 2);
rimCyan.position.set(-5.5, 3.0, -3.2);
scene.add(rimCyan);

const rimMagenta = new THREE.PointLight(0xc026d3, 18, 14, 2);
rimMagenta.position.set(5.5, 2.8, -3.2);
scene.add(rimMagenta);

/* ---------------- Процедурные текстуры ---------------- */
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function toTex(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function concreteTexture() {
  const [c, g] = makeCanvas(512, 512);
  g.fillStyle = '#31363f';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = `rgba(${140 + Math.random() * 60 | 0},${150 + Math.random() * 60 | 0},${165 + Math.random() * 60 | 0},${rand(0.02, 0.08)})`;
    g.fillRect(Math.random() * 512, Math.random() * 512, rand(1, 3), rand(1, 3));
  }
  for (let i = 0; i < 8; i++) {
    g.fillStyle = `rgba(10,12,16,${rand(0.05, 0.14)})`;
    g.beginPath();
    g.arc(Math.random() * 512, Math.random() * 512, rand(20, 70), 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = 'rgba(150,170,190,0.2)';
  g.lineWidth = 2;
  for (let i = 0; i <= 4; i++) {
    g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, 512); g.stroke();
    g.beginPath(); g.moveTo(0, i * 128); g.lineTo(512, i * 128); g.stroke();
  }
  const t = toTex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 4);
  return t;
}

function bedGridTexture() {
  const [c, g] = makeCanvas(256, 256);
  g.fillStyle = '#171b22';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(34,211,238,0.28)';
  g.lineWidth = 1.5;
  for (let i = 0; i <= 8; i++) {
    g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32, 256); g.stroke();
    g.beginPath(); g.moveTo(0, i * 32); g.lineTo(256, i * 32); g.stroke();
  }
  g.strokeStyle = 'rgba(34,211,238,0.6)';
  g.lineWidth = 4;
  g.strokeRect(4, 4, 248, 248);
  return toTex(c);
}

function glowTexture() {
  const [c, g] = makeCanvas(64, 64);
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return toTex(c);
}

function signTexture() {
  const [c, g] = makeCanvas(1024, 256);
  g.clearRect(0, 0, 1024, 256);
  g.font = '900 118px "Segoe UI", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowColor = '#22d3ee';
  g.shadowBlur = 38;
  g.fillStyle = '#22d3ee';
  g.fillText('СЛОЙ ЗА СЛОЕМ', 512, 128);
  g.shadowBlur = 10;
  g.fillStyle = '#b8f4ff';
  g.fillText('СЛОЙ ЗА СЛОЕМ', 512, 128);
  return toTex(c);
}

function coinTexture(txt) {
  const cacheKey = 'coin_' + txt;
  if (coinTexture.cache[cacheKey]) return coinTexture.cache[cacheKey];
  const [c, g] = makeCanvas(160, 80);
  g.font = '900 46px "Segoe UI", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowColor = '#ffb020';
  g.shadowBlur = 16;
  g.fillStyle = '#ffd166';
  g.strokeStyle = 'rgba(120,60,0,0.9)';
  g.lineWidth = 3;
  g.strokeText(txt, 80, 42);
  g.fillText(txt, 80, 42);
  const t = toTex(c);
  coinTexture.cache[cacheKey] = t;
  return t;
}
coinTexture.cache = {};

const glowTex = glowTexture();
const bedTex = bedGridTexture();

/* ---------------- Материалы и примитивы ---------------- */
function M(color, rough = 0.6, metal = 0.1, extra = {}) {
  return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: rough, metalness: metal }, extra));
}
function PM(pKey, extra = {}) {
  const p = PLASTICS[pKey];
  return new THREE.MeshStandardMaterial(Object.assign({
    color: p.color, roughness: p.rough, metalness: p.metal,
    emissive: p.glow, emissiveIntensity: p.glow ? 0.5 : 0
  }, extra));
}
function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}
function addGlow(group, color, size, y) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color, transparent: true, opacity: 0.45,
    depthWrite: false, blending: THREE.AdditiveBlending
  }));
  s.scale.setScalar(size);
  s.position.y = y;
  group.add(s);
  return s;
}

/* ---------------- Мастерская ---------------- */
const ROOM = { x: 14, z: 8, h: 3.6 };

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(ROOM.x, ROOM.z),
  new THREE.MeshStandardMaterial({ map: concreteTexture(), roughness: 0.9, metalness: 0.05 })
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), M(0x07080c, 1, 0));
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.03;
scene.add(ground);

// ---- внешние стены с настоящими оконными проёмами ----
const wallMat = M(0x3a4150, 0.92, 0.05);
function wallSeg(w, h, x, y, z, alongX) {
  const m = new THREE.Mesh(
    alongX ? new THREE.BoxGeometry(w, h, 0.2) : new THREE.BoxGeometry(0.2, h, w),
    wallMat
  );
  m.position.set(x, y, z);
  m.receiveShadow = true;
  scene.add(m);
  return m;
}

// задняя стена — сплошная (на ней вывеска)
const wallBack = new THREE.Mesh(new THREE.BoxGeometry(ROOM.x, ROOM.h, 0.2), wallMat);
wallBack.position.set(0, ROOM.h / 2, -4.1);
wallBack.receiveShadow = true;
scene.add(wallBack);

// передняя стена: большой проём x -4.6..1.4, y 1.0..2.7
wallSeg(2.4, ROOM.h, -5.8, 1.8, 4.1, true);  // левый простенок
wallSeg(5.6, ROOM.h, 4.2, 1.8, 4.1, true);   // правый простенок (за дверью)
wallSeg(6.0, 0.9, -1.6, 3.15, 4.1, true);    // над окном
wallSeg(6.0, 1.0, -1.6, 0.5, 4.1, true);     // под окном (подоконная тумба)

// левая стена: проём z -2.6..2.4
wallSeg(1.4, ROOM.h, -7.1, 1.8, -3.3, false);
wallSeg(1.6, ROOM.h, -7.1, 1.8, 3.2, false);
wallSeg(5.0, 0.9, -7.1, 3.15, -0.1, false);
wallSeg(5.0, 1.0, -7.1, 0.5, -0.1, false);

// правая стена: проём z -2.0..1.6
wallSeg(2.0, ROOM.h, 7.1, 1.8, -3.0, false);
wallSeg(2.4, ROOM.h, 7.1, 1.8, 2.8, false);
wallSeg(3.6, 0.9, 7.1, 3.15, -0.2, false);
wallSeg(3.6, 1.0, 7.1, 0.5, -0.2, false);

// потолок (косметический: тени не отбрасывает, чтобы ключевой свет проходил)
const ceiling = new THREE.Mesh(new THREE.BoxGeometry(ROOM.x, 0.12, ROOM.z), M(0x14161d, 0.95, 0.02));
ceiling.position.set(0, ROOM.h + 0.06, 0);
scene.add(ceiling);
for (const [lx, lz] of [[-2.2, 0.8], [2.2, -0.8]]) {
  const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.1, 16), M(0x1c2027, 0.6, 0.3));
  housing.position.set(lx, ROOM.h - 0.05, lz);
  scene.add(housing);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.24, 16), new THREE.MeshBasicMaterial({ color: 0xffd9a0 }));
  disc.rotation.x = Math.PI / 2;
  disc.position.set(lx, ROOM.h - 0.11, lz);
  scene.add(disc);
  const lglow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd9a0, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
  lglow.scale.setScalar(0.9);
  lglow.position.set(lx, ROOM.h - 0.15, lz);
  scene.add(lglow);
}

// ---- окна: рамы, перекладины, полупрозрачное стекло с бликом ----
const glassMat = new THREE.MeshStandardMaterial({
  color: 0x9fc3ff, transparent: true, opacity: 0.16,
  roughness: 0.06, metalness: 0.5, side: THREE.DoubleSide, depthWrite: false
});
const glintMat = new THREE.MeshBasicMaterial({
  map: glowTex, transparent: true, opacity: 0.14,
  blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
});
function makeWindow(cx, cz, w, h, axis) {
  const fm = M(0x232833, 0.45, 0.55);
  const fy = 1.0, t = 0.1;
  const cy = fy + h / 2;
  function bar(sx, sy, sz, px, py, pz) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), fm);
    m.position.set(px, py, pz);
    scene.add(m);
  }
  if (axis === 'z') {
    bar(w + t * 2, t, 0.26, cx, fy, cz);
    bar(w + t * 2, t, 0.26, cx, fy + h, cz);
    bar(t, h, 0.26, cx - w / 2 - t / 2, cy, cz);
    bar(t, h, 0.26, cx + w / 2 + t / 2, cy, cz);
    bar(0.05, h, 0.18, cx, cy, cz);       // вертикальная перекладина
    bar(w, 0.05, 0.18, cx, cy, cz);       // горизонтальная перекладина
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMat);
    glass.position.set(cx, cy, cz);
    scene.add(glass);
    const glint = new THREE.Mesh(new THREE.PlaneGeometry(0.7, h * 0.85), glintMat);
    glint.position.set(cx - w * 0.24, cy + 0.12, cz);
    scene.add(glint);
  } else {
    bar(0.26, t, w + t * 2, cx, fy, cz);
    bar(0.26, t, w + t * 2, cx, fy + h, cz);
    bar(0.26, h, t, cx, cy, cz - w / 2 - t / 2);
    bar(0.26, h, t, cx, cy, cz + w / 2 + t / 2);
    bar(0.18, h, 0.05, cx, cy, cz);
    bar(0.18, 0.05, w, cx, cy, cz);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMat);
    glass.rotation.y = Math.PI / 2;
    glass.position.set(cx, cy, cz);
    scene.add(glass);
    const glint = new THREE.Mesh(new THREE.PlaneGeometry(0.7, h * 0.85), glintMat);
    glint.rotation.y = Math.PI / 2;
    glint.position.set(cx, cy + 0.12, cz - w * 0.2);
    scene.add(glint);
  }
}
makeWindow(-1.6, 4.1, 6.0, 1.7, 'z');   // фронтальное окно
makeWindow(-7.1, -0.1, 5.0, 1.7, 'x');  // левое окно
makeWindow(7.1, -0.2, 3.6, 1.7, 'x');   // правое окно

// лёгкий контровой свет из окон (холодная уличная подсветка)
const streetGlowFront = new THREE.PointLight(0x7a8cff, 13, 16, 2);
streetGlowFront.position.set(-1.6, 2.6, 5.6);
scene.add(streetGlowFront);
const streetGlowLeft = new THREE.PointLight(0x9d6bff, 9, 13, 2);
streetGlowLeft.position.set(-8.8, 2.6, -0.1);
scene.add(streetGlowLeft);

// неоновые плинтусы
function neonStrip(w, d, x, y, z, color) {
  const s = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), new THREE.MeshBasicMaterial({ color }));
  s.position.set(x, y, z);
  scene.add(s);
  return s;
}
neonStrip(ROOM.x - 0.5, 0.05, 0, 0.05, -3.97, 0x22d3ee);
neonStrip(0.05, ROOM.z - 0.5, -6.97, 0.05, 0, 0x22d3ee);
neonStrip(0.05, ROOM.z - 0.5, 6.97, 0.05, 0, 0xc026d3);

// неоновая вывеска на задней стене
const sign = new THREE.Mesh(
  new THREE.PlaneGeometry(3.6, 0.9),
  new THREE.MeshBasicMaterial({ map: signTexture(), transparent: true })
);
sign.position.set(1.4, 2.85, -3.98);
scene.add(sign);

// ---- стеллаж с катушками ----
function buildShelf() {
  const g = new THREE.Group();
  g.position.set(-3.4, 0, -3.55);
  const frameMat = M(0x2f3743, 0.5, 0.5);
  const boardMat = M(0x3d4855, 0.7, 0.25);
  for (const sx of [-1.5, 1.5]) {
    const up = mesh(new THREE.BoxGeometry(0.07, 2.05, 0.07), frameMat, sx, 1.025, 0);
    g.add(up);
  }
  for (const y of [0.45, 1.05, 1.65]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.045, 0.55), boardMat);
    b.position.set(0, y, 0);
    b.receiveShadow = true;
    g.add(b);
  }
  const SPOOL_COLORS = [0xff7b1c, 0x22d3ee, 0xe14eff, 0x7bff4f, 0xffd166, 0xe8e8e8, 0xff4f6f, 0x4f8cff, 0x9d4edd, 0x2dd4bf];
  function makeSpool(color) {
    const sp = new THREE.Group();
    const fil = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.1 });
    const torus = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.07, 10, 26), fil);
    torus.castShadow = true;
    sp.add(torus);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.15, 14), M(0x22262e, 0.5, 0.3));
    hub.rotation.x = Math.PI / 2;
    sp.add(hub);
    return sp;
  }
  const rows = [
    { y: 0.68, xs: [-4.4, -3.85, -3.3, -2.75], z: 0.05 },
    { y: 1.28, xs: [-4.2, -3.6, -3.0, -2.5], z: -0.08 },
    { y: 1.88, xs: [-4.0, -3.3], z: 0.05 }
  ];
  let ci = 0;
  for (const row of rows) {
    for (const x of row.xs) {
      const sp = makeSpool(SPOOL_COLORS[ci % SPOOL_COLORS.length]);
      ci++;
      sp.position.set(x, row.y, row.z);
      g.add(sp);
    }
  }
  const box = mesh(new THREE.BoxGeometry(0.5, 0.22, 0.35), M(0xc2571f, 0.6, 0.2), -2.6, 1.99, 0);
  g.add(box);
  scene.add(g);
}
buildShelf();

// ---- рабочий стол ----
function buildWorktable() {
  const g = new THREE.Group();
  g.position.set(5.7, 0, -1.3);
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.06, 2.3), M(0x4a3b2a, 0.8, 0.05));
  top.position.y = 0.86;
  top.receiveShadow = true;
  top.castShadow = true;
  g.add(top);
  const legMat = M(0x22262e, 0.6, 0.4);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = mesh(new THREE.BoxGeometry(0.07, 0.85, 0.07), legMat, sx * 0.48, 0.425, sz * 1.05);
    g.add(leg);
  }
  g.add(mesh(new THREE.BoxGeometry(0.38, 0.2, 0.26), M(0xb0491f, 0.55, 0.25), -0.25, 0.99, -0.6));
  const mug = mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.1, 14), M(0xe8e8e8, 0.7, 0.05), 0.25, 0.94, 0.45);
  g.add(mug);
  const spoolHolder = new THREE.Group();
  const rod = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 10), M(0x8f98a6, 0.35, 0.8), 0.2, 1.04, -0.15);
  rod.rotation.x = Math.PI / 2;
  spoolHolder.add(rod);
  const spool = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.06, 10, 24), new THREE.MeshStandardMaterial({ color: 0x22d3ee, roughness: 0.4 }));
  spool.position.set(0.2, 1.04, -0.02);
  spoolHolder.add(spool);
  g.add(spoolHolder);
  scene.add(g);
}
buildWorktable();

// ---- прилавок ----
function buildCounter() {
  const g = new THREE.Group();
  g.position.set(-3.4, 0, 1.2);
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.95, 0.62), M(0x2d3440, 0.7, 0.2));
  body.position.y = 0.475;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, 0.78), M(0x4a3b2a, 0.75, 0.1));
  top.position.y = 1.0;
  top.castShadow = true;
  g.add(top);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.025, 0.02), new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
  strip.position.set(0, 0.78, 0.32);
  g.add(strip);
  const reg = mesh(new THREE.BoxGeometry(0.3, 0.18, 0.26), M(0x1c2027, 0.5, 0.35), -0.85, 1.13, 0);
  g.add(reg);
  const regScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.12), new THREE.MeshBasicMaterial({ color: 0x0e7f9e }));
  regScreen.position.set(-0.85, 1.2, 0.14);
  regScreen.rotation.x = -0.5;
  g.add(regScreen);
  const cup = mesh(new THREE.CylinderGeometry(0.045, 0.038, 0.1, 12), M(0xe8e8e8, 0.7, 0.05), 0.75, 1.08, 0.12);
  g.add(cup);
  const vaseSmall = mesh(new THREE.LatheGeometry(
    [new THREE.Vector2(0.01, 0), new THREE.Vector2(0.06, 0.02), new THREE.Vector2(0.045, 0.09), new THREE.Vector2(0.06, 0.13)],
    16
  ), PM('pla', { side: THREE.DoubleSide }), 0.4, 1.03, 0.05);
  g.add(vaseSmall);
  scene.add(g);
}
buildCounter();

// ---- дверь ----
function buildDoor() {
  const g = new THREE.Group();
  g.position.set(3.5, 0, 3.92);
  const frameMat = M(0x2f3743, 0.6, 0.4);
  for (const sx of [-0.55, 0.55]) {
    g.add(mesh(new THREE.BoxGeometry(0.12, 2.2, 0.14), frameMat, sx, 1.1, 0));
  }
  g.add(mesh(new THREE.BoxGeometry(1.2, 0.12, 0.14), frameMat, 0, 2.24, 0));
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.96, 2.08, 0.06), M(0x4a3b2a, 0.75, 0.05));
  panel.position.set(0, 1.06, 0.03);
  panel.castShadow = true;
  g.add(panel);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.6), new THREE.MeshStandardMaterial({ color: 0x0d1b26, roughness: 0.2, metalness: 0.4 }));
  win.position.set(0, 1.5, 0.065);
  g.add(win);
  const handle = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.14, 10), M(0xd4a017, 0.3, 0.8), -0.36, 1.02, 0.09);
  handle.rotation.x = Math.PI / 2;
  g.add(handle);
  scene.add(g);
}
buildDoor();

/* ---------------- Внешний мир за окнами (бутафория улицы) ---------------- */
// фасадные текстуры: map + emissiveMap (светящиеся окна домов)
function facadePair() {
  const [mc, mg] = makeCanvas(256, 512);
  const [ec, eg] = makeCanvas(256, 512);
  mg.fillStyle = '#b6b0a6';
  mg.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 500; i++) {
    mg.fillStyle = `rgba(60,60,70,${rand(0.03, 0.1)})`;
    mg.fillRect(Math.random() * 256, Math.random() * 512, rand(2, 8), rand(1, 3));
  }
  eg.fillStyle = '#000000';
  eg.fillRect(0, 0, 256, 512);
  const cols = 5, rows = 9, mx = 22, top = 26, bot = 96;
  const cw = (256 - mx * 2) / cols, ch = (512 - top - bot) / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = mx + c * cw + cw * 0.16, y = top + r * ch + ch * 0.18;
      const w = cw * 0.68, h = ch * 0.62;
      mg.fillStyle = '#262c38';
      mg.fillRect(x, y, w, h);
      mg.strokeStyle = '#191d26';
      mg.lineWidth = 3;
      mg.strokeRect(x, y, w, h);
      const q = Math.random();
      eg.fillStyle = q < 0.30 ? '#ffd9a0' : q < 0.38 ? '#7fd8e8' : '#000000';
      eg.fillRect(x + 2, y + 2, w - 4, h - 4);
    }
  }
  // первый этаж: витрины и неон
  mg.fillStyle = '#6e6a62';
  mg.fillRect(0, 512 - bot, 256, bot);
  eg.fillStyle = '#22d3ee';
  eg.fillRect(30, 512 - bot + 30, 60, 10);
  eg.fillStyle = '#ff4fd8';
  eg.fillRect(140, 512 - bot + 22, 80, 8);
  eg.fillStyle = '#ffd166';
  eg.fillRect(70, 512 - bot + 62, 110, 8);
  return { map: toTex(mc), emissive: toTex(ec) };
}
const FACADE_TINTS = [0xb59a8a, 0x9aa5b5, 0xb3b096, 0x8f8a96];
const facadeMats = [0, 1, 2, 3].map((i) => {
  const f = facadePair();
  return new THREE.MeshStandardMaterial({
    color: FACADE_TINTS[i], map: f.map, roughness: 0.9, metalness: 0.05,
    emissiveMap: f.emissive, emissive: 0xffffff, emissiveIntensity: 0.9
  });
});

function buildStreet() {
  function slab(w, h, d, x, y, z, color) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M(color, 0.95, 0.02));
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  }
  // передняя улица: тротуар, бордюр, асфальт с разметкой
  slab(30, 0.14, 2.3, 0, 0.07, 5.35, 0x3f434e);
  slab(30, 0.2, 0.2, 0, 0.1, 6.55, 0x565b66);
  slab(30, 0.08, 6.2, 0, 0.04, 9.6, 0x17191f);
  slab(30, 0.14, 1.6, 0, 0.07, 13.5, 0x3a3e48);
  for (let i = 0; i < 9; i++) slab(1.3, 0.03, 0.16, -10.4 + i * 2.6, 0.09, 9.6, 0xcfd4dd);
  // левая улица
  slab(2.3, 0.14, 14, -8.35, 0.07, 0, 0x3f434e);
  slab(0.2, 0.2, 14, -9.6, 0.1, 0, 0x565b66);
  slab(6.0, 0.08, 14, -12.7, 0.04, 0, 0x17191f);
  slab(1.6, 0.14, 14, -15.9, 0.07, 0, 0x3a3e48);
  for (let i = 0; i < 6; i++) slab(0.16, 0.03, 1.3, -12.7, 0.09, -5.2 + i * 2.1, 0xcfd4dd);
  // правая улица
  slab(2.0, 0.14, 12, 8.2, 0.07, -0.5, 0x3f434e);
  slab(5.5, 0.08, 12, 11.0, 0.04, -0.5, 0x17191f);
  slab(1.5, 0.14, 12, 13.9, 0.07, -0.5, 0x3a3e48);
  for (let i = 0; i < 5; i++) slab(0.16, 0.03, 1.3, 11.0, 0.09, -4.2 + i * 2.1, 0xcfd4dd);

  // ---- дома напротив и по бокам (10 штук) ----
  function makeBuilding(x, z, w, d, h, v, alongZ = false) {
    const sx = alongZ ? d : w, sz = alongZ ? w : d;
    const body = new THREE.Mesh(new THREE.BoxGeometry(sx, h, sz), facadeMats[v]);
    body.position.set(x, h / 2, z);
    scene.add(body);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.35, 0.3, sz + 0.35), M(0x1a1d26, 0.95, 0.05));
    roof.position.set(x, h + 0.12, z);
    scene.add(roof);
    if (Math.random() < 0.6) {
      const ac = new THREE.Mesh(new THREE.BoxGeometry(rand(0.6, 1.2), 0.5, rand(0.6, 1.0)), M(0x30343f, 0.8, 0.3));
      ac.position.set(x + rand(-sx / 3, sx / 3), h + 0.5, z + rand(-sz / 3, sz / 3));
      scene.add(ac);
    }
    if (Math.random() < 0.45) {
      const ax = x + rand(-sx / 4, sx / 4), az = z + rand(-sz / 4, sz / 4);
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 1.4, 6), M(0x22252e, 0.6, 0.5));
      ant.position.set(ax, h + 0.9, az);
      scene.add(ant);
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff4f4f }));
      dot.position.set(ax, h + 1.62, az);
      scene.add(dot);
    }
  }
  makeBuilding(-9.8, 16.3, 4.6, 4, 8, 0);
  makeBuilding(-4.5, 16.55, 5.5, 4.5, 6, 1);
  makeBuilding(1.2, 16.3, 5.5, 4, 9.5, 2);   // на его фасаде — билборд «Полимер-Мега»
  makeBuilding(7.6, 16.55, 6.0, 4.5, 7, 3);
  makeBuilding(13.2, 16.3, 5.0, 4, 10, 0);
  makeBuilding(-18.3, -4.5, 5, 4.5, 7, 1, true);
  makeBuilding(-18.3, 0.6, 5.6, 4, 9, 2, true);
  makeBuilding(-18.3, 6.0, 4.4, 4, 6, 3, true);
  makeBuilding(17.8, -2.2, 6, 4.5, 8, 2, true);
  makeBuilding(17.8, 3.6, 5, 4, 6.5, 0, true);

  // ---- дальний план: силуэты башен в тумане ----
  function makeSilhouette(x, z, w, d, h) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: 0x151226 }));
    m.position.set(x, h / 2, z);
    scene.add(m);
  }
  makeSilhouette(-26, 34, 6, 5, 16);
  makeSilhouette(-16, 40, 8, 6, 20);
  makeSilhouette(-4, 36, 7, 5, 14);
  makeSilhouette(7, 42, 9, 6, 22);
  makeSilhouette(18, 35, 6, 5, 17);
  makeSilhouette(27, 30, 7, 6, 13);
  makeSilhouette(-32, 12, 6, 6, 18);
  makeSilhouette(33, 8, 7, 6, 15);

  // ---- градиентный купол неба + звёзды ----
  const [sc, sg] = makeCanvas(8, 512);
  const grad = sg.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#0a0d26');
  grad.addColorStop(0.42, '#1c1740');
  grad.addColorStop(0.64, '#34265c');
  grad.addColorStop(0.82, '#4a3873');
  grad.addColorStop(1.0, '#6a4a8e');
  sg.fillStyle = grad;
  sg.fillRect(0, 0, 8, 512);
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(70, 32, 16),
    new THREE.MeshBasicMaterial({ map: toTex(sc), side: THREE.BackSide, fog: false })
  );
  scene.add(sky);
  const starPos = [];
  for (let i = 0; i < 90; i++) {
    const a = Math.random() * Math.PI * 2;
    const p = 0.15 + Math.random() * 0.85;
    starPos.push(64 * Math.sin(p) * Math.cos(a), 64 * Math.cos(p), 64 * Math.sin(p) * Math.sin(a));
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({
    color: 0xcfd6ff, size: 0.45, transparent: true, opacity: 0.85, fog: false, depthWrite: false
  })));

  // ---- фонари ----
  function makeLamp(x, z, dirX, dirZ, withLight) {
    const g = new THREE.Group();
    g.position.set(x, 0.14, z);
    const poleMat = M(0x2a2e38, 0.6, 0.6);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3.4, 8), poleMat);
    pole.position.y = 1.7;
    g.add(pole);
    const alongZ = dirZ !== 0;
    const arm = new THREE.Mesh(
      alongZ ? new THREE.BoxGeometry(0.06, 0.06, 0.9) : new THREE.BoxGeometry(0.9, 0.06, 0.06),
      poleMat
    );
    arm.position.set(dirX * 0.45, 3.36, dirZ * 0.45);
    g.add(arm);
    const head = new THREE.Mesh(
      alongZ ? new THREE.BoxGeometry(0.2, 0.09, 0.4) : new THREE.BoxGeometry(0.4, 0.09, 0.2),
      poleMat
    );
    head.position.set(dirX * 0.88, 3.33, dirZ * 0.88);
    g.add(head);
    const bulb = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.16), new THREE.MeshBasicMaterial({ color: 0xffd9a0, side: THREE.DoubleSide }));
    bulb.rotation.x = Math.PI / 2;
    bulb.position.set(dirX * 0.88, 3.27, dirZ * 0.88);
    g.add(bulb);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffc890, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.setScalar(1.0);
    glow.position.set(dirX * 0.88, 3.3, dirZ * 0.88);
    g.add(glow);
    if (withLight) {
      const pl = new THREE.PointLight(0xffb066, 20, 11, 2);
      pl.position.set(dirX * 0.88, 3.15, dirZ * 0.88);
      g.add(pl);
    }
    scene.add(g);
  }
  makeLamp(-2.5, 5.6, 0, 1, true);
  makeLamp(6.2, 5.6, 0, 1, false);
  makeLamp(-8.9, 1.5, -1, 0, false);
  makeLamp(9.5, -1.0, 1, 0, false);

  // ---- деревья, кусты, скамейка, урна ----
  function makeTree(x, z, s) {
    const g = new THREE.Group();
    g.position.set(x, 0.14, z);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09 * s, 0.14 * s, 1.1 * s, 7), M(0x4a3626, 0.9, 0.05));
    trunk.position.y = 0.55 * s;
    g.add(trunk);
    const leafMat = M(0x2e5d3a, 1, 0);
    const c1 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55 * s, 0), leafMat);
    c1.position.y = 1.35 * s;
    g.add(c1);
    const c2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4 * s, 0), leafMat);
    c2.position.set(0.3 * s, 1.75 * s, 0.1 * s);
    g.add(c2);
    const c3 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32 * s, 0), leafMat);
    c3.position.set(-0.28 * s, 1.6 * s, -0.12 * s);
    g.add(c3);
    scene.add(g);
  }
  makeTree(2.6, 5.35, 1.0);
  makeTree(-8.6, -2.8, 0.9);
  function makeBush(x, z, s) {
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3 * s, 0), M(0x35634a, 1, 0));
    b.position.set(x, 0.14 + 0.22 * s, z);
    b.scale.y = 0.75;
    scene.add(b);
  }
  makeBush(-0.6, 5.2, 1);
  makeBush(3.6, 5.15, 0.8);
  makeBush(-8.8, 2.5, 1.1);

  const bench = new THREE.Group();
  bench.position.set(4.6, 0.14, 5.35);
  const wood = M(0x6e5138, 0.85, 0.05);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.07, 0.42), wood);
  seat.position.y = 0.45;
  bench.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.34, 0.06), wood);
  back.position.set(0, 0.72, -0.19);
  back.rotation.x = -0.12;
  bench.add(back);
  for (const sx of [-0.6, 0.6]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.45, 0.4), M(0x22252e, 0.6, 0.4));
    leg.position.set(sx, 0.225, 0);
    bench.add(leg);
  }
  scene.add(bench);
  const urn = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.11, 0.5, 10), M(0x3a3f4a, 0.8, 0.2));
  urn.position.set(5.7, 0.39, 5.5);
  scene.add(urn);

  // ---- припаркованные машины ----
  function makeCar(x, z, color, rotY) {
    const g = new THREE.Group();
    g.position.set(x, 0.08, z);
    g.rotation.y = rotY;
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.5, 1.5), M(color, 0.5, 0.4));
    body.position.y = 0.52;
    g.add(body);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.45, 1.35), M(0x1a2530, 0.3, 0.6));
    cabin.position.set(-0.15, 0.95, 0);
    g.add(cabin);
    const wheelMat = M(0x11141a, 0.9, 0.1);
    for (const [wx, wz] of [[1.1, 0.72], [1.1, -0.72], [-1.1, 0.72], [-1.1, -0.72]]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.18, 12), wheelMat);
      w.rotation.x = Math.PI / 2;
      w.position.set(wx, 0.28, wz);
      g.add(w);
    }
    scene.add(g);
  }
  makeCar(1.2, 7.3, 0xc0504a, 0);
  makeCar(-12.4, 2.6, 0x3f6ac0, Math.PI / 2);

  // ---- рекламный щит «Полимер-Мега» на доме напротив ----
  function billboardTexture() {
    const [c, g] = makeCanvas(1024, 320);
    g.fillStyle = '#0d0716';
    g.fillRect(0, 0, 1024, 320);
    g.strokeStyle = '#ff4fd8';
    g.lineWidth = 10;
    g.strokeRect(14, 14, 996, 292);
    g.textAlign = 'center';
    g.shadowColor = '#ff4fd8';
    g.shadowBlur = 42;
    g.fillStyle = '#ff6fe0';
    g.font = '900 118px "Segoe UI", Arial, sans-serif';
    g.fillText('ПОЛИМЕР-МЕГА', 512, 148);
    g.shadowColor = '#22d3ee';
    g.shadowBlur = 16;
    g.fillStyle = '#7fe6f2';
    g.font = '700 40px "Segoe UI", Arial, sans-serif';
    g.fillText('КУПИМ ВАШ КВАРТАЛ. ДОРОГО.', 512, 238);
    return toTex(c);
  }
  const bbFrame = new THREE.Mesh(new THREE.BoxGeometry(6.0, 2.2, 0.12), M(0x1a0f22, 0.7, 0.3));
  bbFrame.position.set(1.2, 6.4, 14.36);
  scene.add(bbFrame);
  const bbPlane = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.75), new THREE.MeshBasicMaterial({ map: billboardTexture() }));
  bbPlane.rotation.y = Math.PI;
  bbPlane.position.set(1.2, 6.4, 14.27);
  scene.add(bbPlane);

  // неоновые вывески на домах левой улицы
  const neonSign1 = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.55), new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
  neonSign1.rotation.y = Math.PI / 2;
  neonSign1.position.set(-16.0, 2.4, -4.5);
  scene.add(neonSign1);
  const neonSign2 = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.5), new THREE.MeshBasicMaterial({ color: 0xff4f9e }));
  neonSign2.rotation.y = Math.PI / 2;
  neonSign2.position.set(-16.25, 2.0, 1.3);
  scene.add(neonSign2);
}
buildStreet();

// ---- скрытая подсветка подвала (финал) ----
const basement = new THREE.Group();
basement.visible = false;
scene.add(basement);
function basementStrip(w, d, x, z) {
  const s = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), new THREE.MeshBasicMaterial({ color: 0x9d4edd }));
  s.position.set(x, 0.02, z);
  basement.add(s);
}
basementStrip(ROOM.x - 1, 0.06, 0, -3.5);
basementStrip(ROOM.x - 1, 0.06, 0, 3.5);
basementStrip(0.06, ROOM.z - 1, -6.5, 0);
basementStrip(0.06, ROOM.z - 1, 6.5, 0);
const basementLight = new THREE.PointLight(0xb249f8, 0, 22, 2);
basementLight.position.set(0, 0.6, 0);
scene.add(basementLight);

/* ---------------- Принтер ---------------- */
const PRINTER_SLOTS = [{ x: 0.5, z: -1.0 }, { x: -1.6, z: -1.25 }];
const BED_TOP = 0.655;
const GANTRY_IDLE_Y = 1.59;

const printers = [];

function buildPrinterAsset(x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const dark = M(0x1c2027, 0.55, 0.35);
  const frameMat = M(0x8f98a6, 0.35, 0.75);
  const brass = M(0xb8860b, 0.35, 0.85);

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.24, 1.5), dark);
  base.position.y = 0.12;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    g.add(mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.05, 12), M(0x0f1116, 0.8, 0.2), sx * 0.76, 0.025, sz * 0.66));
  }

  // LCD-экран с процедурной текстурой
  const [lc, lctx] = makeCanvas(256, 128);
  const lcdTex = toTex(lc);
  const lcdMats = [
    M(0x10131a, 0.6, 0.2), M(0x10131a, 0.6, 0.2), M(0x10131a, 0.6, 0.2),
    M(0x10131a, 0.6, 0.2), new THREE.MeshBasicMaterial({ map: lcdTex }), M(0x10131a, 0.6, 0.2)
  ];
  const lcd = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.03), lcdMats);
  lcd.position.set(0.55, 0.26, 0.76);
  lcd.rotation.x = -0.55;
  g.add(lcd);
  const knob = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.025, 14), frameMat, 0.3, 0.26, 0.79);
  knob.rotation.z = Math.PI / 2;
  g.add(knob);

  // нагревательный стол
  g.add(mesh(new THREE.BoxGeometry(0.3, 0.36, 0.24), dark, 0, 0.44, -0.36));
  const bedPlate = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.05, 1.04), M(0x22262e, 0.4, 0.6));
  bedPlate.position.y = 0.62;
  bedPlate.receiveShadow = true;
  g.add(bedPlate);
  const bedSurface = new THREE.Mesh(
    new THREE.BoxGeometry(0.98, 0.014, 0.98),
    new THREE.MeshStandardMaterial({ map: bedTex, roughness: 0.5, metalness: 0.3 })
  );
  bedSurface.position.y = BED_TOP - 0.002;
  bedSurface.receiveShadow = true;
  g.add(bedSurface);

  // 4 вертикальные стойки
  const postGeo = new THREE.BoxGeometry(0.06, 1.72, 0.06);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const post = mesh(postGeo, frameMat, sx * 0.72, 1.1, sz * 0.62);
    g.add(post);
  }
  const barX = new THREE.BoxGeometry(1.5, 0.05, 0.05);
  const barZ = new THREE.BoxGeometry(0.05, 0.05, 1.3);
  for (const sz of [-0.62, 0.62]) g.add(mesh(barX, frameMat, 0, 1.975, sz));
  for (const sx of [-0.72, 0.72]) g.add(mesh(barZ, frameMat, sx, 1.975, 0));
  const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.012, 1.1), new THREE.MeshBasicMaterial({ color: 0x1f6f8f }));
  ledStrip.position.y = 1.94;
  g.add(ledStrip);

  // гантрия (движется по Z) + каретка (движется по X)
  const gantry = new THREE.Group();
  gantry.position.set(0, GANTRY_IDLE_Y, 0);
  g.add(gantry);
  for (const sx of [-0.72, 0.72]) {
    gantry.add(mesh(new THREE.BoxGeometry(0.1, 0.17, 0.1), dark, sx, 0, 0));
  }
  gantry.add(mesh(new THREE.BoxGeometry(1.44, 0.07, 0.06), frameMat, 0, 0, 0));

  const carriage = new THREE.Group();
  gantry.add(carriage);
  carriage.add(mesh(new THREE.BoxGeometry(0.15, 0.2, 0.13), dark, 0, -0.02, 0));
  carriage.add(mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.09, 14), frameMat, 0, -0.16, 0));
  const fan = mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.02, 14), M(0x2a313c, 0.5, 0.3), 0.06, -0.12, 0);
  fan.rotation.z = Math.PI / 2;
  carriage.add(fan);
  const nozzleMesh = mesh(new THREE.ConeGeometry(0.02, 0.05, 12), brass, 0, -0.225, 0);
  nozzleMesh.rotation.x = Math.PI;
  carriage.add(nozzleMesh);

  const nozzleLight = new THREE.PointLight(0xff8c3a, 0, 1.8, 2);
  nozzleLight.position.set(0, -0.24, 0);
  carriage.add(nozzleLight);

  const hotRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.3, 0.018, 10, 44),
    new THREE.MeshBasicMaterial({ color: 0xff7b1c, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  hotRing.rotation.x = Math.PI / 2;
  hotRing.visible = false;
  g.add(hotRing);

  // мишень калибровки на столе
  const calGuide = new THREE.Mesh(
    new THREE.RingGeometry(0.1, 0.14, 32),
    new THREE.MeshBasicMaterial({ color: 0x7fe6f2, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
  );
  calGuide.rotation.x = -Math.PI / 2;
  calGuide.position.y = BED_TOP + 0.006;
  calGuide.visible = false;
  g.add(calGuide);

  // индикатор над принтером: статус / прогресс / пауза (CanvasTexture-спрайт)
  const [indC, indCtx] = makeCanvas(256, 96);
  const indTex = toTex(indC);
  const indSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: indTex, transparent: true, depthWrite: false }));
  indSprite.scale.set(1.15, 0.43, 1);
  indSprite.position.set(0, 2.38, 0);
  indSprite.renderOrder = 20;
  g.add(indSprite);

  const clipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), BED_TOP);

  scene.add(g);
  return { group: g, gantry, carriage, nozzleMesh, nozzleLight, hotRing, lcdCtx: lctx, lcdTex, clipPlane, calGuide, home: { x, z }, indicator: { canvas: indC, ctx: indCtx, tex: indTex, sprite: indSprite } };
}

function addPrinter(slot) {
  const s = PRINTER_SLOTS[slot];
  const p = buildPrinterAsset(s.x, s.z);
  p.slot = slot;
  p.id = slot;
  p.num = slot + 1;
  p.name = 'П' + (slot + 1);
  p.isOwned = true;
  // независимое состояние принтера (синхронизируется из задания в syncPrinterState)
  p.status = 'idle';        // idle | calibrating | printing | paused | done
  p.currentJob = null;
  p.progress = 0;
  p.quality = 0;
  p.defects = 0;
  p.temperatureState = 'idle'; // idle | manual | autopilot
  printers.push(p);
  return p;
}
addPrinter(0);

let activePrinter = printers[0];
function setActivePrinter(p) {
  if (activePrinter !== p) {
    activePrinter = p;
    applyHold(); // температура теперь управляет заданием нового активного принтера
    updatePanel();
  }
  updateSelectRing();
}

// кольцо выбора активного принтера на полу
const selectRing = new THREE.Mesh(
  new THREE.TorusGeometry(1.05, 0.018, 8, 48),
  new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })
);
selectRing.rotation.x = Math.PI / 2;
scene.add(selectRing);
function updateSelectRing() {
  selectRing.position.set(activePrinter.home.x, 0.03, activePrinter.home.z);
}
updateSelectRing();

function printerStatusLabel(p) {
  const job = p.currentJob;
  switch (p.status) {
    case 'calibrating': return { text: 'Калибровка 🎯', color: '#ffd166' };
    case 'printing': {
      const pct = Math.floor((p.progress || 0) * 100);
      const auto = !!job && job.printer !== activePrinter;
      return { text: (auto ? 'Автопилот ' : 'Печать ') + pct + '%', color: auto ? '#5eead4' : '#22d3ee' };
    }
    case 'paused': return { text: '⚠ ПАУЗА', color: '#f87171' };
    case 'done': return { text: 'Готово ✅', color: '#3ddc84' };
    default: return { text: 'Свободен', color: '#9fb4c8' };
  }
}

function drawPrinterIndicator(p) {
  const ind = p.indicator;
  if (!ind) return;
  const g = ind.ctx;
  const label = printerStatusLabel(p);
  g.clearRect(0, 0, 256, 96);
  rr(g, 6, 14, 244, 68, 16);
  g.fillStyle = 'rgba(8,12,18,0.82)';
  g.fill();
  g.strokeStyle = label.color;
  g.lineWidth = 4;
  g.stroke();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#e8f2fa';
  g.font = 'bold 30px "Segoe UI", Arial, sans-serif';
  g.fillText(p.name, 128, 34);
  g.fillStyle = label.color;
  g.font = 'bold 25px "Segoe UI", Arial, sans-serif';
  g.fillText(label.text, 128, 64);
  ind.tex.needsUpdate = true;
}

// держим служебные поля принтера в актуальном состоянии по его заданию
function syncPrinterState(p) {
  if (!p) return;
  const job = jobOnPrinter(p) || null;
  p.currentJob = job;
  p.defects = job ? job.defects.length : 0;
  if (!job) {
    p.status = 'idle';
    p.progress = 0;
    p.quality = 0;
    p.temperatureState = 'idle';
  } else {
    p.status = job.state === 'ready' ? 'done' : job.state;
    p.progress = job.state === 'calibrating' ? 0 : clamp(job.elapsed / job.dur, 0, 1);
    p.quality = Math.floor(job.quality || 0);
    p.temperatureState = job.state !== 'printing'
      ? 'idle'
      : (p === activePrinter ? 'manual' : 'autopilot');
  }
  drawPrinterIndicator(p);
}

function syncAllPrinters() { printers.forEach(syncPrinterState); }

function drawLCD(p, mode, pct = 0, plasticName = '') {
  const g = p.lcdCtx;
  g.fillStyle = '#05131c';
  g.fillRect(0, 0, 256, 128);
  g.strokeStyle = '#0e3a4a';
  g.lineWidth = 6;
  g.strokeRect(3, 3, 250, 122);
  g.textAlign = 'center';
  if (mode === 'idle') {
    g.fillStyle = '#19e0ff';
    g.font = 'bold 30px monospace';
    g.fillText('ГОТОВ', 128, 56);
    g.fillStyle = '#0e7f9e';
    g.font = '17px monospace';
    g.fillText('СЛОЙ ЗА СЛОЕМ', 128, 92);
  } else if (mode === 'print') {
    g.fillStyle = '#19e0ff';
    g.font = 'bold 27px monospace';
    g.fillText('ПЕЧАТЬ ' + Math.floor(pct * 100) + '%', 128, 48);
    g.fillStyle = '#0e2a3a';
    g.fillRect(28, 66, 200, 18);
    g.fillStyle = '#19e0ff';
    g.fillRect(28, 66, 200 * pct, 18);
    g.fillStyle = '#0e9fc0';
    g.font = '15px monospace';
    g.fillText(plasticName, 128, 110);
  } else if (mode === 'pause') {
    g.fillStyle = '#f87171';
    g.font = 'bold 34px monospace';
    g.fillText('⚠ ПАУЗА', 128, 54);
    g.fillStyle = '#b91c1c';
    g.font = '16px monospace';
    g.fillText('ТРЕБУЕТСЯ ВНИМАНИЕ', 128, 90);
  } else if (mode === 'done') {
    g.fillStyle = '#ffd166';
    g.font = 'bold 32px monospace';
    g.fillText('ГОТОВО!', 128, 60);
    g.fillStyle = '#b8860b';
    g.font = '16px monospace';
    g.fillText('ВЫДАЙТЕ ЗАКАЗ', 128, 95);
  }
  p.lcdTex.needsUpdate = true;
}
drawLCD(activePrinter, 'idle');

/* ---------------- Процедурные модели предметов ---------------- */
function buildOrganizer(p) {
  const g = new THREE.Group();
  const pm = PM(p);
  const t = 0.028, s = 0.36, h = 0.19;
  g.add(mesh(new THREE.BoxGeometry(s, 0.05, s), pm, 0, 0.025, 0));
  g.add(mesh(new THREE.BoxGeometry(s, h, t), pm, 0, 0.05 + h / 2, -(s - t) / 2));
  g.add(mesh(new THREE.BoxGeometry(s, h, t), pm, 0, 0.05 + h / 2, (s - t) / 2));
  g.add(mesh(new THREE.BoxGeometry(t, h, s - 2 * t), pm, -(s - t) / 2, 0.05 + h / 2, 0));
  g.add(mesh(new THREE.BoxGeometry(t, h, s - 2 * t), pm, (s - t) / 2, 0.05 + h / 2, 0));
  g.add(mesh(new THREE.BoxGeometry(s - 2 * t, h, 0.02), pm, 0, 0.05 + h / 2, 0));
  g.add(mesh(new THREE.BoxGeometry(0.02, h, s - 2 * t), pm, 0, 0.05 + h / 2, 0));
  return g;
}

function gearShape(teeth = 10, rOuter = 0.33, rInner = 0.24) {
  const s = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;
  let first = true;
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    const pts = [
      [a + step * 0.02, rInner],
      [a + step * 0.18, rInner],
      [a + step * 0.32, rOuter],
      [a + step * 0.5, rOuter],
      [a + step * 0.68, rOuter],
      [a + step * 0.82, rInner]
    ];
    for (const [ang, r] of pts) {
      const x = Math.cos(ang) * r;
      const y = Math.sin(ang) * r;
      if (first) { s.moveTo(x, y); first = false; }
      else s.lineTo(x, y);
    }
  }
  s.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, 0.13, 0, Math.PI * 2, true);
  s.holes.push(hole);
  return s;
}

function buildGear(p) {
  const g = new THREE.Group();
  const pm = PM(p);
  // зубчатый диск через ExtrudeGeometry: профиль-шестерня + фаска + отверстие
  const geo = new THREE.ExtrudeGeometry(gearShape(), {
    depth: 0.085, bevelEnabled: true,
    bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 2, curveSegments: 16
  });
  const plate = new THREE.Mesh(geo, pm);
  plate.rotation.x = -Math.PI / 2;
  plate.position.y = 0.012; // толщина фаски, чтобы диск лёг на стол
  plate.castShadow = true;
  g.add(plate);
  const H = 0.085 + 0.024; // глубина + две фаски
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const spoke = mesh(new THREE.BoxGeometry(0.17, H + 0.02, 0.055), pm, Math.cos(a) * 0.155, H / 2, Math.sin(a) * 0.155);
    spoke.rotation.y = -a;
    g.add(spoke);
  }
  g.add(mesh(new THREE.CylinderGeometry(0.075, 0.075, H + 0.04, 18), pm, 0, (H + 0.04) / 2, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, H + 0.06, 14), M(0x20242c, 0.4, 0.6), 0, (H + 0.06) / 2, 0));
  return g;
}

function buildVase(p) {
  const g = new THREE.Group();
  const pm = PM(p, { side: THREE.DoubleSide });
  const prof = [
    [0.015, 0], [0.09, 0.01], [0.14, 0.06], [0.17, 0.13], [0.15, 0.20],
    [0.10, 0.27], [0.09, 0.33], [0.12, 0.40], [0.145, 0.47], [0.135, 0.50]
  ].map(([r, y]) => new THREE.Vector2(r, y));
  g.add(mesh(new THREE.LatheGeometry(prof, 42), pm, 0, 0, 0));
  const ribRs = [0.168, 0.152, 0.092, 0.123, 0.144];
  const ribYs = [0.13, 0.20, 0.27, 0.40, 0.47];
  for (let i = 0; i < ribRs.length; i++) {
    const rib = mesh(new THREE.TorusGeometry(ribRs[i], 0.012, 8, 40), PM(p), 0, ribYs[i], 0);
    rib.rotation.x = Math.PI / 2;
    g.add(rib);
  }
  return g;
}

function buildMug(p) {
  const g = new THREE.Group();
  const pm = PM(p, { side: THREE.DoubleSide });
  const prof = [
    new THREE.Vector2(0.048, 0), new THREE.Vector2(0.085, 0.004),
    new THREE.Vector2(0.092, 0.05), new THREE.Vector2(0.088, 0.13),
    new THREE.Vector2(0.095, 0.165), new THREE.Vector2(0.093, 0.175)
  ];
  g.add(mesh(new THREE.LatheGeometry(prof, 30), pm, 0, 0, 0));
  const rim = mesh(new THREE.TorusGeometry(0.09, 0.008, 8, 28), M(0xd4a017, 0.3, 0.8), 0, 0.175, 0);
  rim.rotation.x = Math.PI / 2;
  g.add(rim);
  const handle = mesh(new THREE.TorusGeometry(0.042, 0.011, 8, 22, Math.PI * 1.25), PM(p), 0.093, 0.095, 0);
  handle.rotation.set(0, Math.PI / 2, -Math.PI / 2.6);
  g.add(handle);
  // «медаль» лучшего мастера
  const badge = mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.008, 16), M(0xd4a017, 0.3, 0.7, { emissive: 0x664400, emissiveIntensity: 0.4 }), 0.05, 0.09, 0.075);
  badge.rotation.x = Math.PI / 2;
  g.add(badge);
  return g;
}

function buildCat(p) {
  const g = new THREE.Group();
  const pm = PM(p);
  g.add(mesh(new THREE.CapsuleGeometry(0.13, 0.16, 6, 14), pm, 0, 0.2, 0));
  g.add(mesh(new THREE.SphereGeometry(0.115, 18, 14), pm, 0, 0.42, 0.01));
  for (const sx of [-1, 1]) {
    const ear = mesh(new THREE.ConeGeometry(0.042, 0.075, 4), pm, sx * 0.065, 0.52, 0);
    ear.rotation.z = -sx * 0.22;
    g.add(ear);
  }
  const dark = M(0x1a1d24, 0.35, 0.3);
  for (const sx of [-1, 1]) {
    g.add(mesh(new THREE.SphereGeometry(0.014, 8, 8), dark, sx * 0.045, 0.44, 0.1));
  }
  const muzzle = mesh(new THREE.SphereGeometry(0.05, 12, 10), M(0xf5f0e6, 0.7), 0, 0.4, 0.09);
  muzzle.scale.set(1, 0.8, 0.9);
  g.add(muzzle);
  g.add(mesh(new THREE.SphereGeometry(0.012, 8, 8), M(0xd66f6f, 0.6), 0, 0.425, 0.135));
  const tail = mesh(new THREE.TorusGeometry(0.09, 0.024, 8, 24, Math.PI * 1.15), pm, -0.1, 0.13, -0.09);
  tail.rotation.set(Math.PI / 2.2, 0.4, 0.9);
  g.add(tail);
  const black = M(0x14161c, 0.4, 0.25);
  g.add(mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.014, 20), black, 0, 0.505, -0.01));
  g.add(mesh(new THREE.CylinderGeometry(0.095, 0.105, 0.105, 20), black, 0, 0.56, -0.01));
  g.add(mesh(new THREE.CylinderGeometry(0.098, 0.098, 0.02, 20), M(0xd4a017, 0.35, 0.6), 0, 0.525, -0.01));
  const tie = mesh(new THREE.ConeGeometry(0.035, 0.09, 4), M(0xc23b3b, 0.5), 0, 0.315, 0.115);
  tie.rotation.x = Math.PI;
  g.add(tie);
  g.add(mesh(new THREE.BoxGeometry(0.035, 0.03, 0.02), M(0x9f2d2d, 0.5), 0, 0.355, 0.115));
  // монокль: золотая оправа вокруг правого глаза
  const monocle = mesh(new THREE.TorusGeometry(0.024, 0.005, 8, 20), M(0xd4a017, 0.3, 0.8), 0.045, 0.44, 0.112);
  g.add(monocle);
  g.add(mesh(new THREE.CircleGeometry(0.02, 16), new THREE.MeshStandardMaterial({ color: 0xbfd8e8, roughness: 0.1, metalness: 0.3, transparent: true, opacity: 0.45 }), 0.045, 0.44, 0.114));
  return g;
}

function buildDrone(p) {
  const g = new THREE.Group();
  const pm = PM(p);
  const body = mesh(new THREE.SphereGeometry(0.16, 18, 14), pm, 0, 0.16, 0);
  body.scale.set(1.25, 0.7, 1.25);
  g.add(body);
  g.add(mesh(new THREE.SphereGeometry(0.09, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), M(0x1b2b3a, 0.15, 0.7), 0, 0.2, 0));
  g.add(mesh(new THREE.SphereGeometry(0.035, 12, 10), M(0x0e1116, 0.2, 0.8), 0, 0.13, 0.2));
  const led = M(0x39ff88, 0.3, 0, { emissive: 0x39ff88, emissiveIntensity: 1.2 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const ax = Math.cos(a), az = Math.sin(a);
    const arm = mesh(new THREE.BoxGeometry(0.045, 0.03, 0.19), pm, ax * 0.24, 0.15, az * 0.24);
    arm.rotation.y = -a;
    g.add(arm);
    const ring = mesh(new THREE.TorusGeometry(0.085, 0.014, 8, 28), pm, ax * 0.37, 0.16, az * 0.37);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    g.add(mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.012, 18), M(0x2b3542, 0.5, 0.4), ax * 0.37, 0.155, az * 0.37));
    g.add(mesh(new THREE.SphereGeometry(0.016, 8, 8), led, ax * 0.37, 0.135, az * 0.37));
  }
  g.add(mesh(new THREE.BoxGeometry(0.14, 0.03, 0.2), M(0x20242c, 0.5, 0.3), 0, 0.075, 0));
  return g;
}

function buildCrystal(p) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.05, 24), M(0x23262e, 0.5, 0.5), 0, 0.025, 0));
  const emis = PLASTICS[p].glow ? PLASTICS[p].glow : 0x27e0c0;
  const crystalMat = new THREE.MeshStandardMaterial({
    color: emis, roughness: 0.15, metalness: 0.1,
    emissive: emis, emissiveIntensity: 1.1, flatShading: true
  });
  const crystal = mesh(new THREE.IcosahedronGeometry(0.145, 0), crystalMat, 0, 0.2, 0);
  crystal.scale.set(0.85, 1.5, 0.85);
  g.add(crystal);
  g.add(mesh(new THREE.OctahedronGeometry(0.05, 0), crystalMat, 0, 0.42, 0));
  addGlow(g, emis, 0.75, 0.24);
  return g;
}

function buildKey(p) {
  const g = new THREE.Group();
  const pm = PM(p);
  g.add(mesh(new THREE.BoxGeometry(0.05, 0.34, 0.016), pm, 0, 0.17, 0));
  g.add(mesh(new THREE.TorusGeometry(0.07, 0.02, 10, 26), pm, 0, 0.385, 0));
  g.add(mesh(new THREE.BoxGeometry(0.065, 0.025, 0.016), pm, 0.045, 0.055, 0));
  g.add(mesh(new THREE.BoxGeometry(0.045, 0.02, 0.016), pm, 0.035, 0.025, 0));
  const runeMat = M(0x22d3ee, 0.3, 0.2, { emissive: 0x22d3ee, emissiveIntensity: 1.4 });
  for (let i = 0; i < 3; i++) {
    g.add(mesh(new THREE.BoxGeometry(0.052, 0.02, 0.02), runeMat, 0, 0.13 + i * 0.08, 0));
  }
  const ring1 = mesh(new THREE.TorusGeometry(0.05, 0.008, 8, 26), M(0xd4a017, 0.3, 0.8), 0, 0.24, 0);
  ring1.rotation.x = Math.PI / 2;
  g.add(ring1);
  const ring2 = mesh(new THREE.TorusGeometry(0.04, 0.007, 8, 26), runeMat, 0, 0.32, 0);
  ring2.rotation.x = Math.PI / 2;
  g.add(ring2);
  addGlow(g, 0x22d3ee, 0.55, 0.3);
  g.userData.tick = (t) => {
    ring1.rotation.set(Math.PI / 2, 0, t * 1.2);
    ring2.rotation.set(Math.PI / 2, 0, -t * 1.7);
  };
  return g;
}

function buildRing(p) {
  const g = new THREE.Group();
  const pm = PM(p);
  const ring = mesh(new THREE.TorusGeometry(0.185, 0.032, 12, 40), pm, 0, 0.2, 0);
  ring.rotation.x = Math.PI / 2;
  g.add(ring);
  const segMat = M(0x39424f, 0.45, 0.6);
  const glowMat = M(0x22d3ee, 0.3, 0.2, { emissive: 0x22d3ee, emissiveIntensity: 1.5 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const seg = mesh(new THREE.BoxGeometry(0.09, 0.045, 0.055), segMat, Math.cos(a) * 0.185, 0.2, Math.sin(a) * 0.185);
    seg.rotation.y = -a;
    g.add(seg);
    const ins = mesh(new THREE.BoxGeometry(0.05, 0.02, 0.03), glowMat, Math.cos(a) * 0.185, 0.235, Math.sin(a) * 0.185);
    ins.rotation.y = -a;
    g.add(ins);
  }
  g.add(mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.05, 20), pm, 0, 0.025, 0));
  addGlow(g, 0x22d3ee, 0.6, 0.22);
  g.userData.tick = (t) => { g.rotation.y = t * 0.6; };
  return g;
}

function buildOmega(p) {
  const g = new THREE.Group();
  const pm = PM(p);
  g.add(mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.08, 20), pm, 0, 0.04, 0));
  const mount = mesh(new THREE.TorusGeometry(0.135, 0.02, 10, 32), pm, 0, 0.24, 0);
  mount.rotation.x = Math.PI / 2;
  g.add(mount);
  const coreMat = M(0xff9d3c, 0.25, 0.1, { emissive: 0xff6a00, emissiveIntensity: 1.6 });
  const core = mesh(new THREE.IcosahedronGeometry(0.095, 0), coreMat, 0, 0.24, 0);
  g.add(core);
  const shellMat = M(0x2a3140, 0.3, 0.7, { transparent: true, opacity: 0.35 });
  const shell = mesh(new THREE.IcosahedronGeometry(0.135, 1), shellMat, 0, 0.24, 0);
  g.add(shell);
  const orbitMat = M(0xd4a017, 0.3, 0.8);
  const orbit1 = mesh(new THREE.TorusGeometry(0.155, 0.008, 8, 40), orbitMat, 0, 0.24, 0);
  const orbit2 = mesh(new THREE.TorusGeometry(0.17, 0.008, 8, 40), orbitMat, 0, 0.24, 0);
  g.add(orbit1);
  g.add(orbit2);
  const glow = addGlow(g, 0xff7b1c, 0.8, 0.24);
  g.userData.tick = (t) => {
    core.rotation.set(t * 0.8, t * 1.1, 0);
    coreMat.emissiveIntensity = 1.4 + Math.sin(t * 3) * 0.5;
    glow.material.opacity = 0.5 + Math.sin(t * 3) * 0.18;
    orbit1.rotation.set(Math.PI / 3, t * 0.9, 0);
    orbit2.rotation.set(-Math.PI / 3, 0, t * 1.2);
    shell.rotation.y = -t * 0.4;
  };
  return g;
}

const BUILDERS = {
  organizer: buildOrganizer,
  gear: buildGear,
  vase: buildVase,
  cat: buildCat,
  drone: buildDrone,
  crystal: buildCrystal,
  key: buildKey,
  ring: buildRing,
  omega: buildOmega,
  mug: buildMug
};

function buildPrintModel(order, printer) {
  const g = BUILDERS[order.id](order.plastic);
  g.scale.setScalar(ITEMS[order.id].scale);
  const wrap = new THREE.Group();
  wrap.add(g);
  wrap.updateMatrixWorld(true);
  // габариты считаем только по мешам (Sprite-свечение не должно раздувать модель)
  const box = new THREE.Box3();
  wrap.traverse((o) => {
    if (o.isMesh) box.expandByObject(o);
  });
  g.position.y = -box.min.y;
  wrap.updateMatrixWorld(true);
  wrap.traverse((o) => {
    if (o.material) {
      o.material.clippingPlanes = [printer.clipPlane];
      o.material.clipShadows = true;
    }
  });
  return { group: wrap, height: box.max.y - box.min.y };
}

function readyGlow(model) {
  const mats = new Set();
  model.traverse((o) => {
    if (o.isMesh && o.material && o.material.emissive) {
      const m = o.material;
      if (!m.userData._glowSaved) {
        m.userData._glowSaved = true;
        m.userData._baseEmissive = m.emissive.getHex();
        m.userData._baseIntensity = m.emissiveIntensity;
      }
      m.emissive.setHex(0xffa64d);
      m.emissiveIntensity = 0.35;
      mats.add(m);
    }
  });
  model.userData.glowMats = Array.from(mats);
}

/* ---------------- Частицы ---------------- */
const particles = [];
function spawnParticle(opts) {
  let p = particles.find((q) => !q.alive);
  if (!p) {
    if (particles.length > 140) return;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    scene.add(s);
    p = { sprite: s };
    particles.push(p);
  }
  p.alive = true;
  p.life = 0;
  p.maxLife = opts.life;
  p.vel = opts.vel;
  p.grav = opts.grav || 0;
  p.baseSize = opts.size;
  p.baseOpacity = opts.opacity !== undefined ? opts.opacity : 1;
  p.sprite.material.color.setHex(opts.color);
  p.sprite.material.blending = opts.normal ? THREE.NormalBlending : THREE.AdditiveBlending;
  p.sprite.material.opacity = p.baseOpacity;
  p.sprite.position.copy(opts.pos);
  p.sprite.scale.setScalar(opts.size);
  p.sprite.visible = true;
}
function updateParticles(dt) {
  for (const p of particles) {
    if (!p.alive) continue;
    p.life += dt;
    if (p.life >= p.maxLife) {
      p.alive = false;
      p.sprite.visible = false;
      continue;
    }
    const k = p.life / p.maxLife;
    p.vel.y -= p.grav * dt;
    p.sprite.position.addScaledVector(p.vel, dt);
    p.sprite.scale.setScalar(p.baseSize * (1 - k * 0.55));
    p.sprite.material.opacity = p.baseOpacity * (1 - k);
  }
}

const coins = [];
function spawnCoins(worldPos, amount) {
  const n = 8;
  for (let i = 0; i < n; i++) {
    const isText = i < 2;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: isText ? coinTexture('+' + fmt(amount)) : glowTex,
      color: isText ? 0xffffff : 0xffd166,
      transparent: true, depthWrite: false
    }));
    sprite.position.copy(worldPos).add(new THREE.Vector3(rand(-0.35, 0.35), rand(0, 0.3), rand(-0.2, 0.2)));
    sprite.scale.set(isText ? 0.55 : rand(0.12, 0.2), isText ? 0.28 : rand(0.12, 0.2), 1);
    scene.add(sprite);
    coins.push({
      sprite,
      vel: new THREE.Vector3(rand(-0.4, 0.4), rand(1.1, 1.7), rand(-0.3, 0.3)),
      life: 0, maxLife: rand(0.9, 1.5)
    });
  }
}
function updateCoins(dt) {
  for (let i = coins.length - 1; i >= 0; i--) {
    const c = coins[i];
    c.life += dt;
    if (c.life >= c.maxLife) {
      scene.remove(c.sprite);
      c.sprite.material.dispose();
      coins.splice(i, 1);
      continue;
    }
    const k = c.life / c.maxLife;
    c.vel.multiplyScalar(1 - 0.8 * dt);
    c.sprite.position.addScaledVector(c.vel, dt);
    c.sprite.material.opacity = 1 - k * k;
  }
}

function fireworksBurst() {
  const colors = [0x22d3ee, 0xffd166, 0xe14eff, 0x7bff4f, 0xff7b1c, 0xff4f6f];
  const pos = new THREE.Vector3(rand(-4, 4), rand(2.2, 3.6), rand(-2.5, 2.5));
  const color = pick(colors);
  for (let i = 0; i < 18; i++) {
    const dir = new THREE.Vector3(rand(-1, 1), rand(-0.2, 1), rand(-1, 1)).normalize();
    spawnParticle({
      pos, vel: dir.multiplyScalar(rand(1.5, 3.2)),
      life: rand(0.7, 1.2), size: rand(0.08, 0.16),
      color, opacity: 1, grav: 1.8
    });
  }
}

function disposeGroup(g) {
  g.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (m.map && m.map !== glowTex && m.map !== bedTex) m.map.dispose();
        m.dispose();
      }
    }
  });
}

/* ---------------- Клиенты ---------------- */
const CLIENT_PALETTES = [0x4f8cff, 0xff7b1c, 0x7bff4f, 0xffd166, 0xe14eff, 0xff4f6f, 0x2dd4bf];
const SKIN = [0xf2c9a0, 0xd9a066, 0x8c5a2b, 0xf5d5b5];

function buildClient(kind) {
  const group = new THREE.Group();
  const inner = new THREE.Group();
  group.add(inner);
  const coatColor = kind === 'professor' ? 0xe8e8e8 : pick(CLIENT_PALETTES);
  const coatMat = M(coatColor, 0.7, 0.05);
  const pants = M(0x2a3140, 0.8, 0.05);
  const legs = [];
  for (const sx of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(sx * 0.075, 0.44, 0);
    hip.add(mesh(new THREE.BoxGeometry(0.08, 0.42, 0.08), pants, 0, -0.21, 0));
    hip.add(mesh(new THREE.BoxGeometry(0.09, 0.05, 0.14), M(0x14161c, 0.7, 0.1), 0, -0.435, 0.02));
    inner.add(hip);
    legs.push(hip);
  }
  const torso = mesh(new THREE.CapsuleGeometry(0.17, 0.28, 6, 14), coatMat, 0, 0.72, 0);
  inner.add(torso);
  for (const sx of [-1, 1]) {
    const arm = mesh(new THREE.CapsuleGeometry(0.045, 0.22, 4, 10), coatMat, sx * 0.215, 0.72, 0);
    arm.rotation.z = sx * 0.14;
    inner.add(arm);
  }
  let headMat;
  if (kind === 'robot') {
    headMat = M(0x9aa4b2, 0.35, 0.6);
    const head = mesh(new THREE.BoxGeometry(0.24, 0.21, 0.22), headMat, 0, 1.06, 0);
    inner.add(head);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.02), new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
    visor.position.set(0, 1.07, 0.115);
    inner.add(visor);
    const antenna = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.13, 8), M(0x59636f, 0.4, 0.7), 0.07, 1.22, 0);
    inner.add(antenna);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff4f6f }));
    bulb.position.set(0.07, 1.3, 0);
    inner.add(bulb);
  } else {
    headMat = M(kind === 'professor' ? 0xf5d5b5 : pick(SKIN), 0.75, 0.02);
    const head = mesh(new THREE.SphereGeometry(0.14, 16, 12), headMat, 0, 1.06, 0);
    inner.add(head);
    const dark = M(0x1a1d24, 0.35, 0.3);
    for (const sx of [-1, 1]) {
      const eye = mesh(new THREE.SphereGeometry(0.016, 8, 8), dark, sx * 0.05, 1.08, 0.12);
      inner.add(eye);
    }
    if (kind === 'professor') {
      const hair = mesh(new THREE.SphereGeometry(0.145, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2.1), M(0xbfc6cf, 0.85), 0, 1.075, -0.01);
      inner.add(hair);
      for (const sx of [-1, 1]) {
        const lens = mesh(new THREE.TorusGeometry(0.045, 0.007, 8, 18), M(0x22262e, 0.4, 0.6), sx * 0.055, 1.07, 0.125);
        inner.add(lens);
      }
      inner.add(mesh(new THREE.BoxGeometry(0.025, 0.012, 0.01), M(0x22262e, 0.4, 0.6), 0, 1.07, 0.128));
      inner.add(mesh(new THREE.BoxGeometry(0.06, 0.03, 0.02), M(0xc23b3b, 0.5), 0, 0.925, 0.15));
    } else if (Math.random() < 0.5) {
      const capMat = M(pick(CLIENT_PALETTES), 0.7, 0.05);
      const dome = mesh(new THREE.SphereGeometry(0.13, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), capMat, 0, 1.13, 0);
      inner.add(dome);
      inner.add(mesh(new THREE.BoxGeometry(0.14, 0.02, 0.1), capMat, 0, 1.16, 0.16));
    } else {
      const hair = mesh(new THREE.SphereGeometry(0.145, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), M(pick([0x2c2620, 0x6b4423, 0xd4b26a, 0x8a8f98]), 0.85), 0, 1.09, -0.01);
      inner.add(hair);
    }
  }
  return { group, inner, legs };
}

function makeBubble() {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 256;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sprite.scale.set(1.6, 0.8, 1);
  sprite.position.set(0, 1.82, 0);
  return { sprite, canvas, tex };
}

const clients = [];
let selectedClient = null;
let pendingSpecial = null;

function ensureSelectedClient() {
  if (selectedClient && clients.includes(selectedClient) && !selectedClient.leaving && selectedClient.state !== 'happy') {
    return selectedClient;
  }
  const next = clients.find((c) => c.state === 'waiting' && !c.leaving)
    || clients.find((c) => !c.leaving && c.state !== 'happy')
    || null;
  selectedClient = next;
  return selectedClient;
}

function activeClient() { return ensureSelectedClient(); }

/* ---- ручной выбор пластика: игрок сам решает, из чего печатать ---- */
let chosenPlastic = null;
let chosenPlasticClient = null;

function effectivePlastic(client) {
  const c = client || activeClient();
  if (!c || !c.order) return null;
  if (chosenPlastic && chosenPlasticClient === c && PLASTICS[chosenPlastic]) return chosenPlastic;
  return c.order.plastic; // по умолчанию — рекомендуемый пластик заказа
}

function setChosenPlastic(pk) {
  if (!PLASTICS[pk]) return;
  chosenPlastic = pk;
  chosenPlasticClient = activeClient();
  updatePanel();
}

// значения заказа в пересчёте под пластик pk (order хранит значения для рекомендуемого)
function plasticReward(order, pk) {
  if (!order || !PLASTICS[pk] || !PLASTICS[order.plastic]) return 0;
  return Math.max(1, Math.floor(order.reward * PLASTICS[pk].rewardMult / PLASTICS[order.plastic].rewardMult + 1e-6));
}
function plasticCost(order, pk) {
  if (!order || !PLASTICS[pk] || !PLASTICS[order.plastic]) return 0;
  return Math.max(1, Math.ceil(order.cost * PLASTICS[pk].costMult / PLASTICS[order.plastic].costMult - 1e-9));
}
function plasticTime(order, pk) {
  if (!order || !PLASTICS[pk] || !PLASTICS[order.plastic]) return order ? order.time : 0;
  return +((order.time * PLASTICS[pk].timeMult / PLASTICS[order.plastic].timeMult)).toFixed(2);
}
// снимок «печатного» заказа под выбранный пластик — по нему живут задание, цена и возврат
function printOrderFor(order, pk) {
  return { ...order, plastic: pk, cost: plasticCost(order, pk), reward: plasticReward(order, pk), time: plasticTime(order, pk) };
}

function setActiveClient(c) {
  selectedClient = c;
  chosenPlastic = null; // для нового заказа снова рекомендуем пластик по умолчанию
  chosenPlasticClient = null;
  // активный принтер НЕ трогаем: его меняет только вкладка/клавиши/клик по 3D-принтеру
  updateSelectRing();
  updatePanel();
  renderQueue();
}

function makeOrder(item, elite = false, rush = false) {
  const timeMult = (state.upgrades.turbo1 ? 0.88 : 1) * (state.upgrades.turbo2 ? 0.88 : 1) * (state.upgrades.quantum ? 0.65 : 1);
  const cost = Math.ceil(item.cost * (state.upgrades.doser ? 0.75 : 1));
  // Термостол и витрина повышают награду только обычных заказов (сюжетные — по базовой цене)
  const ordinaryBonus = item.story
    ? 1
    : (state.upgrades.thermobed ? 1.1 : 1) * (state.upgrades.showcase ? 1.25 : 1);
  let reward = Math.floor(item.reward * ordinaryBonus * (elite ? 2.5 : 1));
  if (rush) reward *= 2;
  return {
    id: Object.keys(ITEMS).find((k) => ITEMS[k] === item),
    name: (elite ? 'Элитный · ' : '') + item.name,
    icon: item.icon,
    plastic: item.plastic,
    cost,
    time: +(item.time * timeMult).toFixed(2),
    reward,
    story: item.story || null,
    elite,
    rush
  };
}

function pickOrder() {
  const repLevel = currentReputationLevel();
  if (repLevel >= 3 && state.story.stage >= 2 && Math.random() < 0.18) {
    const h = pick(HUMOR);
    const o = makeOrder(ITEMS[h.item]);
    o.name = h.name;
    o.icon = h.icon;
    o.reward = Math.floor(o.reward * h.mult);
    return o;
  }
  if (state.completedOrders === 0 && state.story.stage === 0) return makeOrder(ITEMS.organizer);
  const pool = ['organizer', 'gear', 'vase', 'cat'];
  if (repLevel >= 2) pool.push('drone');
  if (repLevel >= 3) pool.push('crystal');
  const key = pick(pool);
  const elite = !!state.campaign.legend && Math.random() < (repLevel >= 5 ? 0.65 : 0.45);
  const rush = repLevel >= 4 && Math.random() < 0.15;
  return makeOrder(ITEMS[key], elite, rush);
}

function spawnClient() {
  if (clients.length >= 3) return false;
  const kind = pendingSpecial ? 'professor' : (Math.random() < 0.3 ? 'robot' : 'human');
  let order = null;
  let special = null;
  if (pendingSpecial) {
    const itemId = pendingSpecial === 'key' ? 'key' : pendingSpecial === 'ring' ? 'ring' : 'omega';
    order = makeOrder(ITEMS[itemId]);
    special = pendingSpecial;
    pendingSpecial = null;
  } else {
    order = pickOrder();
  }
  const c = buildClient(kind);
  c.kind = kind;
  c.order = order;
  c.special = special;
  c.state = 'entering';
  c.queueIdx = clients.length;
  c.path = [
    new THREE.Vector3(3.5, 0, 3.4),
    new THREE.Vector3(1.6, 0, 2.7),
    new THREE.Vector3(-3.4, 0, 2.35 + c.queueIdx * 0.55)
  ];
  c.pathIdx = 0;
  c.walkT = 0;
  c.happyT = 0;
  c.bubbleTimer = 0;
  if (special) {
    c.maxPatience = Infinity;
  } else if (order.rush) {
    c.maxPatience = 32;
  } else {
    c.maxPatience = (state.upgrades.showcase ? 80 : 60) + (currentReputationLevel() >= 4 ? 10 : 0);
  }
  c.patience = c.maxPatience;
  c.bubble = makeBubble();
  c.bubble.sprite.visible = false;
  c.group.add(c.bubble.sprite);
  c.group.position.copy(c.path[0]);
  c.group.rotation.y = Math.PI;
  scene.add(c.group);
  clients.push(c);
  drawBubble(c);
  if (!selectedClient) selectedClient = c;
  if (clients.length === 1 && jobs.length === 0) focusOn(FOCUS.counter.pos, FOCUS.counter.target, 1.6);
  checkRescue(c.order);
  renderQueue();
  updatePanel();
  return true;
}

function clientLeave(client, reason) {
  if (client.leaving) return;
  client.leaving = true;
  client.bubble.sprite.visible = false;
  client.state = 'leaving';
  client.path = [client.group.position.clone(), new THREE.Vector3(1.6, 0, 2.7), new THREE.Vector3(3.5, 0, 3.5)];
  client.pathIdx = 0;
  if (reason === 'angry') {
    const job = jobOfClient(client);
    if (job) {
      if (job.state === 'calibrating') {
        state.plastic[job.order.plastic] += job.order.cost;
        toast(`Заказ ${client.order.name} отменён: пластик возвращён полностью`, 'info');
      } else if (job.state === 'printing' || job.state === 'paused') {
        const refund = Math.floor(job.order.cost * 0.5);
        state.plastic[job.order.plastic] += refund;
        toast(`Печать остановлена, возвращено ${refund} ед. пластика`, 'info');
      } else {
        toast('Готовый заказ утилизирован', 'info');
      }
      endJob(job);
    }
    state.money = Math.max(0, state.money - 10);
    toast('😠 Клиент не дождался и ушёл: −10 💰 (репутация страдает)', 'error');
    updateTopbar();
  }
}

function removeClient(client) {
  scene.remove(client.group);
  client.bubble.tex.dispose();
  client.bubble.sprite.material.dispose();
  const i = clients.indexOf(client);
  if (i >= 0) clients.splice(i, 1);
  // пересчёт позиций в очереди
  clients.forEach((c, idx) => { c.queueIdx = idx; });
  for (const c of clients) {
    if (c.state === 'waiting') {
      const tz = 2.35 + c.queueIdx * 0.55;
      if (Math.abs(c.group.position.z - tz) > 0.05) {
        c.state = 'entering';
        c.path = [c.group.position.clone(), new THREE.Vector3(-3.4, 0, tz)];
        c.pathIdx = 0;
      }
    }
  }
  if (selectedClient === client) selectedClient = clients[0] || null;
  renderQueue();
  updatePanel();
}

function updateClients(dt) {
  for (let i = clients.length - 1; i >= 0; i--) {
    const c = clients[i];
    if (c.state === 'entering' || c.state === 'leaving') {
      const target = c.path[c.pathIdx];
      const dx = target.x - c.group.position.x;
      const dz = target.z - c.group.position.z;
      const dist = Math.hypot(dx, dz);
      const step = 1.55 * dt;
      if (dist <= Math.max(0.06, step)) {
        c.group.position.copy(target);
        c.pathIdx++;
        if (c.pathIdx >= c.path.length) {
          if (c.state === 'entering') {
            c.state = 'waiting';
            c.group.rotation.y = Math.PI;
            c.bubbleTimer = 0;
            drawBubble(c);
            updatePanel();
            renderQueue();
          } else {
            removeClient(c);
            continue;
          }
        }
      } else {
        c.group.position.x += (dx / dist) * step;
        c.group.position.z += (dz / dist) * step;
        const wantYaw = Math.atan2(dx, dz);
        let diff = wantYaw - c.group.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        c.group.rotation.y += diff * Math.min(1, 10 * dt);
        c.walkT += dt;
        const sw = Math.sin(c.walkT * 11) * 0.55;
        c.legs[0].rotation.x = sw;
        c.legs[1].rotation.x = -sw;
        c.inner.position.y = Math.abs(Math.sin(c.walkT * 11)) * 0.035;
      }
    } else if (c.state === 'waiting') {
      c.inner.position.y = Math.sin(performance.now() * 0.003 + i) * 0.02;
      if (isFinite(c.patience)) {
        const rate = clients[0] === c ? 1 : 0.5; // первый в очереди теряет терпение быстрее
        c.patience -= dt * rate;
        c.bubbleTimer -= dt;
        if (c.bubbleTimer <= 0) {
          c.bubbleTimer = 1;
          drawBubble(c);
        }
        if (c.patience <= 0) clientLeave(c, 'angry');
      }
    } else if (c.state === 'happy') {
      c.happyT += dt;
      c.inner.position.y = Math.abs(Math.sin(c.happyT * 9)) * 0.28;
      c.group.rotation.y = Math.sin(c.happyT * 5) * 0.3;
      if (c.happyT > 1.6) {
        c.inner.position.y = 0;
        clientLeave(c, 'done');
      }
    }
  }
}

/* ---- карточка заказа над клиентом ---- */
function drawBubble(client) {
  const { canvas, tex, sprite } = client.bubble;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, 512, 256);
  rr(g, 8, 8, 496, 240, 30);
  g.fillStyle = 'rgba(10,14,20,0.9)';
  g.fill();
  g.strokeStyle = client.special ? 'rgba(192,132,252,0.9)' : client.order.rush ? 'rgba(248,113,113,0.9)' : 'rgba(34,211,238,0.8)';
  g.lineWidth = 5;
  g.stroke();
  const o = client.order;
  g.textBaseline = 'middle';
  g.font = '88px serif';
  g.fillStyle = '#ffffff';
  g.fillText(o.icon, 30, 118);
  g.fillStyle = '#ffffff';
  g.font = 'bold 33px "Segoe UI", Arial, sans-serif';
  g.fillText(o.name.length > 24 ? o.name.slice(0, 23) + '…' : o.name, 150, 62);
  g.fillStyle = '#aeb9c6';
  g.font = '26px "Segoe UI", Arial, sans-serif';
  g.fillText(`${PLASTICS[o.plastic].name} · ${o.cost} ед. · 💰${fmt(o.reward)}${o.rush ? ' ⚡×2' : ''}`, 150, 112);
  const waiting = client.state === 'waiting';
  const ratio = waiting && isFinite(client.patience) ? clamp(client.patience / client.maxPatience, 0, 1) : 1;
  g.fillStyle = 'rgba(255,255,255,0.15)';
  g.fillRect(150, 142, 300, 14);
  g.fillStyle = ratio > 0.5 ? '#3ddc84' : ratio > 0.25 ? '#ffd166' : '#f87171';
  g.fillRect(150, 142, 300 * ratio, 14);
  g.font = '23px "Segoe UI", Arial, sans-serif';
  if (client.special) {
    g.fillStyle = '#c084fc';
    g.fillText('★ Сюжетный заказ', 150, 195);
  } else if (client.order.rush) {
    g.fillStyle = '#ff8f8f';
    g.fillText(`⚡ СРОЧНЫЙ · терпение: ${Math.max(0, Math.ceil(client.patience))} с`, 150, 195);
  } else if (clients[0] !== client) {
    g.fillStyle = '#8b98a9';
    g.fillText('Жду своей очереди…', 150, 195);
  } else {
    g.fillStyle = '#8b98a9';
    g.fillText('Жду заказ, не заставляйте!', 150, 195);
  }
  tex.needsUpdate = true;
  sprite.visible = true;
}

/* ---- очередь в UI ---- */
function renderQueue() {
  const list = $('queueList');
  if (!list) return;
  $('queueCount').textContent = clients.length;
  list.innerHTML = '';
  for (const c of clients) {
    const j = jobOfClient(c);
    const row = document.createElement('div');
    row.className = 'queue-item' + (c === selectedClient ? ' active' : '');
    let status;
    if (j) {
      status = j.state === 'calibrating' ? `${j.printer.name}: центровка 🎯`
        : j.state === 'printing' ? `${j.printer.name}: ${Math.floor(j.elapsed / j.dur * 100)}%`
        : `${j.printer.name}: готов ✅`;
    } else {
      status = c.state === 'entering' ? 'идёт к прилавку…' : 'ждёт заказ';
    }
    const ratio = c.state === 'waiting' && isFinite(c.patience) ? clamp(c.patience / c.maxPatience, 0, 1) : 1;
    const name = c.order.name.length > 20 ? c.order.name.slice(0, 19) + '…' : c.order.name;
    row.innerHTML = `
      <span class="qicon">${c.order.icon}</span>
      <span class="qbody">
        <span class="qname">${c.order.rush ? '⚡ ' : ''}${name}</span>
        <span class="qstatus">${status}</span>
        <span class="qpat"><i class="${ratio > 0.5 ? '' : ratio > 0.25 ? 'mid' : 'low'}" style="width:${(ratio * 100).toFixed(0)}%"></i></span>
      </span>`;
    row.addEventListener('click', () => { audio.click(); setActiveClient(c); });
    list.appendChild(row);
  }
}

/* ---------------- Заказы, печать, выдача ---------------- */
const jobs = [];
let sparkTimer = 0, smokeTimer = 0, tempUiTimer = 0, queueUiTimer = 0;
const tmpVec = new THREE.Vector3();

function nozzleWorldPos(printer) {
  printer.nozzleMesh.getWorldPosition(tmpVec);
  return tmpVec;
}

/* ---- Случайные события ---- */
let activeEvent = null;
let nextEventAt = 3;

function showEventChip() {
  const chip = $('eventChip');
  chip.classList.remove('hidden', 'chip-surge', 'chip-check');
  chip.classList.add(activeEvent.type === 'surge' ? 'chip-surge' : 'chip-check');
  $('eventChipText').textContent = activeEvent.type === 'surge'
    ? '⚡ Скачок напряжения! Дрейф температуры усилен (5 с)'
    : '🕵️ Проверка «Полимер-Мега»: выдайте любой заказ за 10 с!';
}
function maybeTriggerEvent() {
  if (!state.campaign.legend && state.campaign.chapter < 3) return; // саботаж начинается в главе 3
  if (state.completedOrders < nextEventAt) return;
  nextEventAt = state.completedOrders + 2 + Math.floor(Math.random() * 3);
  const readyExists = jobs.some((j) => j.state === 'ready');
  const type = readyExists && Math.random() < 0.5 ? 'check' : 'surge';
  activeEvent = { type, t: type === 'surge' ? 5 : 10, dur: type === 'surge' ? 5 : 10 };
  showEventChip();
  audio.beep();
}
function resolveEvent(success) {
  if (!activeEvent) return;
  const type = activeEvent.type;
  activeEvent = null;
  $('eventChip').classList.add('hidden');
  if (type === 'check') {
    if (success) {
      state.money += 25;
      toast('✅ Проверка пройдена: +25 💰', 'success');
    } else {
      state.money = Math.max(0, state.money - 15);
      toast('😞 Проверка провалена: инспектор выписал штраф −15 💰', 'error');
    }
    updateTopbar();
  }
}
function updateEvent(dt) {
  if (!activeEvent) return;
  activeEvent.t -= dt;
  $('eventChipFill').style.width = Math.max(0, (activeEvent.t / activeEvent.dur) * 100) + '%';
  if (activeEvent.t <= 0) resolveEvent(false);
}

/* ---- Задания ---- */
function makeTemp() { return { v: 0, vel: 0, driftTarget: 0, driftTimer: 0, hold: 0, redTimer: 0 }; }

function ensureStoryFlow() {
  updateCampaign();
  if (clients.length === 0 && !pendingSpecial && jobs.length === 0) {
    if (state.story.stage === 1 && !state.story.kimDone && state.campaign.chapter >= 2) pendingSpecial = 'key';
    else if (state.story.stage === 2 && !state.story.ringDone && state.campaign.chapter >= 3) pendingSpecial = 'ring';
    else if (state.story.stage === 3 && !state.story.omegaDone && state.campaign.chapter >= 4) pendingSpecial = 'omega';
  }
}

function jobOfClient(c) { return c ? jobs.find((j) => j.client === c) : null; }
function jobOnPrinter(p) { return p ? jobs.find((j) => j.printer === p) : null; }
function freePrinter(preferred) {
  // печать возможна только на явно выбранном (активном) принтере — без фолбэков
  return preferred && !jobOnPrinter(preferred) ? preferred : null;
}
function maybeStopHum() {
  if (!jobs.some((j) => j.state === 'printing' || j.state === 'calibrating')) audio.stopHum();
}
function maybeUnglitch() {
  if (!jobs.some((j) => j.order.story === 'key')) document.body.classList.remove('glitch');
}

/* ---- Дефекты ---- */
function spawnDefect(job) {
  if (!job || job.state !== 'printing') return;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: 0xff4466, transparent: true, opacity: 0.95,
    depthWrite: false, blending: THREE.AdditiveBlending
  }));
  s.position.set(job.printer.home.x + rand(-0.3, 0.3), BED_TOP + job.growth + rand(0.03, 0.12), job.printer.home.z + rand(-0.3, 0.3));
  s.scale.setScalar(0.3);
  s.userData.baseScale = 0.3;
  scene.add(s);
  job.defects.push(s);
  audio.defect();
  toast(`⚠️ Дефект слоя на ${job.printer.name}! Кликните по искре или «Стабилизировать»`, 'error');
  if (job.defects.length >= 3) {
    toast(`💥 Три дефекта на ${job.printer.name} — брак!`, 'error');
    failJob(job);
  }
}
function removeDefect(job, sprite) {
  scene.remove(sprite);
  sprite.material.dispose();
  const i = job.defects.indexOf(sprite);
  if (i >= 0) job.defects.splice(i, 1);
  updateDefectUI();
}
function clearJobDefects(job) {
  while (job.defects.length) removeDefect(job, job.defects[0]);
}
function updateDefects() {
  for (const j of jobs) {
    for (const s of j.defects) {
      s.material.opacity = 0.7 + Math.sin(ambientT * 14) * 0.25;
      s.scale.setScalar(s.userData.baseScale * (1 + Math.sin(ambientT * 10) * 0.18));
    }
  }
}
function updateDefectUI() {
  const j = jobOnPrinter(activePrinter);
  $('defectText').textContent = `Дефекты: ${j ? j.defects.length : 0}/3`;
  $('fixDefectBtn').classList.toggle('hidden', !j || j.defects.length === 0);
}

/* ---- Калибровка стола ---- */
function calibrationOffset(job) {
  return Math.hypot(job.model.position.x - job.printer.home.x, job.model.position.z - job.printer.home.z);
}
function calibrateClick(job) {
  if (!job || job.state !== 'calibrating') return;
  const p = job.printer;
  job.model.position.x -= (job.model.position.x - p.home.x) * 0.62;
  job.model.position.z -= (job.model.position.z - p.home.z) * 0.62;
  job.model.rotation.y -= job.model.rotation.y * 0.62;
  audio.click();
  const off = calibrationOffset(job);
  const rot = Math.abs(job.model.rotation.y);
  if (off < 0.02 && rot < 0.03) {
    job.centered = 'perfect';
    p.calGuide.visible = false;
    toast('🎯 Стол отцентрован идеально! +10% к качеству', 'success');
  }
  updatePanel();
}

function startPrint(clientArg, printerArg, plasticArg) {
  const client = clientArg || activeClient();
  if (!client) {
    toast('Сначала выберите заказ в очереди', 'error');
    updatePanel();
    return false;
  }
  const existingJob = jobOfClient(client);
  if (existingJob) {
    toast(`Заказ уже печатается на ${existingJob.printer.name} — переключите вкладку принтера`, 'error');
    updatePanel();
    return false;
  }
  if (client.state !== 'waiting') {
    toast(client.state === 'entering' ? 'Клиент ещё идёт к прилавку…' : 'Сначала выберите заказ в очереди', 'error');
    updatePanel();
    return false;
  }
  const order = client.order;
  if (!order || !PLASTICS[order.plastic] || !ITEMS[order.id]) {
    console.error('startPrint: некорректный заказ у выбранного клиента', client);
    toast('У выбранного заказа нет данных — выберите другой заказ', 'error');
    updatePanel();
    return false;
  }
  // всегда активный принтер: никакого «печатать на любом свободном»
  const printer = printerArg || activePrinter;
  if (!freePrinter(printer)) {
    toast(printer
      ? `${printer.name} сейчас занят — выберите другой принтер вкладкой сверху или клавишей 1/2`
      : 'Нет свободного принтера', 'error');
    updatePanel();
    return false;
  }
  const pk = (plasticArg && PLASTICS[plasticArg]) ? plasticArg : effectivePlastic(client);
  const printOrder = printOrderFor(order, pk);
  if (state.plastic[pk] < printOrder.cost) {
    checkRescue(printOrder);
    toast(`Не хватает ${PLASTICS[pk].name}: нужно ${printOrder.cost} ед. Выберите другой пластик или купите в магазине.`, 'error');
    updatePanel();
    return false;
  }
  state.plastic[pk] -= printOrder.cost;
  const built = buildPrintModel(printOrder, printer);
  const ox = rand(-0.16, 0.16), oz = rand(-0.16, 0.16), orot = rand(-0.22, 0.22);
  built.group.position.set(printer.home.x + ox, BED_TOP, printer.home.z + oz);
  built.group.rotation.y = orot;
  scene.add(built.group);
  // На этапе калибровки модель должна быть полностью видна на столе,
  // иначе игрок не видит, что именно нужно кликать/центрировать.
  printer.clipPlane.constant = BED_TOP + built.height + 0.01;
  const isFinal = printOrder.id === 'omega' || printOrder.story === 'omega' || client.special === 'omega';
  const job = {
    printer, order: printOrder, client,
    state: 'calibrating',
    elapsed: 0, dur: printOrder.time,
    model: built.group, height: built.height,
    growth: 0, quality: 60, qualityBonus: false,
    temp: makeTemp(), defects: [], lcdT: 0,
    driftMult: isFinal ? 1.35 : 1,
    defectWindow: isFinal ? 0.9 : 1.5,
    centered: null,
    isFinal,
    // Автопилот (неактивный принтер): качество не выше потолка 60–70%,
    // иногда — критический сбой с автоматической паузой вместо брака
    autopilotCap: Math.round(rand(60, 70)),
    autoFaultAt: Math.random() < 0.35 ? rand(0.2, 0.8) : Infinity,
    faultFired: false,
    pauseReason: null
  };
  jobs.push(job);
  setActivePrinter(printer);
  syncPrinterState(printer);
  audio.startHum();
  if (printOrder.story) {
    audio.mystic();
    if (printOrder.story === 'key') document.body.classList.add('glitch');
  }
  printer.calGuide.visible = true;
  drawLCD(printer, 'print', 0, PLASTICS[pk].name);
  const F = printer.slot === 0 ? FOCUS.printer : FOCUS.printer2;
  focusOn(F.pos, F.target, 1.6);
  toast(`🎯 ${printer.name}: модель на столе видна — кликайте по ней для центровки, затем «Печать (старт)»`, 'info');
  updateTopbar();
  updatePanel();
  save();
  return true;
}

function pauseJobForFault(job) {
  if (!job || job.state !== 'printing') return;
  job.faultFired = true;
  job.state = 'paused';
  job.pauseReason = 'fault';
  job.temp.hold = 0;
  job.temp.redTimer = 0;
  drawLCD(job.printer, 'pause');
  audio.beep(); // звуковой сигнал тревоги
  toast(`⚠ P${job.printer.num}: Пауза — требуется внимание! Переключитесь на этот принтер и нажмите «▶ Продолжить»`, 'error');
  syncPrinterState(job.printer);
  updatePanel();
}

function resumeJob(job) {
  if (!job || job.state !== 'paused') return false;
  job.state = 'printing';
  job.pauseReason = null;
  job.temp.v = 0;
  job.temp.vel = 0;
  job.temp.redTimer = 0;
  job.temp.hold = 0;
  job.autoFaultAt = Infinity; // после сбоя автопилот больше не подводит на этом задании
  audio.click();
  toast(`▶ ${job.printer.name}: печать продолжена без потери пластика`, 'success');
  syncPrinterState(job.printer);
  updatePanel();
  return true;
}

function beginPrintJob(job) {
  if (!job || job.state !== 'calibrating') return;
  const off = calibrationOffset(job);
  const rot = Math.abs(job.model.rotation.y);
  if (off > 0.08) {
    toast('Модель стоит слишком криво — продолжите кликать по ней', 'error');
    return false;
  }
  if (off < 0.02 && rot < 0.03) {
    job.centered = 'perfect';
    job.quality = clamp(job.quality + 10, 0, 100);
    toast('🎯 Идеальная центровка: +10% к качеству', 'success');
  } else {
    job.centered = 'ok';
    job.driftMult = job.isFinal ? 1.7 : 1.5;
    job.defectWindow = job.isFinal ? 0.75 : 1.0;
    toast(job.isFinal
      ? '🔮 Финальный режим: центровка неточная — дрейф ×1.7, дефекты ещё чаще!'
      : '± Центровка неточная: дрейф сильнее, дефекты чаще', 'info');
  }
  job.printer.calGuide.visible = false;
  job.growth = 0;
  job.printer.clipPlane.constant = BED_TOP + 0.002; // с этого кадра модель растёт послойно
  job.state = 'printing';
  syncPrinterState(job.printer);
  updatePanel();
  return true;
}

function updateJob(job, dt) {
  if (job.state === 'printing') {
    // только активный принтер управляется вручную; фоновый идёт в Автопилоте (×0.85 скорости)
    const manual = job.printer === activePrinter;
    job.elapsed += dt * (manual ? 1 : 0.85);
    const p = clamp(job.elapsed / job.dur, 0, 1);
    job.growth = p * job.height;
    job.printer.clipPlane.constant = BED_TOP + Math.max(job.growth, 0.002);

    // каретка-экструдер: «восьмёрка» Лиссажу, синхронно с прогрессом
    job.printer.carriage.position.x = Math.sin(p * Math.PI * 8) * 0.3;
    job.printer.gantry.position.z = Math.sin(p * Math.PI * 4) * 0.26;
    job.printer.gantry.position.y = BED_TOP + job.growth + 0.245;

    job.printer.hotRing.position.y = BED_TOP + job.growth + 0.02;
    job.printer.hotRing.rotation.z = job.elapsed * 2;
    job.printer.hotRing.material.opacity = 0.9 * (0.75 + Math.sin(job.elapsed * 9) * 0.25);
    job.printer.hotRing.scale.setScalar(1 + Math.sin(job.elapsed * 5) * 0.04);
    job.printer.nozzleLight.intensity = 5 + Math.sin(job.elapsed * 11) * 2;

    sparkTimer -= dt;
    if (sparkTimer <= 0) {
      sparkTimer = rand(0.08, 0.16);
      spawnParticle({
        pos: nozzleWorldPos(job.printer).clone(),
        vel: new THREE.Vector3(rand(-0.15, 0.15), rand(0.3, 0.6), rand(-0.15, 0.15)),
        life: rand(0.35, 0.7), size: rand(0.04, 0.08),
        color: 0xffa64d, opacity: 0.9, grav: 0.4
      });
    }
    smokeTimer -= dt;
    if (smokeTimer <= 0) {
      smokeTimer = rand(0.4, 0.7);
      spawnParticle({
        pos: nozzleWorldPos(job.printer).clone().add(new THREE.Vector3(0, 0.05, 0)),
        vel: new THREE.Vector3(rand(-0.06, 0.06), rand(0.14, 0.24), rand(-0.06, 0.06)),
        life: rand(0.9, 1.4), size: rand(0.1, 0.16),
        color: 0x9aa4b2, opacity: 0.22, normal: true
      });
    }

    const t = job.temp;
    if (manual) {
      audio.updateHum(p);
      // ---- активный контроль: дрейф указателя температуры ----
      const surgeMult = activeEvent && activeEvent.type === 'surge' ? 0.45 : 1;
      t.driftTimer -= dt;
      if (t.driftTimer <= 0) {
        t.driftTimer = rand(0.9, 1.7) * job.driftMult * surgeMult;
        t.driftTarget = rand(-0.55, 0.55);
      }
      t.vel += (t.driftTarget - t.vel) * 1.6 * dt;
      t.v = clamp(t.v + t.vel * dt + t.hold * 1.15 * dt, -1, 1);
      const absV = Math.abs(t.v);
      let qGain = -4; // жёлтая зона: качество медленно падает
      if (absV <= 0.35) qGain = 100 / (job.dur * 0.5);      // зелёная зона
      else if (absV > 0.65) qGain = -10;                     // красная зона
      job.quality = clamp(job.quality + qGain * dt, 0, 100);
      if (absV > 0.65) {
        t.redTimer += dt;
        if (t.redTimer >= job.defectWindow) {
          t.redTimer = 0;
          spawnDefect(job);
          if (job.state !== 'printing') return; // срыв из-за третьего дефекта
        }
      } else {
        t.redTimer = Math.max(0, t.redTimer - 2 * dt);
      }
    } else {
      // ---- Автопилот (фоновый принтер): температура держится сама, дефектов нет,
      // качество растёт только до потолка 60–70%; изредка — критический сбой → ПАУЗА ----
      t.hold = 0;
      t.vel += (0 - t.vel) * Math.min(1, 3 * dt);
      t.v = clamp(t.v + t.vel * dt, -1, 1);
      t.v += (0 - t.v) * Math.min(1, 2 * dt);
      t.redTimer = 0;
      const cap = job.autopilotCap || 65;
      if (job.quality < cap) {
        job.quality = clamp(cap - (cap - job.quality) * Math.exp(-dt * 0.5), 0, 100);
      }
      if (!job.faultFired && p >= job.autoFaultAt) {
        pauseJobForFault(job);
        return;
      }
    }

    job.printer.progress = p;
    job.lcdT -= dt;
    if (job.lcdT <= 0) {
      job.lcdT = 0.3;
      drawLCD(job.printer, 'print', p, PLASTICS[job.order.plastic].name);
      syncPrinterState(job.printer); // обновит прогресс/качество и 3D-индикатор
    }

    if (p >= 1) finishJob(job);
  } else if (job.state === 'paused') {
    // печать заморожена: прогресс, слои и температура стоят, пока игрок не продолжит
  } else if (job.state === 'ready') {
    if (job.model.userData.tick) job.model.userData.tick(ambientT);
    if (job.model.userData.glowMats) {
      for (const m of job.model.userData.glowMats) {
        m.emissiveIntensity = 0.35 + Math.sin(ambientT * 4) * 0.18;
      }
    }
  }
}

function refreshTempUI() {
  const job = jobOnPrinter(activePrinter);
  if (!job || job.state === 'calibrating') return;
  const ptrPaused = $('tempPointer');
  if (job.state === 'paused') {
    ptrPaused.style.left = '50%';
    ptrPaused.classList.toggle('good', false);
    ptrPaused.classList.toggle('bad', false);
    $('qualityText').textContent = `Качество: ${Math.floor(job.quality)}% · ⏸ пауза`;
    return;
  }
  if (job.state !== 'printing') return;
  const t = job.temp;
  const ptr = $('tempPointer');
  ptr.style.left = ((t.v + 1) / 2 * 100).toFixed(1) + '%';
  ptr.classList.toggle('good', Math.abs(t.v) <= 0.35);
  ptr.classList.toggle('bad', Math.abs(t.v) > 0.65);
  $('qualityText').textContent = 'Качество: ' + Math.floor(job.quality) + '%';
}

function removeJobModel(job) {
  if (job.model) {
    scene.remove(job.model);
    disposeGroup(job.model);
    job.model = null;
  }
}

function endJob(job) {
  const i = jobs.indexOf(job);
  if (i >= 0) jobs.splice(i, 1);
  removeJobModel(job);
  clearJobDefects(job);
  job.printer.hotRing.visible = false;
  job.printer.nozzleLight.intensity = 0;
  job.printer.gantry.position.y = GANTRY_IDLE_Y;
  job.printer.gantry.position.z = 0;
  job.printer.carriage.position.x = 0;
  job.printer.calGuide.visible = false;
  drawLCD(job.printer, 'idle');
  syncPrinterState(job.printer);
  maybeStopHum();
  maybeUnglitch();
  updateTopbar();
  updatePanel();
  save();
}

function recordSuccessfulDelivery(job, reward) {
  const c = state.campaign;
  const order = job.order;
  c.successfulPrints = (c.successfulPrints || 0) + 1;
  if (job.qualityBonus) c.perfectPrints = (c.perfectPrints || 0) + 1;
  if (!order.story) c.ordinaryOrders = (c.ordinaryOrders || 0) + 1;
  if (c.chapter === 1 && !c.legend) c.earnedChapter1 = (c.earnedChapter1 || 0) + reward;
  c.totalEarned = (c.totalEarned || 0) + reward;
  if (c.legend) c.legendEarned = (c.legendEarned || 0) + reward;
  c.bestEarned = Math.max(c.bestEarned || 0, c.totalEarned);
  c.peakMoney = Math.max(c.peakMoney || 0, state.money || 0);
  c.cleanStreak = (c.cleanStreak || 0) + 1;
  if (c.chapter === 3 && !c.legend) {
    c.chapterCleanBest = Math.max(c.chapterCleanBest || 0, c.cleanStreak);
  }
  c.reputationPoints = (c.reputationPoints || 0) + 1 + (job.qualityBonus ? 1 : 0) + (order.elite ? 1 : 0);
  syncReputation();
}

function recordFailedPrint() {
  const c = state.campaign;
  if (!c) return;
  c.failedPrints = (c.failedPrints || 0) + 1;
  c.cleanStreak = 0;
  renderGoalTracker();
}

function failJob(job) {
  if (!job) return;
  recordFailedPrint();
  const refund = Math.floor(job.order.cost * 0.5);
  state.plastic[job.order.plastic] += refund;
  toast(`💥 Печать на ${job.printer.name} сорвана (брак). Возвращено ${refund} ед. ${PLASTICS[job.order.plastic].name}`, 'error');
  endJob(job);
  checkRescue(job.order);
}

function finishJob(job) {
  job.growth = job.height;
  job.printer.clipPlane.constant = BED_TOP + job.height + 0.01;
  job.state = 'ready';
  job.qualityBonus = job.quality > 80;
  job.printer.hotRing.visible = false;
  job.printer.nozzleLight.intensity = 0;
  job.printer.gantry.position.y = GANTRY_IDLE_Y;
  job.printer.gantry.position.z = 0;
  job.printer.carriage.position.x = 0;
  maybeStopHum();
  maybeUnglitch();
  clearJobDefects(job);
  readyGlow(job.model);
  drawLCD(job.printer, 'done');
  syncPrinterState(job.printer);
  toast(`✅ ${job.order.name} [${job.printer.name}] готов! Качество: ${Math.floor(job.quality)}%${job.qualityBonus ? ' 🏆 Идеальный слой!' : ''}`, 'success');
  updatePanel();
  save();
}

function deliverJob(job) {
  if (!job || job.state !== 'ready') return;
  const client = job.client;
  const order = job.order;
  let reward = order.reward;
  if (job.qualityBonus) reward = Math.floor(reward * 1.25); // бонус «Идеальный слой»
  state.money += reward;
  state.completedOrders++;
  const prevRepLevel = currentReputationLevel();
  recordSuccessfulDelivery(job, reward);
  const newRepLevel = currentReputationLevel();

  const model = job.model;
  const printer = job.printer;
  const ideal = job.qualityBonus;
  jobs.splice(jobs.indexOf(job), 1);
  printer.hotRing.visible = false;
  printer.nozzleLight.intensity = 0;
  drawLCD(printer, 'idle');
  syncPrinterState(printer);
  maybeStopHum();
  maybeUnglitch();
  clearJobDefects(job);

  // модель летит к клиенту и уменьшается
  tweens.push({
    t: 0, dur: 0.8,
    obj: model,
    fromPos: model.position.clone(),
    toPos: client.group.position.clone().add(new THREE.Vector3(0, 1.4, 0)),
    fromScale: 1, toScale: 0.2,
    onDone: () => { scene.remove(model); disposeGroup(model); }
  });

  client.group.getWorldPosition(tmpVec);
  spawnCoins(tmpVec.clone().add(new THREE.Vector3(0, 1.5, 0)), reward);
  audio.cash();
  toast(`💰 +${fmt(reward)} монет — ${order.name}${ideal ? ' 🏆 Идеальный слой! +1 репутация' : ''}`, 'success');
  if (newRepLevel > prevRepLevel) {
    toast(`⭐ Репутация мастерской выросла до Ур. ${newRepLevel}: ${reputationRow(newRepLevel).benefit}`, 'success');
  }

  client.state = 'happy';
  client.happyT = 0;
  client.bubble.sprite.visible = false;

  if (activeEvent && activeEvent.type === 'check') resolveEvent(true);
  if (state.completedOrders % 5 === 0) rentDue();
  maybeTriggerEvent();
  advanceStory(order);

  updateTopbar();
  updatePanel();
  save();
}

function cancelPrint() {
  const job = jobOnPrinter(activePrinter) || jobOfClient(activeClient());
  if (!job || job.state === 'ready') return;
  const refund = job.state === 'calibrating' ? job.order.cost : Math.floor(job.order.cost * 0.5);
  state.plastic[job.order.plastic] += refund;
  toast(`Печать на ${job.printer.name} отменена. Возвращено ${refund} ед. ${PLASTICS[job.order.plastic].name}`, 'info');
  endJob(job);
}

function rentDue() {
  const amount = currentRentAmount();
  if (state.money >= amount) {
    state.money -= amount;
    toast(`🏠 Смена закончилась: аренда −${amount} монет${amount === 60 ? ' (тариф «Полимер-Мега»)' : ''}`, amount === 60 ? 'error' : 'info');
    audio.click();
  } else {
    toast('⚠️ Денег на аренду не хватает! Сосед-меценат выручает.', 'error');
    state.plastic.pla += 100;
    toast('🤝 Сосед-меценат дал 100 ед. PLA. Мастерская живёт дальше!', 'success');
  }
}

function checkRescue(order) {
  if (!order) return;
  const pk = order.plastic;
  const def = PLASTICS[pk];
  if (state.plastic[pk] < order.cost && (state.money < shopPrice(def.packPrice) || !shopUnlocked())) {
    state.plastic[pk] += def.packAmount;
    toast(`🤝 Сосед-меценат одолжил ${def.packAmount} ед. ${def.name}!`, 'success');
    save();
    updateTopbar();
  }
}

/* ---------------- Сюжет ---------------- */
const JOURNAL_KEY_TEXT = `
  <p>«Наконец-то!» — Профессор Ким бережно берёт Ключ-Резонатор, и тот начинает тихо гудеть.</p>
  <p>«Слушай внимательно. Под этой мастерской, в старом подвале, спрятан <b>Омега-Принтер</b> — машина, которая печатает не предметы, а саму реальность. Я построил его двадцать лет назад и спрятал, когда понял, что на него охотятся».</p>
  <p>«Корпорация <b>«Полимер-Мега»</b> собирается выкупить и снести весь квартал — вместе с твоей мастерской. Они ищут принтер. Но чтобы разбудить Омега-Принтер, нужны две детали».</p>
  <p>«Первое — <b>Кольцо стабилизатора</b> из люминофора. Оно удержит поле. Печатай — я оплачу работу. И не проговорись никому!»</p>`;
const JOURNAL_RING_TEXT = `
  <p>Кольцо стабилизатора ложится в гнездо подвала и вспыхивает бирюзовым. Где-то под полом оживает тяжёлая механика.</p>
  <p>«Отлично! Осталась последняя деталь — <b>Ядро «Омега»</b>. Самое сложное. Обычный термостол его не удержит — нужен <b>Термостол 300×300</b>. Купи его в магазине, и я вернусь с финальным чертежом».</p>
  <p>«Полимер-Мега уже выслала оценщиков. У нас мало времени, но у тебя золотые руки!»</p>`;

let journalCallback = null;
function openJournal(html, cb) {
  $('journalText').innerHTML = html + campaignJournalHTML();
  journalCallback = cb || null;
  $('journalModal').classList.remove('hidden');
}
$('journalBtn')?.addEventListener('click', () => {
  audio.click();
  openJournal('<p>📓 Здесь собраны все главы кампании, текущие задачи, награды и уровни репутации мастерской.</p>', null);
});
function closeJournal() {
  $('journalModal').classList.add('hidden');
  const cb = journalCallback;
  journalCallback = null;
  if (cb) cb();
}
$('journalOk').addEventListener('click', () => { audio.click(); closeJournal(); });
$('closeJournal').addEventListener('click', () => { audio.click(); closeJournal(); });

function advanceStory(order) {
  if (order.story === 'key' || order.special === 'key') {
    state.story.kimDone = true;
    state.story.stage = 2;
    state.plastic.lum += 60; // бонус сюжета: 60 ед. Люминофора за Ключ-Резонатор
    toast('🎓 Профессор Ким передал 60 ед. Люминофора!', 'success');
    updateCampaign();
    openJournal(JOURNAL_KEY_TEXT, () => {
      if (state.campaign.chapter >= 3 && !pendingSpecial) pendingSpecial = 'ring';
      if (state.campaign.chapter >= 3) {
        toast('📓 Глава 3: Профессор Ким просит напечатать Кольцо стабилизатора', 'info');
      } else {
        toast('📓 Ким задержится, пока вы не накопите 250 монет в пике баланса', 'info');
      }
    });
  } else if (order.story === 'ring' || order.special === 'ring') {
    state.story.ringDone = true;
    state.story.stage = 3;
    updateCampaign();
    openJournal(JOURNAL_RING_TEXT, () => {
      if (state.campaign.chapter >= 4 && !pendingSpecial) {
        pendingSpecial = 'omega';
        toast('🔮 Профессор Ким вернулся с финальным чертежом!', 'info');
      }
    });
    if (!state.upgrades.thermobed) {
      toast('🛒 Совет: купите Термостол 300×300 в магазине — это задача главы 3', 'info');
    } else if (state.campaign.chapter === 3) {
      toast('🎯 Для финала осталось выполнить 4 заказа подряд без брака', 'info');
    }
  } else if (order.story === 'omega' || order.special === 'omega') {
    finale();
  } else {
    // Обычные заказы продвигают кампанию через updateCampaign(): после главы 1 приходит Ким.
    updateCampaign();
  }
}

function finale() {
  state.story.omegaDone = true;
  state.story.finale = true;
  state.story.stage = 4;
  state.campaign.chapter = 4;
  state.campaign.legend = true;
  state.campaign.bestEarned = Math.max(state.campaign.bestEarned || 0, state.campaign.totalEarned || 0);
  $('victoryEarned').textContent = fmt(state.campaign.totalEarned || 0) + ' 💰';
  $('victoryPerfect').textContent = perfectPercent() + '%';
  $('victoryOrders').textContent = fmt(state.completedOrders || 0);
  $('victoryRecord').textContent = fmt(state.campaign.bestEarned || 0) + ' 💰';
  $('victoryRank').textContent = workshopRankTitle();
  basement.visible = true;
  fireworkT = 7;
  fireworkSpawn = 0;
  audio.fanfare();
  focusOn(FOCUS.finale.pos, FOCUS.finale.target, 2.2);
  $('victoryModal').classList.remove('hidden');
  toast('🌀 Квантовый Экструдер доступен в магазине! Элитные заказы открыты.', 'success');
  save();
}
$('victoryOk').addEventListener('click', () => {
  audio.cash();
  $('victoryModal').classList.add('hidden');
});

/* ---------------- Твины (полёт модели при выдаче) ---------------- */
const tweens = [];
function updateTweens(dt) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i];
    tw.t += dt;
    const k = clamp(tw.t / tw.dur, 0, 1);
    const e = k * k * (3 - 2 * k);
    if (tw.obj.position) tw.obj.position.lerpVectors(tw.fromPos, tw.toPos, e);
    if (tw.toScale !== undefined) tw.obj.scale.setScalar(tw.fromScale + (tw.toScale - tw.fromScale) * e);
    if (k >= 1) {
      tweens.splice(i, 1);
      if (tw.onDone) tw.onDone();
    }
  }
}

/* ---------------- Магазин ---------------- */
function renderShop() {
  const unlocked = shopUnlocked();
  $('shopLockNote')?.classList.toggle('hidden', unlocked);
  const pg = $('plasticShop');
  pg.innerHTML = '';
  for (const [k, def] of Object.entries(PLASTICS)) {
    const price = shopPrice(def.packPrice);
    const priceHtml = price !== def.packPrice ? `<s>${def.packPrice}</s> ${price}` : `${price}`;
    const card = document.createElement('div');
    card.className = 'shop-card';
    card.innerHTML = `
      <div class="shop-card-head"><i class="dot ${k === 'pla' ? 'pla' : k === 'petg' ? 'petg' : 'lum'}"></i> ${def.name}</div>
      <p>+${def.packAmount} ед. пластика</p>
      <div class="shop-card-row">В запасе: <b>${fmt(state.plastic[k])}</b></div>
      <button class="buy-btn" data-kind="plastic" data-key="${k}" ${!unlocked || state.money < price ? 'disabled' : ''}>Купить · ${priceHtml} 💰</button>
    `;
    pg.appendChild(card);
  }
  const ug = $('upgradeShop');
  ug.innerHTML = '';
  for (const [k, u] of Object.entries(UPGRADES)) {
    const owned = state.upgrades[k];
    let lockedText = '';
    if (u.req === 'turbo1' && !state.upgrades.turbo1) lockedText = 'Сначала Турбо-сопло I';
    if (u.req === 'finale' && !state.story.finale) lockedText = 'Откроется после сюжетного финала';
    const locked = lockedText !== '';
    const card = document.createElement('div');
    card.className = 'shop-card';
    card.innerHTML = `
      <div class="shop-card-head">${u.icon} ${u.name}</div>
      <p>${u.desc}</p>
      ${lockedText ? `<div class="shop-card-row">${lockedText}</div>` : ''}
      <button class="buy-btn ${owned ? 'owned' : ''}" data-kind="upgrade" data-key="${k}"
        ${owned || locked || state.money < u.price ? 'disabled' : ''}>
        ${owned ? '✔ Куплено' : `Купить · ${u.price} 💰`}
      </button>
    `;
    ug.appendChild(card);
  }
  $('shopMoney').textContent = fmt(state.money);
}

$('plasticShop').addEventListener('click', (e) => {
  const btn = e.target.closest('.buy-btn');
  if (!btn || btn.disabled) return;
  const k = btn.dataset.key;
  const def = PLASTICS[k];
  const price = shopPrice(def.packPrice);
  if (!shopUnlocked() || state.money < price) return;
  state.money -= price;
  state.plastic[k] += def.packAmount;
  audio.cash();
  toast(`🧵 ${def.name}: +${def.packAmount} ед.`, 'success');
  updateTopbar();
  renderShop();
  updatePanel();
  save();
});

$('upgradeShop').addEventListener('click', (e) => {
  const btn = e.target.closest('.buy-btn');
  if (!btn || btn.disabled) return;
  const k = btn.dataset.key;
  const u = UPGRADES[k];
  if (state.money < u.price) return;
  state.money -= u.price;
  state.upgrades[k] = true;
  audio.cash();
  toast(`${u.icon} Куплено: ${u.name}!`, 'success');
  if (k === 'secondPrinter' && printers.length < 2) {
    addPrinter(1);
    toast('🖨 Второй принтер установлен! Печатайте два заказа параллельно.', 'success');
  }
  if (k === 'thermobed' && state.story.stage === 3 && !state.story.omegaDone && !pendingSpecial) {
    pendingSpecial = 'omega';
    toast('🔮 Профессор Ким вернулся с финальным чертежом!', 'info');
  }
  updateTopbar();
  renderShop();
  updatePanel();
  save();
});

$('shopBtn').addEventListener('click', () => {
  audio.click();
  renderShop();
  $('shopModal').classList.remove('hidden');
});
$('closeShop').addEventListener('click', () => {
  audio.click();
  $('shopModal').classList.add('hidden');
});
$('shopModal').addEventListener('click', (e) => {
  if (e.target === $('shopModal')) $('shopModal').classList.add('hidden');
});
$('resetBtn').addEventListener('click', () => {
  if (confirm('Сбросить весь прогресс? Деньги, пластик и сюжет будут потеряны.')) {
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ }
    location.reload();
  }
});

/* ---------------- Звук вкл/выкл ---------------- */
function updateSoundBtn() {
  $('soundBtn').textContent = state.muted ? '🔇' : '🔊';
}
$('soundBtn').addEventListener('click', () => {
  state.muted = !state.muted;
  audio.setMuted(state.muted);
  updateSoundBtn();
  save();
});

/* ---------------- UI: топбар и панель ---------------- */
function updateTopbar() {
  syncPeakMoney();
  syncReputation();
  $('moneyVal').textContent = fmt(state.money);
  $('plaVal').textContent = fmt(state.plastic.pla);
  $('petgVal').textContent = fmt(state.plastic.petg);
  $('lumVal').textContent = fmt(state.plastic.lum);
  $('levelVal').textContent = state.level;
  const rentAmount = currentRentAmount();
  $('rentStat').title = `Заказов до аренды (${rentAmount} монет)`;
  $('rentVal').textContent = 5 - (state.completedOrders % 5);
  $('shopBtn').textContent = shopUnlocked() ? '🛒 Магазин' : '🛒 Магазин 🔒';
  updateCampaign();
}

const plasticBtns = Array.from(document.querySelectorAll('.plastic-btn'));
plasticBtns.forEach((b) => {
  b.addEventListener('click', () => { audio.click(); setChosenPlastic(b.dataset.plastic); });
});

/* ---- вкладки принтеров, баннер паузы, переключение клавишами 1/2 ---- */
function selectPrinterSlot(slot) {
  const pr = printers[slot];
  if (!pr) {
    toast('🖨 Принтер 2 ещё не куплен — загляните в магазин (350 💰)', 'error');
    return false;
  }
  if (activePrinter !== pr) {
    setActivePrinter(pr); // внутри вызовется applyHold для нового активного задания
    toast(`Выбран ${pr.name}`, 'info');
  }
  return true;
}
$('printerTab0')?.addEventListener('click', () => { audio.click(); selectPrinterSlot(0); });
$('printerTab1')?.addEventListener('click', () => { audio.click(); selectPrinterSlot(1); });
$('pauseBanner')?.addEventListener('click', () => {
  const pausedJob = jobs.find((j) => j.state === 'paused');
  if (pausedJob) { audio.click(); setActivePrinter(pausedJob.printer); }
});
document.addEventListener('keydown', (e) => {
  if (e.key === '1') selectPrinterSlot(0);
  else if (e.key === '2') selectPrinterSlot(1);
});

function renderPrinterTabs() {
  for (let slot = 0; slot < 2; slot++) {
    const tab = $('printerTab' + slot);
    const st = $('ptStatus' + slot);
    if (!tab || !st) continue;
    const pr = printers[slot];
    if (!pr) {
      tab.classList.add('locked');
      tab.classList.remove('active', 'alert', 'ready');
      st.textContent = '🔒 350 💰 в магазине';
      continue;
    }
    tab.classList.remove('locked');
    tab.classList.toggle('active', pr === activePrinter);
    tab.classList.toggle('alert', pr.status === 'paused');
    tab.classList.toggle('ready', pr.status === 'done');
    const pct = Math.floor((pr.progress || 0) * 100);
    let label;
    switch (pr.status) {
      case 'calibrating': label = '🎯 Калибровка'; break;
      case 'printing': label = (pr.temperatureState === 'autopilot' ? '🤖 Автопилот ' : '🖨 Печать ') + pct + '%'; break;
      case 'paused': label = '⚠ Пауза!'; break;
      case 'done': label = '✅ Готово'; break;
      default: label = 'Свободен';
    }
    st.textContent = label;
  }
  const pausedJob = jobs.find((j) => j.state === 'paused');
  const banner = $('pauseBanner');
  if (banner) {
    banner.classList.toggle('hidden', !pausedJob);
    if (pausedJob) banner.textContent = `⚠ P${pausedJob.printer.num}: Пауза — требуется внимание! (клик — переключиться)`;
  }
}

function updatePanel() {
  const fill = $('progressFill');
  const ptext = $('progressText');
  const printBtn = $('printBtn');
  const cancelBtn = $('cancelBtn');

  syncAllPrinters();
  renderPrinterTabs();

  const client = activeClient();
  const selectedJob = jobOfClient(client);
  const activeJob = jobOnPrinter(activePrinter);
  const order = client ? client.order : null;
  const effPk = selectedJob ? selectedJob.order.plastic : effectivePlastic(client);
  const shownOrder = selectedJob ? selectedJob.order : (order ? printOrderFor(order, effPk) : null);
  const kindLabel = client
    ? (client.kind === 'professor' ? 'Профессор Ким' : client.kind === 'robot' ? 'Робот-покупатель' : 'Покупатель')
    : '—';

  if (shownOrder) {
    $('orderIcon').textContent = shownOrder.icon;
    $('orderName').textContent = shownOrder.name + (shownOrder.rush ? ' ⚡' : '');
    let clientLine = 'Клиент: ' + kindLabel + (shownOrder.elite ? ' ★ элитный' : '');
    if (selectedJob) clientLine += ` · печатает ${selectedJob.printer.name}`;
    $('orderClient').textContent = clientLine;
    $('orderPlastic').textContent = PLASTICS[order ? order.plastic : shownOrder.plastic].name;
    $('orderCost').textContent = shownOrder.cost;
    $('orderReward').textContent = fmt(shownOrder.reward) + (selectedJob && selectedJob.qualityBonus ? ' (+25%)' : '');
    const picked = $('orderPicked');
    if (picked) {
      picked.textContent = (selectedJob ? 'Печать из: ' : 'Вы выбрали: ')
        + `${PLASTICS[effPk].name} ×${PLASTICS[effPk].rewardMult} · ~${Math.round(shownOrder.time)} с`;
    }
  } else {
    $('orderIcon').textContent = '⏳';
    $('orderName').textContent = 'Ожидание клиента…';
    $('orderClient').textContent = clients.length ? 'Сначала выберите заказ в очереди' : 'Кто-то уже идёт к двери';
    $('orderPlastic').textContent = '—';
    $('orderCost').textContent = '—';
    $('orderReward').textContent = '—';
    const picked = $('orderPicked');
    if (picked) picked.textContent = '';
  }

  const buttonsLocked = !client || !!selectedJob;
  plasticBtns.forEach((b) => {
    const pk = b.dataset.plastic;
    b.disabled = buttonsLocked;
    b.classList.toggle('active', !selectedJob && pk === effPk);
    const stock = $('plStock-' + pk);
    if (stock) stock.textContent = buttonsLocked ? '' : `· ${state.plastic[pk]}`;
  });

  const cancelJob = activeJob || selectedJob;
  cancelBtn.disabled = !(cancelJob && cancelJob.state !== 'ready');

  $('tempPanel').classList.toggle('active', !!activeJob);
  $('tempPrinterName').textContent = activeJob ? `[${activeJob.printer.name}]` : '';
  $('calibHint').classList.toggle('hidden', !(activeJob && activeJob.state === 'calibrating'));

  if (activeJob && activeJob.state === 'calibrating') {
    fill.style.width = '0%';
    const off = calibrationOffset(activeJob);
    ptext.textContent = off < 0.02
      ? 'Отцентровано идеально — стартуйте!'
      : `Центровка: смещение ${(off * 100).toFixed(0)} см — кликайте по модели`;
    printBtn.disabled = off > 0.08;
    printBtn.textContent = '🖨 Печать (старт)';
  } else if (activeJob && activeJob.state === 'paused') {
    const p = clamp(activeJob.elapsed / activeJob.dur, 0, 1);
    fill.style.width = (p * 100).toFixed(1) + '%';
    ptext.textContent = `⚠ Пауза на ${activeJob.printer.name} (${Math.floor(p * 100)}%) — критический сбой Автопилота. Стабилизируйте дефекты и жмите «Продолжить»`;
    printBtn.disabled = false;
    printBtn.textContent = '▶ Продолжить печать';
  } else if (activeJob && activeJob.state === 'printing') {
    const p = clamp(activeJob.elapsed / activeJob.dur, 0, 1);
    fill.style.width = (p * 100).toFixed(1) + '%';
    const left = Math.max(0, activeJob.dur - activeJob.elapsed).toFixed(1);
    ptext.textContent = activeJob.isFinal
      ? `🔮 Ядро «Омега» · финальный таймер: ${Math.floor(p * 100)}% · осталось ${left} с`
      : `Печать [${activeJob.printer.name}]: ${Math.floor(p * 100)}% · осталось ${left} с`;
    printBtn.disabled = true;
    printBtn.textContent = '🖨 Печать…';
  } else if (activeJob && activeJob.state === 'ready') {
    fill.style.width = '100%';
    ptext.textContent = `Готово! Качество ${Math.floor(activeJob.quality)}%${activeJob.qualityBonus ? ' — 🏆 Идеальный слой (+25%)' : ''}. Выдайте заказ`;
    printBtn.disabled = false;
    printBtn.textContent = '✅ Выдать заказ';
  } else if (client && order) {
    fill.style.width = '0%';
    const cost = plasticCost(order, effPk);
    const enough = state.plastic[effPk] >= cost;
    if (selectedJob) {
      ptext.textContent = `Заказ уже идёт на ${selectedJob.printer.name} — переключите вкладку принтера (клавиши 1/2)`;
      printBtn.disabled = true;
    } else if (client.state !== 'waiting') {
      ptext.textContent = client.state === 'entering' ? 'Клиент идёт к прилавку…' : 'Сначала выберите заказ в очереди';
      printBtn.disabled = true;
    } else if (!enough) {
      ptext.textContent = `Не хватает ${PLASTICS[effPk].name}: нужно ${cost} ед. — выберите другой пластик или купите в магазине`;
      printBtn.disabled = true;
    } else {
      ptext.textContent = 'Заказ выбран. Жмите «Печать»!';
      printBtn.disabled = false;
    }
    printBtn.textContent = '🖨 Печать';
  } else {
    fill.style.width = '0%';
    ptext.textContent = clients.length ? 'Сначала выберите заказ в очереди' : 'Ожидание клиента…';
    printBtn.disabled = true;
    printBtn.textContent = '🖨 Печать';
  }
  updateDefectUI();
}

$('printBtn').addEventListener('click', () => {
  try {
    try { audio.click(); } catch (e) { console.warn('audio.click failed:', e); }
    const activeJob = jobOnPrinter(activePrinter);
    if (activeJob) {
      if (activeJob.state === 'ready') deliverJob(activeJob);
      else if (activeJob.state === 'calibrating') beginPrintJob(activeJob);
      else if (activeJob.state === 'paused') resumeJob(activeJob);
      else updatePanel();
      return;
    }
    const client = activeClient();
    if (client) {
      startPrint(client, activePrinter, effectivePlastic(client));
      return;
    }
    toast('Сначала выберите заказ в очереди', 'error');
    updatePanel();
  } catch (e) {
    console.error('Ошибка при нажатии кнопки «Печать»:', e);
    toast('Не удалось запустить печать. Подробности — в консоли.', 'error');
  }
});
$('cancelBtn').addEventListener('click', () => { audio.click(); cancelPrint(); });

/* ---- управление температурой: кнопки и клавиши (активный принтер) ---- */
const tempKeys = new Set();
function applyHold() {
  const j = jobOnPrinter(activePrinter);
  if (j && j.state === 'printing') {
    j.temp.hold = (tempKeys.has('hot') ? 1 : 0) - (tempKeys.has('cold') ? 1 : 0);
  }
}
window.addEventListener('keydown', (e) => {
  const j = jobOnPrinter(activePrinter);
  if (!j || j.state !== 'printing') return;
  if (e.code === 'KeyA' || e.code === 'ArrowLeft') { tempKeys.add('cold'); applyHold(); e.preventDefault(); }
  else if (e.code === 'KeyD' || e.code === 'ArrowRight') { tempKeys.add('hot'); applyHold(); e.preventDefault(); }
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'KeyA' || e.code === 'ArrowLeft') { tempKeys.delete('cold'); applyHold(); }
  else if (e.code === 'KeyD' || e.code === 'ArrowRight') { tempKeys.delete('hot'); applyHold(); }
});
function bindHold(btn, key) {
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); tempKeys.add(key); applyHold(); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) {
    btn.addEventListener(ev, () => { tempKeys.delete(key); applyHold(); });
  }
}
bindHold($('tempCoolBtn'), 'cold');
bindHold($('tempHotBtn'), 'hot');
$('fixDefectBtn').addEventListener('click', () => {
  const j = jobOnPrinter(activePrinter);
  if (j && j.defects.length) {
    clearJobDefects(j);
    audio.click();
    toast(`🛠 Дефекты на ${j.printer.name} стабилизированы`, 'success');
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    $('shopModal').classList.add('hidden');
    if ($('journalModal').classList.contains('hidden') === false) closeJournal();
  }
});

/* ---------------- Уведомления ---------------- */
function toast(text, type = 'info') {
  const box = $('toasts');
  if (box.children.length > 4) box.removeChild(box.firstChild);
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.textContent = text;
  box.appendChild(el);
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 400);
  }, 3800);
}

/* ---------------- Главный цикл ---------------- */
const clock = new THREE.Clock();
let booted = false;
let spawnTimer = 2.5;
let ambientT = 0;
let fireworkT = 0, fireworkSpawn = 0;
let autosaveTimer = 5;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  ambientT += dt;

  // спавн клиентов (пока открыт обучающий оверлей — ждём)
  ensureStoryFlow();
  const tutorialOpen = !$('tutorialModal').classList.contains('hidden');
  if (!tutorialOpen) spawnTimer -= dt;
  if (spawnTimer <= 0) {
    spawnTimer = state.upgrades.showcase ? rand(4.5, 7.5) : rand(7, 11);
    if (pendingSpecial && clients.length === 0) spawnTimer = 1.2;
    spawnClient();
  }

  updateClients(dt);
  for (const j of jobs.slice()) updateJob(j, dt);
  // мигание 3D-индикаторов принтеров в паузе
  for (const pr of printers) {
    if (pr.indicator) {
      pr.indicator.sprite.material.opacity = pr.status === 'paused'
        ? 0.55 + Math.sin(ambientT * 9) * 0.45
        : 1;
    }
  }
  updateDefects();
  updateParticles(dt);
  updateCoins(dt);
  updateTweens(dt);
  updateEvent(dt);

  tempUiTimer -= dt;
  if (tempUiTimer <= 0) {
    tempUiTimer = 0.1;
    refreshTempUI();
  }
  queueUiTimer -= dt;
  if (queueUiTimer <= 0) {
    queueUiTimer = 0.5;
    renderQueue();
  }

  // скачок напряжения: мерцает свет
  if (activeEvent && activeEvent.type === 'surge') {
    keyLight.intensity = 1.7 + Math.sin(ambientT * 37) * 0.45;
    rimCyan.intensity = 26 * (0.75 + Math.sin(ambientT * 31) * 0.25);
  } else {
    keyLight.intensity = 1.7;
  }

  // подсветка подвала и салют
  if (basement.visible) {
    basementLight.intensity = 22 + Math.sin(ambientT * 2) * 6;
  }
  // мерцание светящихся окон домов — квартал живёт
  for (let i = 0; i < facadeMats.length; i++) {
    facadeMats[i].emissiveIntensity = 0.9 + Math.sin(ambientT * 0.7 + i * 1.7) * 0.07;
  }
  if (fireworkT > 0) {
    fireworkT -= dt;
    fireworkSpawn -= dt;
    if (fireworkSpawn <= 0) {
      fireworkSpawn = 0.3;
      fireworksBurst();
    }
  }

  // автосохранение
  autosaveTimer -= dt;
  if (autosaveTimer <= 0) {
    autosaveTimer = 5;
    save();
  }

  // камера
  if (camAnim) {
    camAnim.t += dt;
    const k = clamp(camAnim.t / camAnim.dur, 0, 1);
    const e = k * k * (3 - 2 * k);
    camera.position.lerpVectors(camAnim.fromPos, camAnim.toPos, e);
    controls.target.lerpVectors(camAnim.fromTgt, camAnim.toTgt, e);
    controls.update();
    if (k >= 1) {
      camAnim = null;
      controls.enabled = true;
    }
  } else {
    controls.update();
  }
  controls.target.x = clamp(controls.target.x, -6.8, 6.8);
  controls.target.y = clamp(controls.target.y, 0.2, 3.3);
  controls.target.z = clamp(controls.target.z, -3.7, 3.7);
  // жёсткий клэмпинг позиции камеры: из мастерской не выйти
  camera.position.x = clamp(camera.position.x, -6.85, 6.85);
  camera.position.y = clamp(camera.position.y, 0.35, 3.45);
  camera.position.z = clamp(camera.position.z, -3.75, 3.75);

  renderer.render(scene, camera);

  if (!booted) {
    booted = true;
    const l = $('loading');
    l.classList.add('hidden');
    if (window.__bootTimer) clearTimeout(window.__bootTimer);
  }
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

/* ---------------- Обучающий оверлей ---------------- */
$('tutorialOk').addEventListener('click', () => {
  audio.click();
  state.tutorialDone = true;
  save();
  $('tutorialModal').classList.add('hidden');
  toast('📦 Первый клиент уже на подходе!', 'info');
});

/* ---------------- Инициализация ---------------- */
load();
if (state.upgrades.secondPrinter && printers.length < 2) addPrinter(1);
audio.setMuted(state.muted);
updateSoundBtn();
updateTopbar();
updatePanel();
renderShop();
if (!state.tutorialDone) {
  $('tutorialModal').classList.remove('hidden');
  spawnTimer = 3.5; // клиент придёт сразу после «Понятно»
}

// восстановление сюжетного состояния через кампанию
updateCampaign();
ensureStoryFlow();

if (state.tutorialDone) {
  toast('👋 С возвращением в мастерскую!', 'info');
}
animate();

/* ==========================================================================
   Nutre. Na medida certa! — núcleo da interface
   Estado local, fotos (IndexedDB), renderização das 5 abas e componentes.
   Depende de engine-core.js (NUTRE_ENGINE) e foods.js (NUTRE_DB).
   ========================================================================== */
(() => {
  'use strict';

  const E = window.NUTRE_ENGINE;
  const B = window.NUTRE_BODY;
  if (!E) return;
  const { FOODS, FOOD_MAP, MICROS, esc, fmtNum, fmtKcal, fmt1, fmtQty, fmtGrams, fmtMg } = E;

  const STORAGE_KEY = 'nutre.diet.v1';
  const AI_DEFAULT = { enabled: false, endpoint: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4o-mini', apiKey: '' };

  // -------------------------------------------------------------------------
  // Estado persistido
  // -------------------------------------------------------------------------
  function defaultBody() {
    return {
      profile: { sex: '', age: 0, height: 0, activity: 'leve', goal: 'cut', goalBf: 0, rate: 0.5 },
      entries: []
    };
  }

  function defaultState() {
    return {
      version: 1,
      goals: { kcal: 2000, p: 140, c: 220, f: 65, fib: 30 },
      meals: {},
      catalog: [],
      customFoods: [],
      chat: [],
      settings: { ai: { ...AI_DEFAULT } },
      body: defaultBody()
    };
  }

  const CUSTOM_PER = ['kcal', 'p', 'c', 'f', 'fib', 'ca', 'fe', 'mg', 'k', 'na', 'zn', 'vc', 'va'];
  const CUSTOM_LIMITS = { kcal: 900, p: 100, c: 100, f: 100, fib: 100, ca: 10000, fe: 1000, mg: 10000, k: 100000, na: 100000, zn: 1000, vc: 5000, va: 100000 };

  function normalizeCustomFood(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const id = String(raw.id || '');
    if (!/^cf_[a-z0-9]{1,40}$/.test(id)) return null;
    const name = String(raw.name || '').replace(/\s+/g, ' ').trim().slice(0, 90);
    if (name.length < 2) return null;
    const per = {};
    for (const key of CUSTOM_PER) {
      const v = Number(raw.per && raw.per[key]);
      if (key === 'kcal') {
        if (!Number.isFinite(v) || v < 5 || v > CUSTOM_LIMITS.kcal) return null;
        per[key] = Math.round(v * 10) / 10;
      } else {
        if (!Number.isFinite(v) || v < 0 || v > CUSTOM_LIMITS[key]) return null;
        per[key] = Math.round(v * 100) / 100;
      }
    }
    if (per.p + per.c + per.f > 110) return null;
    const units = {};
    Object.keys(raw.units && typeof raw.units === 'object' ? raw.units : {}).slice(0, 16).forEach(u => {
      if (!/^[a-z_]{2,20}$/.test(u)) return;
      const g = Number(raw.units[u]);
      if (Number.isFinite(g) && g > 0 && g <= 100000) units[u] = Math.round(g * 100) / 100;
    });
    const opts = {};
    const ro = raw.opts && typeof raw.opts === 'object' ? raw.opts : {};
    if (ro.liq) opts.liq = true;
    if (Number.isFinite(Number(ro.d)) && Number(ro.d) > 0 && Number(ro.d) <= 3) opts.d = Number(ro.d);
    if (typeof ro.du === 'string' && /^[a-z_]{2,20}$/.test(ro.du)) opts.du = ro.du;
    const aliases = [];
    const seenA = new Set();
    (Array.isArray(raw.aliases) ? raw.aliases : []).slice(0, 16).forEach(a => {
      const n = E.norm(a);
      if (!n || n.length > 100 || seenA.has(n)) return;
      seenA.add(n);
      aliases.push(n);
    });
    const nName = E.norm(name);
    if (nName && !seenA.has(nName)) { seenA.add(nName); aliases.push(nName); }
    const rs = raw.source && typeof raw.source === 'object' ? raw.source : {};
    const source = {
      provider: String(rs.provider || 'Busca online').slice(0, 40),
      brand: String(rs.brand || '').trim().slice(0, 70),
      label: String(rs.label || '').trim().slice(0, 90),
      code: String(rs.code || '').trim().slice(0, 60),
      url: /^https?:\/\//i.test(String(rs.url || '')) ? String(rs.url).slice(0, 400) : ''
    };
    return { id, name, cat: 'Meus alimentos', aliases, per, units, opts, source };
  }

  function num(v, fallback) {
    const n = Number(String(v == null ? '' : v).replace(',', '.'));
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  }

  // Número dentro de uma faixa plausível (ou o padrão), para dados corporais.
  function bNum(v, min, max, fallback = 0) {
    const n = Number(String(v == null ? '' : v).replace(',', '.'));
    return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
  }

  function normalizeBody(raw) {
    const out = defaultBody();
    if (!raw || typeof raw !== 'object') return out;
    const p = raw.profile || {};
    out.profile = {
      sex: p.sex === 'm' || p.sex === 'f' ? p.sex : '',
      age: Math.round(bNum(p.age, 10, 110, 0)),
      height: bNum(p.height, 80, 260, 0),
      activity: B && B.ACTIVITY.some(a => a.id === p.activity) ? p.activity : 'leve',
      goal: B && B.GOALS.some(g => g.id === p.goal) ? p.goal : 'cut',
      goalBf: bNum(p.goalBf, 3, 70, 0),
      rate: B && B.RATES.some(r => r.v === Number(p.rate)) ? Number(p.rate) : 0.5
    };
    if (Array.isArray(raw.entries)) {
      out.entries = raw.entries
        .filter(e => e && /^\d{4}-\d{2}-\d{2}$/.test(String(e.date || '')))
        .map(e => {
          const used = new Set();
          const photos = (Array.isArray(e.photos) ? e.photos : [])
            .filter(ph => ph && typeof ph.photoId === 'string' && /^[\w-]{1,64}$/.test(ph.photoId) && B.VIEWS.some(v => v[0] === ph.view) && !used.has(ph.view) && used.add(ph.view))
            .map(ph => ({ view: ph.view, photoId: ph.photoId }));
          return {
            id: String(e.id || uid('be')),
            date: e.date,
            createdAt: Number(e.createdAt) || Date.now(),
            weight: bNum(e.weight, 20, 400, 0),
            waist: bNum(e.waist, 30, 250, 0),
            hip: bNum(e.hip, 40, 250, 0),
            neck: bNum(e.neck, 15, 100, 0),
            chest: bNum(e.chest, 40, 200, 0),
            arm: bNum(e.arm, 10, 100, 0),
            thigh: bNum(e.thigh, 15, 150, 0),
            calf: bNum(e.calf, 15, 100, 0),
            note: String(e.note || '').slice(0, 300),
            photos
          };
        })
        .filter(e => e.weight || e.waist || e.hip || e.neck || e.chest || e.arm || e.thigh || e.calf || e.photos.length)
        .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
        .slice(-400);
    }
    return out;
  }

  function normalizeState(raw) {
    const s = defaultState();
    if (!raw || typeof raw !== 'object') return s;
    const g = raw.goals || {};
    s.goals = {
      kcal: Math.min(20000, num(g.kcal, 2000)) || 2000,
      p: Math.min(1000, num(g.p, 140)),
      c: Math.min(2000, num(g.c, 220)),
      f: Math.min(1000, num(g.f, 65)),
      fib: Math.min(300, num(g.fib, 30))
    };
    if (Array.isArray(raw.customFoods)) {
      const seenIds = new Set();
      s.customFoods = raw.customFoods.map(normalizeCustomFood)
        .filter(f => f && !seenIds.has(f.id) && seenIds.add(f.id))
        .slice(0, 300);
    }
    const customIds = new Set(s.customFoods.map(f => f.id));
    const foodOk = id => !!(FOOD_MAP[id] || customIds.has(id));
    if (raw.meals && typeof raw.meals === 'object') {
      Object.keys(raw.meals).forEach(date => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Array.isArray(raw.meals[date])) return;
        const meals = raw.meals[date].filter(m => m && Array.isArray(m.items)).map(m => ({
          id: String(m.id || uid('m')),
          name: String(m.name || 'Refeição').slice(0, 90),
          time: /^\d{2}:\d{2}$/.test(m.time || '') ? m.time : '12:00',
          createdAt: Number(m.createdAt) || Date.now(),
          photoId: m.photoId ? String(m.photoId) : null,
          items: m.items.filter(it => it && foodOk(it.foodId) && Number(it.qty) > 0)
            .map(it => ({ foodId: it.foodId, qty: Math.min(100000, Number(it.qty) || 1), unit: String(it.unit || 'g') }))
        })).filter(m => m.items.length);
        if (meals.length) s.meals[date] = meals;
      });
    }
    if (Array.isArray(raw.catalog)) {
      s.catalog = raw.catalog.filter(c => c && Array.isArray(c.items)).map(c => ({
        id: String(c.id || uid('c')),
        name: String(c.name || 'Refeição').slice(0, 90),
        photoId: c.photoId ? String(c.photoId) : null,
        createdAt: Number(c.createdAt) || Date.now(),
        uses: Math.max(0, Number(c.uses) || 0),
        items: c.items.filter(it => it && foodOk(it.foodId) && Number(it.qty) > 0)
          .map(it => ({ foodId: it.foodId, qty: Math.min(100000, Number(it.qty) || 1), unit: String(it.unit || 'g') }))
      })).filter(c => c.items.length);
    }
    if (Array.isArray(raw.chat)) {
      s.chat = raw.chat.filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.html === 'string')
        .slice(-40).map(m => {
          const msg = {
            role: m.role, html: m.html, actions: Array.isArray(m.actions) ? m.actions.filter(a => a && a.label && a.cmd) : [],
            source: m.source || undefined
          };
          if (m.role === 'user' && m.attachment && typeof m.attachment.photoId === 'string' && /^[\w-]{1,64}$/.test(m.attachment.photoId)) {
            msg.attachment = { photoId: m.attachment.photoId, label: String(m.attachment.label || 'Foto').slice(0, 60) };
          }
          return msg;
        });
    }
    s.body = normalizeBody(raw.body);
    const ai = (raw.settings && raw.settings.ai) || {};
    s.settings = { ai: {
      enabled: !!ai.enabled,
      endpoint: String(ai.endpoint || AI_DEFAULT.endpoint).slice(0, 400),
      model: String(ai.model || AI_DEFAULT.model).slice(0, 120),
      apiKey: String(ai.apiKey || '').slice(0, 500)
    } };
    return s;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      return normalizeState(JSON.parse(raw));
    } catch (err) {
      console.warn('Nutre: estado inválido, começando do zero.', err);
      return defaultState();
    }
  }

  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
    catch (err) { console.warn('Nutre: não foi possível salvar.', err); toast('Não foi possível salvar os dados neste navegador.', 'info'); }
  }

  let uidCounter = 0;
  function uid(prefix = 'x') {
    uidCounter += 1;
    return `${prefix}_${Date.now().toString(36)}${uidCounter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  }

  let state = loadState();
  // Registra os alimentos personalizados antes de qualquer renderização.
  try { if (window.NUTRE_DB && window.NUTRE_DB.setCustomFoods) window.NUTRE_DB.setCustomFoods(state.customFoods); } catch (err) { console.warn('Nutre: falha ao registrar alimentos personalizados.', err); }
  // Garante que o estado salvo fique normalizado desde o início
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (err) { /* ignora */ }

  const todayKey = () => E.dateKey(new Date());
  const ui = {
    tab: 'diary',
    selectedDate: todayKey(),
    weekOffset: 0,
    summaryMode: 'week',
    summaryOffset: { week: 0, month: 0 },
    sheet: null,
    draft: null,
    bodyDraft: null,
    bodyPhotoView: null,
    chatAttachment: null,
    aiTest: null,
    busy: false,
    confirmPayload: null
  };

  // -------------------------------------------------------------------------
  // Fotos (IndexedDB, com fallback em memória)
  // -------------------------------------------------------------------------
  const photoCache = new Map();
  const memPhotos = new Map();
  let dbPromise = null;
  let idbBroken = false;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) return reject(new Error('Sem IndexedDB'));
      let req;
      try { req = indexedDB.open('nutre-photos-v1', 1); } catch (err) { return reject(err); }
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('photos')) db.createObjectStore('photos');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Falha ao abrir fotos'));
    }).catch(err => { idbBroken = true; throw err; });
    return dbPromise;
  }

  async function dbOp(mode, fn) {
    if (idbBroken) return null;
    try {
      const db = await openDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction('photos', mode);
        const store = tx.objectStore('photos');
        const req = fn(store);
        tx.oncomplete = () => resolve(req && 'result' in req ? req.result : null);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
    } catch (err) {
      if (mode !== 'readonly') { console.warn('Nutre: falha nas fotos', err); idbBroken = true; }
      return null;
    }
  }

  const Photos = {
    async get(id) {
      if (!id) return null;
      if (photoCache.has(id)) return photoCache.get(id);
      if (memPhotos.has(id)) return memPhotos.get(id);
      const val = await dbOp('readonly', store => store.get(id));
      if (val) { photoCache.set(id, val); return val; }
      return null;
    },
    async put(id, dataUrl) {
      if (!id || !dataUrl) return false;
      if (dataUrl.length > 1600000) return false;
      photoCache.set(id, dataUrl);
      memPhotos.set(id, dataUrl);
      if (!idbBroken) {
        const ok = await dbOp('readwrite', store => store.put(dataUrl, id));
        if (ok === null) return false;
      }
      return !idbBroken || memPhotos.has(id);
    },
    async del(id) {
      if (!id) return;
      photoCache.delete(id); memPhotos.delete(id);
      await dbOp('readwrite', store => store.delete(id));
    },
    async all() {
      const out = {};
      memPhotos.forEach((v, k) => { out[k] = v; });
      const keys = await dbOp('readonly', store => store.getAllKeys());
      const vals = await dbOp('readonly', store => store.getAll());
      if (Array.isArray(keys) && Array.isArray(vals)) keys.forEach((k, i) => { if (vals[i]) out[k] = vals[i]; });
      return out;
    },
    async clear() {
      photoCache.clear(); memPhotos.clear();
      await dbOp('readwrite', store => store.clear());
    },
    async usedIds() {
      const ids = new Set();
      Object.values(state.meals).forEach(list => list.forEach(m => { if (m.photoId) ids.add(m.photoId); }));
      state.catalog.forEach(c => { if (c.photoId) ids.add(c.photoId); });
      ((state.body && state.body.entries) || []).forEach(e => (e.photos || []).forEach(ph => { if (ph.photoId) ids.add(ph.photoId); }));
      (state.chat || []).forEach(m => { if (m.attachment && m.attachment.photoId) ids.add(m.attachment.photoId); });
      return ids;
    },
    async prune() {
      const used = await Photos.usedIds();
      const keys = await dbOp('readonly', store => store.getAllKeys());
      if (!Array.isArray(keys)) return;
      for (const k of keys) if (!used.has(k)) await Photos.del(k);
    }
  };

  function compressImage(file, maxDim = 900, quality = 0.82) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\//.test(file.type || '')) return reject(new Error('Arquivo não é uma imagem.'));
      if (file.size > 25 * 1024 * 1024) return reject(new Error('Imagem muito grande (máx. 25 MB).'));
      const url = URL.createObjectURL(file);
      const finish = (source, w, h) => {
        try {
          const scale = Math.min(1, maxDim / Math.max(w, h));
          const cw = Math.max(1, Math.round(w * scale));
          const ch = Math.max(1, Math.round(h * scale));
          const canvas = document.createElement('canvas');
          canvas.width = cw; canvas.height = ch;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cw, ch);
          ctx.drawImage(source, 0, 0, cw, ch);
          let out = canvas.toDataURL('image/jpeg', quality);
          if (out.length > 1400000) out = canvas.toDataURL('image/jpeg', 0.62);
          if (out.length > 1500000) out = canvas.toDataURL('image/jpeg', 0.45);
          resolve(out);
        } catch (err) { reject(err); }
      };
      const img = new Image();
      img.onload = () => { finish(img, img.naturalWidth || img.width, img.naturalHeight || img.height); URL.revokeObjectURL(url); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Não foi possível ler a imagem.')); };
      img.src = url;
    });
  }

  async function hydratePhotos(root = document) {
    const nodes = Array.from(root.querySelectorAll('img[data-photo]:not([src])'));
    for (const node of nodes) {
      const id = node.getAttribute('data-photo');
      if (!id) continue;
      let src = photoCache.get(id);
      if (!src) {
        try { src = await Photos.get(id); } catch (err) { src = null; }
      }
      if (src) {
        node.src = src;
        node.classList.remove('photo-loading');
        node.removeAttribute('data-photo');
      } else {
        node.classList.remove('photo-loading');
        node.removeAttribute('data-photo');
        const ph = node.closest('.meal-thumb, .catalog-photo, .detail-photo');
        if (ph) ph.classList.add('is-missing');
        node.remove();
      }
    }
  }

  function photoHtml(photoId, alt, cls = '') {
    if (!photoId) return '';
    const cached = photoCache.get(photoId);
    const srcAttr = cached ? `src="${cached}"` : 'data-photo="' + esc(photoId) + '"';
    return `<img ${srcAttr} alt="${esc(alt || 'Foto da refeição')}" class="${cls}" decoding="async">`;
  }

  // -------------------------------------------------------------------------
  // Toasts
  // -------------------------------------------------------------------------
  function toast(msg, icon = 'check') {
    const root = document.getElementById('toast-root');
    if (!root) return;
    const safeIcon = /^[a-z-]+$/.test(icon) ? icon : 'check';
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<svg class="ic" aria-hidden="true"><use href="#i-${safeIcon}"/></svg><span>${esc(msg)}</span>`;
    root.innerHTML = '';
    root.appendChild(el);
    clearTimeout(toast._t);
    toast._t = setTimeout(() => {
      el.classList.add('is-leaving');
      setTimeout(() => el.remove(), 240);
    }, 2600);
  }

  const icon = (name, cls = 'ic') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;

  // -------------------------------------------------------------------------
  // Helpers de exibição
  // -------------------------------------------------------------------------
  function shortTimeAgo(ms) {
    const diff = Math.max(0, Date.now() - ms);
    const min = Math.floor(diff / 60000);
    if (min < 1) return 'agora';
    if (min < 60) return `${min} min`;
    const h = Math.floor(min / 60);
    if (h < 24) return `${h} h`;
    const d = Math.floor(h / 24);
    return d === 1 ? 'ontem' : `${d} dias`;
  }

  function goalPct(val, goal) { return goal > 0 ? (val / goal) * 100 : 0; }

  function barWidth(pct) { return Math.max(0, Math.min(100, pct || 0)); }

  function densityTagHtml(density) {
    const info = E.densityInfo(density);
    return `<span class="density-tag ${info.cls}">${esc(info.label)}</span>`;
  }

  function microLabel(key) {
    const m = MICROS.find(x => x.key === key) || E.MICRO_MAP[key];
    return m ? m.label : E.NUTRIENT_LABELS[key] || key;
  }

  // -------------------------------------------------------------------------
  // Topo / marca
  // -------------------------------------------------------------------------
  function renderTopbar() {
    const now = new Date();
    const isToday = ui.selectedDate === todayKey() && ui.tab !== 'summaries';
    const sub = isToday ? `Hoje · ${E.longDate(now)}` : E.longDate(E.parseDateKey(ui.selectedDate));
    return `
      <header class="topbar">
        <div class="brand-copy">
          <div class="eyebrow topbar-date">${esc(sub)}</div>
          <h1 class="brand-title">Nutre.<br><em>Na medida certa!</em></h1>
        </div>
        <button class="app-art-btn" type="button" data-action="about" aria-label="Sobre o Nutre e instalação">
          <img src="assets/art.svg" alt="" width="124" height="146">
        </button>
      </header>`;
  }

  // -------------------------------------------------------------------------
  // Aba: Diário
  // -------------------------------------------------------------------------
  function renderDiary() {
    const date = ui.selectedDate;
    const totals = E.dayTotals(state, date);
    const goals = state.goals;
    const meals = E.dayMeals(state, date);
    const pct = goalPct(totals.kcal, goals.kcal);
    const remaining = goals.kcal - totals.kcal;
    const over = totals.kcal > goals.kcal * 1.1;
    const ringC = 2 * Math.PI * 38;
    const ringOffset = ringC * (1 - Math.min(1, totals.kcal / Math.max(1, goals.kcal)));

    // Faixa da semana
    const dates = E.weekDates(ui.weekOffset);
    const isFutureWeek = ui.weekOffset > 0;
    const weekLabel = ui.weekOffset === 0 ? 'Semana atual' : ui.weekOffset === -1 ? 'Semana passada' : ui.weekOffset < -1 ? `Há ${Math.abs(ui.weekOffset)} semanas` : `Em ${ui.weekOffset} semana${ui.weekOffset > 1 ? 's' : ''}`;
    const dayCells = dates.map(d => {
      const key = E.dateKey(d);
      const t = E.dayTotals(state, key);
      const future = key > todayKey();
      const cls = ['day-cell'];
      if (key === todayKey()) cls.push('is-today');
      if (key === date) cls.push('is-selected');
      if (future) cls.push('is-future');
      const dotCls = t.meals ? 'day-dot on' : 'day-dot';
      return `<button class="${cls.join(' ')}" type="button" data-action="select-day" data-date="${key}" aria-label="${esc(E.WEEKDAYS[d.getDay()] + ' ' + d.getDate())}">
        <span class="day-name">${E.WEEKDAYS_SHORT[d.getDay()]}</span>
        <span class="day-number">${d.getDate()}</span>
        <span class="day-marker"><i class="${dotCls}"></i></span>
      </button>`;
    }).join('');

    const weekCard = `
      <section class="card week-card" aria-label="Semana">
        <div class="week-top">
          <div>
            <div class="kicker">${esc(E.monthYear(dates[0]))}</div>
            <div class="week-month">${esc(E.weekRangeLabel(dates))}</div>
            <div class="week-sub">${esc(weekLabel)} · domingo a sábado</div>
          </div>
          <div class="week-nav">
            <button class="icon-btn" type="button" data-action="week-prev" aria-label="Semana anterior">${icon('chevron-left')}</button>
            <button class="icon-btn" type="button" data-action="week-next" aria-label="Próxima semana" ${isFutureWeek ? 'disabled' : ''}>${icon('chevron-right')}</button>
            ${ui.weekOffset !== 0 ? '<button class="today-btn" type="button" data-action="week-today">Hoje</button>' : ''}
          </div>
        </div>
        <div class="week-days">${dayCells}</div>
        <div class="week-legend">
          <span><i class="legend-dot"></i>dia com refeição</span>
          <span><i class="legend-ring"></i>hoje / selecionado</span>
        </div>
      </section>`;

    // Hero
    const macroTiles = [
      { label: 'Proteína', val: totals.p, goal: goals.p, cls: 'p', unit: 'g' },
      { label: 'Carboid.', val: totals.c, goal: goals.c, cls: 'c', unit: 'g' },
      { label: 'Gordura', val: totals.f, goal: goals.f, cls: 'f', unit: 'g' },
      { label: 'Fibras', val: totals.fib, goal: goals.fib, cls: 'fib', unit: 'g' }
    ].map(m => {
      const mp = goalPct(m.val, m.goal);
      return `<div class="macro-tile">
        <span>${m.label}</span>
        <strong>${fmt1(m.val)}<small> / ${fmtNum(m.goal)} ${m.unit}</small></strong>
        <div class="macro-bar ${m.cls}"><i style="width:${barWidth(mp)}%"></i></div>
      </div>`;
    }).join('');

    const hero = `
      <section class="card hero-card" style="margin-top:13px" aria-label="Resumo do dia">
        <span class="hero-glow" aria-hidden="true"></span>
        <div class="hero-top">
          <div>
            <div class="kicker">${meals.length ? `${meals.length} ${meals.length === 1 ? 'refeição registrada' : 'refeições registradas'}` : 'Nenhuma refeição ainda'}</div>
            <div class="hero-title-row">
              <span class="hero-icon">${icon('bowl')}</span>
              <div>
                <div class="hero-title">${date === todayKey() ? 'Seu dia alimentar' : esc(E.longDate(E.parseDateKey(date)))}</div>
                <div class="hero-meta">${totals.grams > 0 ? `${fmtGrams(totals.grams)} g de comida · ${fmt1(totals.density * totals.grams / 100)} kcal em alimentos` : 'Descreva o que comeu e a quantidade'}</div>
              </div>
            </div>
          </div>
        </div>
        <div class="hero-kcal-row">
          <div>
            <div class="hero-kcal ${over ? 'is-over' : ''}">${fmtKcal(totals.kcal)}<small>kcal</small></div>
            <div class="hero-left ${remaining < 0 ? 'warn' : ''}">${remaining >= 0
              ? `Restam <strong>${fmtKcal(remaining)} kcal</strong> para a meta de ${fmtKcal(goals.kcal)}.`
              : `<strong>${fmtKcal(Math.abs(remaining))} kcal</strong> acima da meta de ${fmtKcal(goals.kcal)}.`}</div>
          </div>
          <div class="ring-wrap" aria-hidden="true">
            <svg viewBox="0 0 92 92">
              <defs>
                <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stop-color="#6ce4c6"/><stop offset=".55" stop-color="#15b3a6"/><stop offset="1" stop-color="#0b93b7"/>
                </linearGradient>
              </defs>
              <circle class="ring-bg" cx="46" cy="46" r="38"/>
              <circle class="ring-fill" cx="46" cy="46" r="38" stroke-dasharray="${ringC.toFixed(2)}" stroke-dashoffset="${ringOffset.toFixed(2)}"/>
            </svg>
            <div class="ring-copy"><strong>${fmtNum(Math.round(pct))}%</strong><span>da meta</span></div>
          </div>
        </div>
        <div class="progress-track"><span class="progress-fill ${over ? 'is-over' : ''}" style="width:${barWidth(pct)}%"></span></div>
        <div class="macro-grid">${macroTiles}</div>
        <div class="hero-actions">
          <button class="primary-btn" type="button" data-action="new-meal">${icon('plus')}Registrar refeição</button>
          <button class="soft-btn" type="button" data-action="open-resumos">${icon('chart')}Resumos</button>
        </div>
      </section>`;

    // Lista de refeições
    const mealCards = meals.slice().sort((a, b) => (a.time || '').localeCompare(b.time || '')).map(meal => {
      const t = E.mealTotals(meal);
      const hasPhoto = !!meal.photoId;
      const itemsPreview = meal.items.slice(0, 2).map(it => FOOD_MAP[it.foodId] ? FOOD_MAP[it.foodId].name : '').filter(Boolean).join(', ');
      const more = meal.items.length > 2 ? ` +${meal.items.length - 2}` : '';
      return `<button class="card meal-card" type="button" data-action="open-meal" data-id="${esc(meal.id)}" data-date="${date}">
        <span class="meal-thumb ${hasPhoto && !photoCache.has(meal.photoId) ? 'photo-loading' : ''}">${hasPhoto ? photoHtml(meal.photoId, meal.name, '') : icon('bowl')}</span>
        <span class="meal-copy">
          <span class="meal-name">${esc(meal.name)}</span>
          <span class="meal-time">${icon('clock')}${esc(meal.time)} · ${meal.items.length} ${meal.items.length === 1 ? 'item' : 'itens'}</span>
          <span class="meal-macros"><span><b>P</b> ${fmt1(t.p)} g</span><span><b>C</b> ${fmt1(t.c)} g</span><span><b>G</b> ${fmt1(t.f)} g</span><span><b>Fib</b> ${fmt1(t.fib)} g</span></span>
        </span>
        <span class="meal-side">
          <span class="meal-kcal"><strong>${fmtKcal(t.kcal)}</strong><span>kcal</span></span>
          ${icon('chevron-right')}
        </span>
      </button>`;
    }).join('');

    const mealsBlock = meals.length
      ? `<div class="section-head"><div><div class="kicker">Diário</div><h2 class="section-title">Refeições do dia</h2></div><span class="count-pill">${meals.length} ${meals.length === 1 ? 'refeição' : 'refeições'}</span></div>
         <div class="meal-list">${mealCards}</div>`
      : `<div class="section-head"><div><div class="kicker">Diário</div><h2 class="section-title">Refeições do dia</h2></div><span class="count-pill">vazio</span></div>
         <div class="card empty-card">
           <span class="empty-ic">${icon('camera')}</span>
           <div class="empty-copy">
             <h3>Nada registrado ainda</h3>
             <p>Fotografe o prato ou escreva o que comeu, ex.: <b>“2 ovos, 1 pão francês e 200 ml de café com leite”</b>.</p>
             <button class="soft-btn" type="button" data-action="new-meal">${icon('plus')}Adicionar refeição</button>
           </div>
         </div>`;

    // Densidade e micros
    const dinfo = E.densityInfo(totals.density);
    const microItems = MICROS.map(m => {
      const val = totals[m.key] || 0;
      const p = m.limit ? goalPct(val, m.goal) : goalPct(val, m.goal);
      const over = m.limit && p > 100;
      return `<div class="micro-item ${over ? 'is-over' : ''}">
        <span class="m-pct">${fmtNum(Math.round(p))}%</span>
        <span class="m-label">${esc(m.label)}</span>
        <span class="m-val"><strong>${m.unit === 'mcg' ? fmtNum(Math.round(val)) : (val >= 100 ? fmtNum(Math.round(val)) : fmt1(val))}</strong><span>${esc(m.unit)}</span></span>
        <div class="micro-bar"><i style="width:${barWidth(p)}%"></i></div>
      </div>`;
    }).join('');

    const microsCard = `
      <div class="section-head"><div><div class="kicker">Qualidade</div><h2 class="section-title">Densidade e micronutrientes</h2></div><span class="count-pill">por 100 g</span></div>
      <section class="card micros-card">
        <div class="density-row">
          <div class="density-badge">
            <span class="density-ic">${icon('scale')}</span>
            <div><span>Densidade calórica média</span><strong>${totals.grams > 0 ? `${fmtKcal(totals.density)} kcal / 100 g` : '—'}</strong></div>
          </div>
          ${densityTagHtml(totals.grams > 0 ? totals.density : 0)}
        </div>
        <p class="density-note">${esc(totals.grams > 0 ? dinfo.note : 'A densidade mostra quantas calorias cabem em 100 g do que você comeu. Registre refeições para calcular.')} ${totals.grams > 0 ? `Você comeu <b>${fmtGrams(totals.grams)} g</b> no total.` : ''}</p>
        <div class="micro-grid">${microItems}</div>
      </section>`;

    return weekCard + hero + mealsBlock + microsCard;
  }

  // -------------------------------------------------------------------------
  // Aba: Resumos
  // -------------------------------------------------------------------------
  function periodSummary(mode, offset) {
    const dates = mode === 'week' ? E.weekDatesForSummary(offset) : E.monthDatesForSummary(offset);
    const prevDates = E.previousDatesForMode(mode, offset);
    const summary = E.summarize(state, dates, state.goals);
    const prev = E.summarize(state, prevDates, state.goals);
    return { dates, summary, prev };
  }

  function renderSummaries() {
    const mode = ui.summaryMode;
    const offset = ui.summaryOffset[mode];
    const { dates, summary, prev } = periodSummary(mode, offset);
    const goals = state.goals;
    const a = summary.avg;
    const pct = summary.pctKcal;
    const ins = E.buildInsights(summary, mode, goals, prev);
    const canNext = offset < 0;

    const periodTitle = mode === 'week'
      ? E.weekRangeLabel(dates.map(E.parseDateKey))
      : E.monthYear(E.shiftMonth(offset));
    const periodKicker = mode === 'week'
      ? (offset === 0 ? 'Semana atual' : offset === -1 ? 'Semana passada' : offset < -1 ? `Há ${Math.abs(offset)} semanas` : `Em ${offset} semanas`)
      : (offset === 0 ? 'Mês atual' : offset === -1 ? 'Mês passado' : offset < -1 ? `Há ${Math.abs(offset)} meses` : `Em ${offset} meses`);

    const seg = `
      <div class="seg-control" role="tablist" aria-label="Período do resumo">
        <button class="seg-btn ${mode === 'week' ? 'is-active' : ''}" type="button" role="tab" aria-selected="${mode === 'week'}" data-action="summary-mode" data-mode="week">${icon('chart')}Semana</button>
        <button class="seg-btn ${mode === 'month' ? 'is-active' : ''}" type="button" role="tab" aria-selected="${mode === 'month'}" data-action="summary-mode" data-mode="month">${icon('calendar')}Mês</button>
      </div>`;

    const nav = `
      <div class="week-top" style="padding:0 4px 12px;align-items:center">
        <div style="min-width:0">
          <div class="kicker">${esc(periodKicker)}</div>
          <div class="summary-title" style="font-size:22px;margin-top:3px">${esc(periodTitle)}</div>
        </div>
        <div class="week-nav">
          <button class="icon-btn" type="button" data-action="summary-prev" aria-label="Período anterior">${icon('chevron-left')}</button>
          <button class="icon-btn" type="button" data-action="summary-next" aria-label="Próximo período" ${canNext ? '' : 'disabled'}>${icon('chevron-right')}</button>
          ${offset !== 0 ? '<button class="today-btn" type="button" data-action="summary-today">Atual</button>' : ''}
        </div>
      </div>`;

    const totalKcal = summary.sum.kcal;
    const insightHtml = ins.map(i => `<li class="insight-item ${i.tone === 'warn' ? 'is-warn' : i.tone === 'good' ? 'is-good' : ''}">${icon(i.tone === 'warn' ? 'info' : i.tone === 'good' ? 'check' : 'sparkles')}<span>${i.html}</span></li>`).join('');

    const hero = `
      <section class="card summary-hero">
        <div class="summary-head">
          <span class="summary-icon">${icon(mode === 'week' ? 'chart' : 'calendar')}</span>
          <div class="summary-head-copy">
            <div class="kicker">Resumo ${mode === 'week' ? 'semanal' : 'mensal'}</div>
            <div class="summary-title">${summary.loggedDays ? 'Média por dia registrado' : 'Sem registros no período'}</div>
          </div>
        </div>
        <div class="summary-stats">
          <div class="summary-stat"><span>Média kcal/dia</span><strong>${fmtKcal(a.kcal)}<small> kcal</small></strong><small>meta ${fmtKcal(goals.kcal)} · ${fmtNum(Math.round(pct))}%</small></div>
          <div class="summary-stat"><span>Dias registrados</span><strong>${summary.loggedDays}<small> / ${summary.totalDays}</small></strong><small>${summary.mealsTotal} ${summary.mealsTotal === 1 ? 'refeição' : 'refeições'} no total</small></div>
          <div class="summary-stat"><span>Dias na meta</span><strong>${summary.kcalInGoal}<small> dias</small></strong><small>entre 90% e 110% da meta</small></div>
        </div>
        <div class="summary-week">
          <div class="summary-week-head"><span>Média x meta de calorias</span><strong>${summary.loggedDays ? `${fmtKcal(a.kcal)} / ${fmtKcal(goals.kcal)} kcal` : '—'}</strong></div>
          <div class="progress-track"><span class="progress-fill ${pct > 110 ? 'is-over' : ''}" style="width:${summary.loggedDays ? barWidth(pct) : 0}%"></span></div>
          <p class="summary-week-note">${summary.loggedDays
            ? `Total de <b>${fmtKcal(totalKcal)} kcal</b> no período${mode === 'week' ? ` (${fmt1(summary.sum.meals / Math.max(1, summary.loggedDays))} refeições/dia em média)` : ''}. ${pct > 110 ? 'Média acima da meta.' : pct < 85 ? 'Média abaixo da meta.' : 'Média dentro da faixa da meta.'}`
            : 'Assim que você registrar refeições, este quadro mostra a média diária, a constância e a aderência à meta.'}</p>
        </div>
        <ul class="insight-list">${insightHtml}</ul>
        <div class="summary-copy-row">
          <button class="soft-btn" type="button" data-action="copy-summary">${icon('copy')}Copiar resumo em texto</button>
        </div>
        <p class="summary-note">Médias calculadas apenas sobre os dias registrados. Valores de alimentos são aproximados — use como referência de hábitos, não como prescrição.</p>
      </section>`;

    // Gráfico semanal
    let chart = '';
    if (mode === 'week') {
      const maxVal = Math.max(goals.kcal * 1.15, ...dates.map(k => E.dayTotals(state, k).kcal), 1);
      const cols = dates.map((key, i) => {
        const t = E.dayTotals(state, key);
        const d = E.parseDateKey(key);
        const h = t.kcal > 0 ? Math.max(4, Math.round((t.kcal / maxVal) * 100)) : 0;
        const cls = ['bar-col'];
        if (!t.meals) cls.push('is-empty');
        if (key === todayKey()) cls.push('is-today');
        if (t.kcal > goals.kcal * 1.1) cls.push('is-over');
        return `<button class="${cls.join(' ')}" type="button" data-action="jump-day" data-date="${key}" aria-label="${esc(E.WEEKDAYS[d.getDay()] + ': ' + fmtKcal(t.kcal) + ' kcal')}">
          <span class="bar-value">${t.kcal > 0 ? fmtKcal(t.kcal) : ''}</span>
          <span class="bar-track"><i class="bar-fill" style="height:${h}%"></i></span>
          <span class="bar-label">${E.WEEKDAYS_SHORT[d.getDay()]}</span>
        </button>`;
      }).join('');
      chart = `
        <section class="card chart-card">
          <div class="card-head"><div><h3>Calorias por dia</h3><div class="card-sub">Toque em um dia para abrir o diário</div></div><span class="count-pill">meta ${fmtKcal(goals.kcal)}</span></div>
          <div class="bar-chart">${cols}</div>
          <div class="chart-foot"><span>Média: <b>${fmtKcal(a.kcal)} kcal</b></span><span class="chart-key"><i></i>dentro/abaixo <i class="over"></i>acima de 110%</span></div>
        </section>`;
    }

    // Calendário mensal (heatmap)
    let heatmap = '';
    if (mode === 'month') {
      const m = E.shiftMonth(offset);
      const year = m.getFullYear(), month = m.getMonth();
      const firstDow = new Date(year, month, 1, 12).getDay();
      const blanks = Array.from({ length: firstDow }, () => '<div class="month-blank" aria-hidden="true"></div>').join('');
      const dows = E.WEEKDAYS_SHORT.map(d => `<div class="month-dow">${d}</div>`).join('');
      const days = dates.map(key => {
        const d = E.parseDateKey(key);
        const t = E.dayTotals(state, key);
        const future = key > todayKey();
        const logged = t.meals > 0;
        const ratio = logged && goals.kcal > 0 ? t.kcal / goals.kcal : 0;
        const heat = logged ? Math.max(0.16, Math.min(0.95, ratio)) : 0;
        const cls = ['mday'];
        if (!logged) cls.push('is-empty'); else cls.push('is-logged');
        if (logged && ratio >= 0.7 && ratio <= 1.1) cls.push('is-high');
        if (logged && ratio > 1.1) cls.push('is-over');
        if (key === todayKey()) cls.push('is-today');
        if (future) cls.push('is-future');
        const kcalLabel = logged ? (t.kcal >= 1000 ? `${fmt1(t.kcal / 1000)}k` : fmtNum(Math.round(t.kcal))) : '';
        return `<button class="${cls.join(' ')}" type="button" data-action="jump-day" data-date="${key}" style="--heat:${heat.toFixed(2)}" aria-label="${esc(d.getDate() + ': ' + (logged ? fmtKcal(t.kcal) + ' kcal' : 'sem registro'))}"><b>${d.getDate()}</b><span>${kcalLabel}</span></button>`;
      }).join('');
      heatmap = `
        <section class="card month-card">
          <div class="month-top"><div><h3>Calendário do mês</h3><div class="card-sub">Quanto mais forte, mais calorias no dia · toque para abrir</div></div></div>
          <div class="month-grid">${dows}${blanks}${days}</div>
          <div class="month-legend"><span>menos</span><i style="--heat:.2"></i><i style="--heat:.45"></i><i style="--heat:.75"></i><i class="l4"></i><span>mais / na meta</span><i class="over"></i><span>acima da meta</span></div>
        </section>`;
    }

    // Comparação com período anterior
    let compare = '';
    if (prev.loggedDays && summary.loggedDays) {
      const tr = E.trendBetween(summary, prev);
      const dir = v => v == null ? null : v > 0 ? 'up' : v < 0 ? 'down' : 'flat';
      const arrow = v => v == null ? '—' : `${v > 0 ? '▲' : v < 0 ? '▼' : '■'} ${v === 0 ? 'igual' : `${fmtNum(Math.abs(v))}%`}`;
      const row = (label, cur, v) => `<div class="summary-week-head" style="padding:7px 2px;border-top:1px solid var(--line-soft)"><span style="text-transform:none;letter-spacing:0;font-size:11.5px;color:var(--muted);font-weight:650">${label}</span><strong>${cur} <span style="color:${v == null || v === 0 ? 'var(--muted-2)' : Math.abs(v) >= 8 ? (label.includes('Densidade') ? 'var(--aqua-strong)' : 'var(--accent-strong)') : 'var(--muted-2)'}">${arrow(v)}</span></strong></div>`;
      compare = `
        <section class="card chart-card" style="margin-top:13px">
          <div class="card-head"><div><h3>Comparado ao período anterior</h3><div class="card-sub">${mode === 'week' ? 'Semana anterior' : 'Mês anterior'}: ${prev.loggedDays} ${prev.loggedDays === 1 ? 'dia registrado' : 'dias registrados'} · média ${fmtKcal(prev.avg.kcal)} kcal</div></div></div>
          <div style="margin-top:8px">
            ${row('Calorias médias', `${fmtKcal(a.kcal)} kcal`, tr && tr.kcal)}
            ${row('Proteína média', `${fmt1(a.p)} g`, tr && tr.p)}
            ${row('Fibras médias', `${fmt1(a.fib)} g`, tr && tr.fib)}
            ${row('Densidade média', `${fmtKcal(summary.density)} kcal/100 g`, tr && tr.density)}
          </div>
        </section>`;
    }

    // Top alimentos
    let topFoods = '';
    if (summary.topFoods.length) {
      const maxK = summary.topFoods[0].kcal || 1;
      const rows = summary.topFoods.map((f, i) => `<li class="rank-item">
        <span class="rank-num">${i + 1}</span>
        <span class="rank-copy"><strong>${esc(f.name)}</strong><span>${fmtGrams(f.grams)} g no período · ${f.count}x · ${fmtNum(Math.round((f.kcal / maxK) * 100))}% das calorias do topo</span></span>
        <span class="rank-side">${fmtKcal(f.kcal)}<small>kcal</small></span>
      </li>`).join('');
      topFoods = `
        <div class="section-head"><div><div class="kicker">Protagonistas</div><h2 class="section-title">Alimentos que mais somaram calorias</h2></div></div>
        <section class="card" style="padding:13px 14px"><ul class="rank-list" style="margin-top:0">${rows}</ul></section>`;
    }

    return seg + nav + hero + chart + compare + heatmap + topFoods;
  }

  // -------------------------------------------------------------------------
  // Aba: Catálogo
  // -------------------------------------------------------------------------
  function catalogUses(cat) {
    // Conta registros no diário que têm os mesmos itens (comparação simples por foodId)
    let uses = 0;
    const sig = cat.items.map(i => i.foodId).sort().join('|');
    Object.values(state.meals).forEach(list => list.forEach(m => {
      if (m.items.map(i => i.foodId).sort().join('|') === sig) uses += 1;
    }));
    return uses;
  }

  function addCustomFood(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const name = String(raw.name || '').trim();
    const normName = E.norm(name);
    if (!normName) return null;
    const existing = (state.customFoods || []).find(f => E.norm(f.name) === normName);
    const id = existing ? existing.id : 'cf_' + Date.now().toString(36) + Math.random().toString(36).replace(/[^a-z0-9]/g, '').slice(0, 4);
    const clean = normalizeCustomFood({ ...raw, id });
    if (!clean) return null;
    state.customFoods = (state.customFoods || []).filter(f => f.id !== clean.id && E.norm(f.name) !== normName).concat(clean);
    if (window.NUTRE_DB && window.NUTRE_DB.setCustomFoods) window.NUTRE_DB.setCustomFoods(state.customFoods);
    saveState();
    return clean;
  }

  function removeCustomFood(id) {
    const food = (state.customFoods || []).find(f => f.id === id);
    if (!food) return null;
    state.customFoods = state.customFoods.filter(f => f.id !== id);
    Object.keys(state.meals || {}).forEach(date => {
      const list = state.meals[date];
      if (!Array.isArray(list)) return;
      const next = list.map(m => ({ ...m, items: (m.items || []).filter(it => it.foodId !== id) })).filter(m => m.items.length);
      if (next.length) state.meals[date] = next;
      else delete state.meals[date];
    });
    state.catalog = (state.catalog || []).map(c => ({ ...c, items: (c.items || []).filter(it => it.foodId !== id) })).filter(c => c.items.length);
    if (window.NUTRE_DB && window.NUTRE_DB.setCustomFoods) window.NUTRE_DB.setCustomFoods(state.customFoods);
    saveState();
    return food;
  }

  function renderCatalog() {
    const list = state.catalog.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    const custom = (state.customFoods || []).slice().sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    const intro = `
      <section class="card catalog-intro">
        <h2>Seu catálogo de <em>refeições</em></h2>
        <p>Fotografe um prato, descreva os ingredientes e quantidades uma vez. Depois é só repetir no diário com um toque — e a Nutri também pode sugerir a partir daqui.</p>
        <button class="primary-btn" type="button" data-action="new-meal-catalog">${icon('camera')}Fotografar nova refeição</button>
        <button class="soft-btn" type="button" data-action="online-open" style="margin-top:8px;width:100%;position:relative">${icon('search')}Buscar alimento na internet</button>
      </section>`;
    const customSection = custom.length ? `<div class="section-head"><div><div class="kicker">Banco local</div><h2 class="section-title">Meus alimentos</h2></div><span class="count-pill">${custom.length} ${custom.length === 1 ? 'alimento' : 'alimentos'}</span></div>
      <div class="catalog-grid custom-foods">${custom.map(f => {
        const p = f.per;
        const brand = f.source && f.source.brand ? f.source.brand : '';
        const provider = f.source && f.source.provider ? f.source.provider : '';
        return `<div class="card custom-food-card">
          <div class="custom-food-head"><strong>${esc(f.name)}</strong><span>${esc([brand, provider].filter(Boolean).join(' · ') || 'Salvo por você')}</span></div>
          <div class="custom-food-macros"><span><b>${fmtKcal(p.kcal)}</b> kcal</span><span>P ${fmt1(p.p)} g</span><span>C ${fmt1(p.c)} g</span><span>G ${fmt1(p.f)} g</span><span>Fib ${fmt1(p.fib)} g</span></div>
          <div class="custom-food-foot"><small>por 100 g</small><button class="soft-btn small danger" type="button" data-action="custom-food-remove" data-id="${esc(f.id)}">${icon('trash')}Remover</button></div>
        </div>`;
      }).join('')}</div>` : '';
    if (!list.length) {
      return intro + customSection + `<div class="section-head"><div><div class="kicker">Favoritos</div><h2 class="section-title">Refeições salvas</h2></div><span class="count-pill">0</span></div>
        <div class="card empty-card">
          <span class="empty-ic">${icon('book')}</span>
          <div class="empty-copy"><h3>Seu catálogo está vazio</h3><p>Ao registrar uma refeição, ative <b>“Guardar no catálogo”</b> para guardar a foto e as porções e repetir quando quiser.</p></div>
        </div>`;
    }
    const cards = list.map(cat => {
      const t = E.nutrientsForItems(cat.items);
      const uses = catalogUses(cat);
      const hasPhoto = !!cat.photoId;
      return `<button class="card catalog-card" type="button" data-action="open-catalog" data-id="${esc(cat.id)}">
        <span class="catalog-photo ${hasPhoto && !photoCache.has(cat.photoId) ? 'photo-loading' : ''}">
          ${hasPhoto ? photoHtml(cat.photoId, cat.name, '') : icon('bowl')}
          <span class="photo-tag">${icon('clock')}${hasPhoto ? 'foto' : 'sem foto'}</span>
        </span>
        <span class="catalog-body">
          <span class="catalog-name">${esc(cat.name)}</span>
          <span class="catalog-kcal"><strong>${fmtKcal(t.kcal)}</strong><span>kcal</span></span>
          <span class="catalog-macros"><span class="mini-pill">P ${fmt1(t.p)} g</span><span class="mini-pill">C ${fmt1(t.c)} g</span><span class="mini-pill aqua">G ${fmt1(t.f)} g</span><span class="mini-pill">Fib ${fmt1(t.fib)} g</span></span>
          <span class="catalog-uses">${fmtGrams(t.grams)} g · ${uses > 0 ? `${uses}x no diário` : 'ainda não repetida'}</span>
        </span>
      </button>`;
    }).join('');
    return intro + customSection + `<div class="section-head"><div><div class="kicker">Favoritos</div><h2 class="section-title">Refeições salvas</h2></div><span class="count-pill">${list.length} ${list.length === 1 ? 'receita' : 'receitas'}</span></div>
      <div class="catalog-grid">${cards}</div>`;
  }

  // -------------------------------------------------------------------------
  // Aba: Nutri (assistente)
  // -------------------------------------------------------------------------
  const CHIPS = [
    'Resumo de hoje',
    'Qual meu percentual de gordura?',
    'Quantas calorias para reduzir gordura?',
    'Sugestões com fibras',
    'E se eu adicionar 2 ovos?',
    'Como está minha semana?'
  ];
  const CHAT_GREETING = `<strong>Oi! Eu sou a Nutri.</strong> Sua assistente de hábitos alimentares. Leio seu diário e seu perfil corporal, resumo o dia, digo o que falta para a meta, sugiro alimentos, ajusto porções e simulo o impacto de adicionar ou trocar algo. <span class="md-h">Experimente perguntar:</span><ul><li>“Qual meu percentual de gordura?”</li><li>“Quantas calorias para reduzir gordura?”</li><li>“O que falta para bater a meta?”</li><li>“E se eu adicionar 100 g de feijão?”</li></ul><p style="margin-top:7px;font-size:11px;color:var(--muted)">Você também pode anexar uma foto corporal ou de refeição pelo botão de câmera — a análise visual depende da IA na nuvem ativada em Ajustes.</p>`;

  function userMessageHtml(m) {
    const att = m.attachment && m.attachment.photoId
      ? `<button type="button" class="chat-bubble-photo" data-action="view-photo" data-photo="${esc(m.attachment.photoId)}" data-label="${esc(m.attachment.label || 'Foto')}">${photoHtml(m.attachment.photoId, m.attachment.label || 'Foto')}<span>${icon('camera')}${esc(m.attachment.label || 'Foto')}</span></button>`
      : '';
    return `<div class="msg is-user"><div class="msg-body"><div class="bubble ${att ? 'has-photo' : ''}">${att}<div class="bubble-text">${esc(m.html)}</div></div></div></div>`;
  }

  function renderChatBody() {
    const ai = state.settings.ai;
    const msgs = state.chat.length ? state.chat : [{ role: 'assistant', html: CHAT_GREETING, actions: [], source: 'local' }];
    return msgs.map(m => {
      if (m.role === 'user') return userMessageHtml(m);
      const acts = (m.actions || []).map(a => `<button class="run-btn ${a.tone === 'undo' ? 'undo' : ''}" type="button" data-action="chat-run" data-cmd="${esc(a.cmd)}">${a.tone === 'undo' ? icon('undo') : icon(a.icon || 'plus')}${esc(a.label)}</button>`).join('');
      return `<div class="msg"><span class="msg-avatar">${icon('leaf')}</span><div class="msg-body"><div class="bubble">${m.html}</div>${acts ? `<div class="msg-actions">${acts}</div>` : ''}</div></div>`;
    }).join('');
  }

  function renderAssistant() {
    const ai = state.settings.ai;
    const cloudOn = !!(ai.enabled && ai.apiKey);
    const chips = CHIPS.map(c => `<button class="suggest-chip" type="button" data-action="chat-chip" data-text="${esc(c)}">${esc(c)}</button>`).join('');
    const att = ui.chatAttachment;
    const attBar = att ? `<div class="chat-attach-bar" id="chat-attach-preview">
        <span class="chat-attach-thumb">${att.dataUrl ? `<img src="${att.dataUrl}" alt="">` : photoHtml(att.photoId, att.label || 'Foto anexada')}</span>
        <span class="chat-attach-copy"><strong>${icon('camera')}Foto anexada</strong><span>${esc(att.label || 'Foto')} · ${att.dataUrl ? 'será enviada com sua próxima pergunta' : 'vai junto com sua próxima pergunta'}</span></span>
        <button class="item-remove" type="button" data-action="chat-attach-remove" aria-label="Remover foto anexada">${icon('xmark')}</button>
      </div>` : '';
    return `
      <section class="card chat-card">
        <div class="chat-head">
          <span class="chat-avatar">${icon('sparkles')}</span>
          <div class="chat-head-copy">
            <div class="kicker">Assistente</div>
            <div class="chat-name">Nutri, <em>sua parceira de hábitos</em></div>
          </div>
          <span class="ai-pill ${cloudOn ? 'on' : ''}" title="${cloudOn ? 'Respostas livres via IA na nuvem quando necessário' : 'Funciona 100% no seu aparelho'}">${icon(cloudOn ? 'cloud' : 'lock')}${cloudOn ? 'IA + local' : 'No aparelho'}</span>
        </div>
        <div class="chat-scroll" id="chat-scroll">${renderChatBody()}</div>
        <div class="chat-suggest" aria-label="Perguntas sugeridas">${chips}</div>
        <form class="chat-form" id="chat-form" data-form="chat" autocomplete="off">
          <button class="chat-attach-btn ${att ? 'has-att' : ''}" type="button" data-action="chat-attach" aria-label="Anexar foto à mensagem" title="Anexar foto">${icon('camera')}</button>
          <input type="file" id="chat-photo-file" data-change="chat-photo-file" accept="image/*" hidden>
          <input class="text-input" id="chat-input" name="q" type="text" placeholder="${att ? 'Pergunte sobre a foto…' : 'Pergunte ou peça um ajuste…'}" maxlength="400" aria-label="Mensagem para a Nutri" enterkeyhint="send">
          <button class="chat-send" type="submit" aria-label="Enviar">${icon('send')}</button>
        </form>
        ${attBar}
        <p class="chat-note">${cloudOn ? 'Comandos locais funcionam sempre; perguntas livres e fotos anexadas vão para a IA configurada em Ajustes — somente quando você envia.' : 'Funciona offline e sem conta. Fotos anexadas só são analisadas com a IA na nuvem ativada em Ajustes.'} Sugestões e estimativas são educativas, não substituem nutricionista ou médico.</p>
      </section>`;
  }

  function scrollChat() {
    const el = document.getElementById('chat-scroll');
    if (el) el.scrollTop = el.scrollHeight;
  }

  // -------------------------------------------------------------------------
  // Aba: Corpo (medidas, composição estimada, metas e fotos)
  // -------------------------------------------------------------------------
  function renderBody() {
    const a = B.analyze(state.body);
    const goals = state.goals;
    const hasEntry = a.entries.length > 0;
    const viewLabel = v => (B.VIEWS.find(x => x[0] === v) || ['', 'Foto'])[1];
    const mKeys = [
      ['waist', 'cintura'], ['hip', 'quadril'], ['neck', 'pescoço'], ['chest', 'peito'],
      ['arm', 'braço'], ['thigh', 'coxa'], ['calf', 'panturrilha']
    ];
    const dateShort = key => E.shortDate(E.parseDateKey(key));

    // Hero
    let hero;
    if (!hasEntry) {
      hero = `<section class="card body-hero">
        <div class="settings-head">
          <span class="settings-ic">${icon('scale')}</span>
          <div class="settings-copy"><div class="kicker">Seu corpo</div><div class="body-hero-title">Medidas, peso e <em>fotos</em></div></div>
        </div>
        <p class="body-lead">Envie seu peso, medidas (cintura, pescoço, quadril…) e fotos corporais. Com isso a Nutri estima seu percentual de gordura por fórmulas, calcula seu gasto diário e sugere uma meta de calorias para o seu objetivo — e usa tudo como referência nas conversas.</p>
        <ul class="body-bullets">
          <li>${icon('check')}<span><b>Check-in:</b> peso e medidas atuais, leva menos de um minuto.</span></li>
          <li>${icon('check')}<span><b>Fotos:</b> frente, lado e costas (opcionais), guardadas só neste aparelho.</span></li>
          <li>${icon('check')}<span><b>Meta:</b> a Nutri calcula calorias e macros, e você aplica com um toque.</span></li>
        </ul>
        <div class="body-actions">
          <button class="primary-btn" type="button" data-action="new-checkin">${icon('plus')}Fazer primeiro check-in</button>
          <button class="soft-btn" type="button" data-action="edit-body-profile">${icon('sliders')}Perfil e objetivo</button>
        </div>
        <p class="detail-note">As estimativas por fórmulas de fita métrica têm margem de erro de cerca de ±3 a 4 pontos percentuais. Não são diagnóstico nem substituem avaliação profissional.</p>
      </section>`;
    } else {
      const w = a.weight;
      const bfText = a.bf ? fmtNum(Math.round(a.bf.value)) : '—';
      const trendTxt = a.trend && a.trend.points > 1 && a.trend.days > 0
        ? `${a.trend.delta > 0 ? '+' : a.trend.delta < 0 ? '−' : ''}${fmtNum(Math.abs(a.trend.delta), 1)} kg desde ${dateShort(a.trend.first.date)}`
        : (a.weightInfo ? `check-in de ${dateShort(a.weightInfo.date)}` : 'sem peso registrado');
      const comp = [];
      if (a.bf && w) {
        comp.push(['Massa gorda', `${fmtNum(a.fatMass, 1)} kg`, 'estimada']);
        comp.push(['Massa magra', `${fmtNum(a.leanMass, 1)} kg`, 'estimada']);
      }
      if (a.bmi) comp.push(['IMC', fmtNum(a.bmi, 1), a.bmiInfo ? a.bmiInfo.label : '']);
      if (a.whtr) comp.push(['Cintura / altura', fmtNum(a.whtr, 2), a.whtrInfo ? a.whtrInfo.label : '']);
      const compHtml = comp.length ? `<div class="body-comp">${comp.map(c => `<div class="body-comp-item"><span>${esc(c[0])}</span><strong>${esc(c[1])}</strong><small>${esc(c[2])}</small></div>`).join('')}</div>` : '';
      const warn = a.bmiInfo && a.bmiInfo.tone === 'warn'
        ? `<div class="note-warn">${icon('info')}<span>IMC de ${fmtNum(a.bmi, 1)} fica em “${esc(a.bmiInfo.label)}”. O IMC não distingue músculo de gordura — veja também o percentual estimado e as medidas.</span></div>` : '';
      const heroDate = a.latest ? dateShort(a.latest.date) : dateShort(todayKey());
      hero = `<section class="card body-hero">
        <span class="hero-glow" aria-hidden="true"></span>
        <div class="settings-head">
          <span class="settings-ic">${icon('scale')}</span>
          <div class="settings-copy"><div class="kicker">Seu corpo · check-in de ${esc(heroDate)}</div><div class="body-hero-title">Seu corpo, <em>em números</em></div></div>
        </div>
        <div class="body-stats">
          <div class="bstat is-main"><span>Peso atual</span><strong>${w ? fmtNum(w, 1) : '—'}<small> kg</small></strong><small>${esc(trendTxt)}</small></div>
          <div class="bstat is-main"><span>% de gordura</span><strong>${bfText}<small>%</small></strong><small>${a.bf ? `estimativa por ${a.bf.method === 'navy' ? 'fita' : 'IMC/idade'} · faixa ${a.bf.min}–${a.bf.max}%` : 'faltam medidas'}</small></div>
          <div class="bstat"><span>Gasto diário</span><strong>${a.tdee ? fmtKcal(a.tdee) : '—'}<small> kcal</small></strong><small>${a.bmr ? `TMB ${fmtKcal(a.bmr)} kcal` : 'complete o perfil'}</small></div>
        </div>
        ${compHtml}
        ${warn}
        <div class="body-actions">
          <button class="primary-btn" type="button" data-action="new-checkin">${icon('plus')}Novo check-in</button>
          <button class="soft-btn" type="button" data-action="edit-body-profile">${icon('sliders')}Perfil e objetivo</button>
        </div>
        <p class="detail-note">${a.bf ? `% de gordura estimado pela ${esc(a.bf.methodLabel)}${a.bf.method === 'navy' && a.deur != null ? `; a conferência por IMC/idade daria ${fmtNum(Math.round(a.deur))}%` : ''}. ` : ''}${a.bf ? 'Faixa de erro típica de ±3–4 pontos. ' : ''}Estimativas aproximadas, não são diagnóstico.</p>
      </section>`;
    }

    // Plano calórico
    let planCard;
    if (a.plan) {
      const p = a.plan;
      const g = B.goalOf(p.goal);
      const t = a.timeline;
      const sameKcal = Math.abs(goals.kcal - p.kcal) <= 10;
      const sameMacros = Math.abs(goals.p - p.protein) <= 5 && Math.abs(goals.c - p.carbs) <= 10 && Math.abs(goals.f - p.fat) <= 5 && Math.abs(goals.fib - p.fiber) <= 3;
      const applied = sameKcal && sameMacros;
      const goalNote = a.goalOverridden ? `<p class="plan-hint">Calculado para “${esc(g.label)}”; seu perfil está em “${esc(B.goalOf(a.profileGoal).label)}”.</p>` : '';
      const paceTxt = p.goal === 'cut' ? `Déficit de ~${fmtKcal(Math.abs(p.delta))} kcal/dia · ritmo ~${fmtNum(p.kgWeek, 2)} kg/semana`
        : p.goal === 'gain' ? `Superávit de ~${fmtKcal(p.delta)} kcal/dia · ritmo ~${fmtNum(p.kgWeek, 2)} kg/semana`
        : 'Manutenção do peso atual';
      let tlTxt;
      if (t) {
        const wks = Math.round(t.weeks);
        const wTxt = t.weeks >= 1 ? `${fmtNum(wks)} ${wks === 1 ? 'semana' : 'semanas'}` : 'algumas semanas';
        tlTxt = `Para chegar a <strong>${fmtNum(t.targetBf)}% de gordura</strong> (≈ ${fmtNum(t.targetWeight, 1)} kg, perdendo ~${fmtNum(t.fatKg, 1)} kg de gordura): cerca de <strong>${wTxt}</strong> no ritmo de ${fmtNum(t.kgWeek, 2)} kg/semana, por volta de <strong>${dateShort(t.date)} de ${E.parseDateKey(t.date).getFullYear()}</strong>.`;
      } else if (a.bfNote === 'igual') {
        tlTxt = 'Sua meta de % de gordura já está igual ou acima da estimativa atual. Ajuste a meta no perfil se quiser.';
      } else if (a.bf) {
        tlTxt = 'Defina uma meta de % de gordura no perfil para ver o tempo estimado.';
      } else {
        tlTxt = `Para ver o tempo até a meta de % de gordura, complete as medidas (cintura, pescoço${a.sex === 'f' ? ' e quadril' : ''}) no próximo check-in.`;
      }
      const askText = `Quantas calorias para ${p.goal === 'maintain' ? 'manter meu peso' : p.goal === 'gain' ? 'ganhar massa' : 'reduzir gordura'}?`;
      planCard = `<div class="section-head"><div><div class="kicker">Objetivo</div><h2 class="section-title">Sua meta de calorias</h2></div><span class="count-pill">${esc(g.label)}</span></div>
        <section class="card body-plan">
          <div class="plan-top">
            <div><span class="plan-label">Para ${esc(g.verb)}</span><div class="plan-kcal">${fmtKcal(p.kcal)}<small>kcal/dia</small></div></div>
            ${applied ? `<span class="plan-applied">${icon('check')}É a sua meta atual</span>` : `<span class="plan-compare">meta atual ${fmtKcal(goals.kcal)} kcal</span>`}
          </div>
          <p class="plan-pace">${esc(paceTxt)} · TMB estimada ${fmtKcal(p.bmr)} kcal · gasto diário ${fmtKcal(p.tdee)} kcal.</p>
          <div class="meal-totals plan-macros">
            <div class="mt-item"><span>Proteína</span><strong>${fmtNum(p.protein)} g</strong></div>
            <div class="mt-item"><span>Carboid.</span><strong>${fmtNum(p.carbs)} g</strong></div>
            <div class="mt-item"><span>Gordura</span><strong>${fmtNum(p.fat)} g</strong></div>
            <div class="mt-item"><span>Fibras</span><strong>${fmtNum(p.fiber)} g</strong></div>
          </div>
          <p class="plan-timeline">${tlTxt}</p>
          ${goalNote}
          ${a.warnings.slice(0, 2).map(w => `<div class="note-warn">${icon('info')}<span>${esc(w)}</span></div>`).join('')}
          <div class="body-actions">
            ${applied
              ? `<button class="primary-btn" type="button" data-action="ask-nutri" data-text="${esc(askText)}">${icon('sparkles')}Perguntar à Nutri sobre o plano</button>`
              : `<button class="primary-btn" type="button" data-action="apply-body-goal">${icon('check')}Aplicar como meta diária</button>
                 <button class="soft-btn" type="button" data-action="ask-nutri" data-text="${esc(askText)}">${icon('sparkles')}Perguntar</button>`}
          </div>
          <p class="detail-note">Contas aproximadas: 1 kg de gordura ≈ 7.700 kcal; déficit limitado a 25% do gasto e piso de ${fmtKcal(p.floor)} kcal/dia; proteína a ${fmtNum(p.proteinPerKg, 1)} g/kg. Se você tem condição de saúde, histórico de transtorno alimentar, está grávida ou usa medicamentos, procure orientação profissional antes de mudar a meta.</p>
        </section>`;
    } else {
      planCard = `<div class="section-head"><div><div class="kicker">Objetivo</div><h2 class="section-title">Sua meta de calorias</h2></div><span class="count-pill">faltam dados</span></div>
        <section class="card body-plan">
          <p class="plan-timeline">Para calcular sua meta, ainda falta: <strong>${esc(a.missPlan.join(', ') || 'peso e perfil')}</strong>.</p>
          <div class="body-actions">
            <button class="primary-btn" type="button" data-action="new-checkin">${icon('plus')}${hasEntry ? 'Completar medidas' : 'Fazer check-in'}</button>
            <button class="soft-btn" type="button" data-action="edit-body-profile">${icon('sliders')}Completar perfil</button>
          </div>
          <p class="detail-note">Com peso, altura, sexo e as medidas de cintura e pescoço (quadril, para mulheres) a Nutri estima seu percentual de gordura e calcula o gasto diário.</p>
        </section>`;
    }

    // Fotos
    const photos = [];
    a.entries.slice().reverse().forEach(e => (e.photos || []).forEach(ph => { if (photos.length < 9) photos.push({ view: ph.view, photoId: ph.photoId, date: e.date }); }));
    const photosCard = photos.length ? `<div class="section-head"><div><div class="kicker">Evolução visual</div><h2 class="section-title">Fotos corporais</h2></div><span class="count-pill">${a.photoCount} ${a.photoCount === 1 ? 'foto' : 'fotos'}</span></div>
      <section class="card body-photos-card">
        <div class="body-photos">${photos.map(ph => `<button class="body-photo-btn ${photoCache.has(ph.photoId) ? '' : 'photo-loading'}" type="button" data-action="view-photo" data-photo="${esc(ph.photoId)}" data-label="${esc(viewLabel(ph.view) + ' · ' + dateShort(ph.date))}">${photoHtml(ph.photoId, 'Foto corporal ' + viewLabel(ph.view))}<span>${esc(viewLabel(ph.view))} · ${esc(dateShort(ph.date))}</span></button>`).join('')}</div>
        <p class="detail-note">Toque para ampliar. As fotos ficam no armazenamento deste navegador (IndexedDB). Ao anexar uma foto na conversa com a IA na nuvem ativada, ela é enviada só ao provedor que você configurou.</p>
      </section>` : '';

    // Histórico de check-ins
    const history = a.entries.slice().reverse();
    const historyCard = history.length ? `<div class="section-head"><div><div class="kicker">Histórico</div><h2 class="section-title">Check-ins</h2></div><span class="count-pill">${history.length}</span></div>
      <section class="card checkin-card">
        <div class="checkin-list">${history.map(e => {
          const parts = [
            e.weight ? `${fmtNum(e.weight, 1)} kg` : '',
            ...mKeys.map(([k, label]) => e[k] ? `${label} ${fmtNum(e[k], 1)}` : '')
          ].filter(Boolean);
          const fcount = (e.photos || []).length;
          return `<div class="checkin-row">
            <div class="checkin-copy">
              <strong>${esc(dateShort(e.date))}${e.date === todayKey() ? ' · hoje' : ''}${fcount ? ` · ${fcount} ${fcount === 1 ? 'foto' : 'fotos'}` : ''}</strong>
              <span>${esc(parts.join(' · ') || 'sem medidas')}${parts.length ? ' (cm)' : ''}</span>
              ${e.note ? `<small>${esc(e.note)}</small>` : ''}
            </div>
            <button class="icon-btn" type="button" data-action="edit-checkin" data-id="${esc(e.id)}" aria-label="Editar check-in">${icon('edit')}</button>
            <button class="icon-btn danger" type="button" data-action="delete-checkin" data-id="${esc(e.id)}" aria-label="Excluir check-in">${icon('trash')}</button>
          </div>`;
        }).join('')}</div>
        <p class="detail-note">Medidas em centímetros. Se um campo não for repetido em um check-in novo, a Nutri continua usando o último valor informado.</p>
      </section>` : '';

    // Atalhos para a Nutri
    const askCard = `<div class="section-head"><div><div class="kicker">Com a Nutri</div><h2 class="section-title">Pergunte sobre seu corpo</h2></div></div>
      <section class="card body-ask">
        <div class="ask-chips">
          <button class="chip-btn" type="button" data-action="ask-nutri" data-text="Qual meu percentual de gordura?">${icon('drop')}% de gordura estimado</button>
          <button class="chip-btn" type="button" data-action="ask-nutri" data-text="Quantas calorias para reduzir gordura?">${icon('flame')}Calorias para reduzir gordura</button>
          <button class="chip-btn" type="button" data-action="ask-nutri" data-text="Como está meu peso?">${icon('scale')}Evolução do peso</button>
          <button class="chip-btn" type="button" data-action="ask-nutri" data-text="O que falta para calcular meu percentual de gordura?">${icon('info')}O que falta?</button>
        </div>
        <p class="detail-note">A Nutri local usa estas medidas e fórmulas para responder. Para uma leitura visual, anexe uma foto corporal na conversa (botão de câmera) com a IA na nuvem ativada em Ajustes — a imagem só é enviada quando você envia a mensagem.</p>
      </section>`;

    return hero + planCard + photosCard + historyCard + askCard;
  }

  // -------------------------------------------------------------------------
  // Aba: Ajustes
  // -------------------------------------------------------------------------
  function renderSettings() {
    const g = state.goals, ai = state.settings.ai;
    const test = ui.aiTest;
    const goalField = (name, label, val, step = '1', span = '') => `<label class="field ${span}"><span class="field-label">${label}</span><input class="text-input" name="${name}" data-change="goal-live" type="number" inputmode="decimal" min="0" step="${step}" value="${val}"></label>`;
    const aiStatus = test ? `<div class="ai-status-row">${icon(test.ok ? 'check' : 'info')}<span>${esc(test.msg)}</span></div>` : `<div class="ai-status-row">${icon('lock')}<span>Chave e endpoint ficam salvos apenas neste navegador e são enviados só para o endereço que você configurar.</span></div>`;
    return `
      <section class="card settings-card">
        <div class="settings-head">
          <span class="settings-ic">${icon('sliders')}</span>
          <div class="settings-copy"><div class="settings-title">Suas metas diárias</div><div class="settings-desc">Referências usadas nos resumos, na densidade e nas sugestões da Nutri. Ajuste com orientação profissional se precisar.</div></div>
        </div>
        <form class="settings-body" id="goals-form" data-form="goals" autocomplete="off">
          <div class="form-grid">
            ${goalField('kcal', 'Calorias (kcal)', g.kcal)}
            ${goalField('p', 'Proteína (g)', g.p)}
            ${goalField('c', 'Carboidratos (g)', g.c)}
            ${goalField('f', 'Gordura (g)', g.f)}
            ${goalField('fib', 'Fibras (g)', g.fib)}
            <div class="field"><span class="field-label">Referências fixas</span><div class="field-hint" style="padding:8px 0">Micros seguem valores diários aproximados para adultos (2.300 mg de sódio como limite).</div></div>
          </div>
          <button class="primary-btn" type="submit">${icon('check')}Salvar metas</button>
        </form>
      </section>

      <section class="card settings-card">
        <div class="settings-head">
          <span class="settings-ic">${icon('sparkles')}</span>
          <div class="settings-copy"><div class="settings-title">IA na nuvem (opcional)</div><div class="settings-desc">A Nutri funciona localmente para resumos, metas, sugestões, ajustes e simulações. Ative a IA na nuvem para respostas livres em perguntas abertas, usando sua própria chave.</div></div>
        </div>
        <form class="settings-body" id="ai-form" data-form="ai" autocomplete="off">
          <div class="check-row" style="margin-bottom:10px">
            <input type="checkbox" id="ai-enabled" name="enabled" ${ai.enabled ? 'checked' : ''}>
            <label for="ai-enabled" style="flex:1;cursor:pointer">Ativar respostas livres com IA na nuvem<small>Sem chave válida, a Nutri continua respondendo localmente.</small></label>
          </div>
          <div class="form-grid">
            <label class="field span-2"><span class="field-label">Endpoint compatível com OpenAI (chat completions)</span><input class="text-input" name="endpoint" type="url" inputmode="url" placeholder="https://api.openai.com/v1/chat/completions" value="${esc(ai.endpoint)}"></label>
            <label class="field"><span class="field-label">Modelo</span><input class="text-input" name="model" type="text" placeholder="gpt-4o-mini" value="${esc(ai.model)}"></label>
            <label class="field"><span class="field-label">Chave de API</span><input class="text-input" name="apiKey" type="password" placeholder="sk-…" value="${esc(ai.apiKey)}"></label>
          </div>
          <div class="settings-actions">
            <button class="primary-btn small" type="submit" style="flex:1 1 140px;margin-top:0;width:auto">${icon('check')}Salvar IA</button>
            <button class="soft-btn" type="button" data-action="ai-test" ${ui.busy ? 'disabled' : ''}>${icon(ui.busy ? 'clock' : 'bolt')}${ui.busy ? 'Testando…' : 'Testar conexão'}</button>
          </div>
          ${aiStatus}
        </form>
        <p class="fineprint"><strong>Privacidade e limites:</strong> ao ativar, a Nutri envia à IA apenas um resumo compacto (metas, totais e refeições de hoje, resumo da semana e nomes do catálogo) junto com sua pergunta. Nunca enviamos fotos nem sua chave para outro lugar. Provedores precisam liberar CORS para o endereço do app (requisições diretas do navegador). Sem internet ou em caso de erro, ela volta ao modo local.</p>
      </section>

      <section class="card settings-card">
        <div class="settings-head">
          <span class="settings-ic">${icon('share')}</span>
          <div class="settings-copy"><div class="settings-title">Backup e dados</div><div class="settings-desc">Tudo fica no armazenamento local deste navegador: diário, metas, catálogo, conversa e fotos. Faça backup antes de trocar de aparelho ou limpar o navegador.</div></div>
        </div>
        <div class="settings-actions">
          <button class="soft-btn" type="button" data-action="export">${icon('download')}Exportar backup</button>
          <button class="soft-btn" type="button" data-action="import">${icon('upload')}Importar backup</button>
        </div>
        <input type="file" id="import-file" data-change="import-file" accept="application/json,.json" hidden>
        <p class="fineprint">O backup é um arquivo <strong>.json</strong> com fotos incluídas. Guarde em local seguro — ele contém seus registros alimentares.</p>
        <div class="settings-actions">
          <button class="soft-btn danger" type="button" data-action="clear-all">${icon('trash')}Apagar todos os dados</button>
        </div>
      </section>

      <section class="card settings-card">
        <div class="settings-head">
          <span class="settings-ic">${icon('info')}</span>
          <div class="settings-copy"><div class="settings-title">Sobre o Nutre</div><div class="settings-desc">Versão 1.0 · PWA instalável · funciona offline. “Na medida certa!” é um lembrete de quantidade e densidade, não de perfeição.</div></div>
        </div>
        <ul class="steps-list">
          <li><span class="step-n">1</span><span><b>Instalar:</b> no celular, toque em “Adicionar à Tela de Início” (Safari: Compartilhar → Adicionar à Tela de Início; Chrome: menu ⋮ → Instalar app). No computador, use o ícone de instalação na barra de endereço.</span></li>
          <li><span class="step-n">2</span><span><b>Fotos:</b> as imagens são comprimidas (JPEG, até 900 px) e guardadas no IndexedDB do aparelho; não saem dele.</span></li>
          <li><span class="step-n">3</span><span><b>Comandos da Nutri:</b> resumos, metas, sugestões, ajustes de porção, trocas e simulações funcionam sem internet.</span></li>
        </ul>
        <p class="fineprint"><strong>Aviso importante:</strong> os valores nutricionais são aproximados, baseados em tabelas de composição (TACO/IBGE e USDA) e arredondados; marcas, preparo e porções variam. O Nutre tem fins educativos e de autoconhecimento e <strong>não substitui orientação de nutricionista, médico ou outro profissional de saúde</strong>. Em caso de condições de saúde, alergias ou uso de medicamentos, procure orientação individualizada.</p>
        <div class="settings-actions">
          <button class="soft-btn" type="button" data-action="about">${icon('bowl')}Ver cartão do app</button>
        </div>
      </section>`;
  }

  // -------------------------------------------------------------------------
  // Render geral
  // -------------------------------------------------------------------------
  const TABS = [
    { id: 'diary', label: 'Diário', icon: 'bowl' },
    { id: 'summaries', label: 'Resumos', icon: 'chart' },
    { id: 'corpo', label: 'Corpo', icon: 'body' },
    { id: 'catalog', label: 'Catálogo', icon: 'book' },
    { id: 'assistant', label: 'Nutri', icon: 'sparkles' },
    { id: 'settings', label: 'Ajustes', icon: 'sliders' }
  ];

  function renderTabbar() {
    const el = document.getElementById('tabbar');
    if (!el) return;
    el.innerHTML = TABS.map(t => `<button class="tab-btn ${ui.tab === t.id ? 'is-active' : ''}" type="button" role="tab" aria-selected="${ui.tab === t.id}" data-action="tab" data-tab="${t.id}">${icon(t.icon)}<span>${t.label}</span></button>`).join('');
  }

  function tabContent() {
    switch (ui.tab) {
      case 'summaries': return renderSummaries();
      case 'corpo': return renderBody();
      case 'catalog': return renderCatalog();
      case 'assistant': return renderAssistant();
      case 'settings': return renderSettings();
      default: return renderDiary();
    }
  }

  function pageHead() {
    const map = {
      summaries: ['Visão geral', 'Resumos', 'chart', 'Semana e mês com médias, metas e mapa de calor'],
      catalog: ['Favoritos', 'Catálogo', 'book', 'Refeições com foto prontas para repetir'],
      assistant: ['Converse', 'Nutri', 'sparkles', 'Sua assistente de hábitos, no aparelho'],
      settings: ['Preferências', 'Ajustes', 'sliders', 'Metas, IA opcional e seus dados']
    };
    const m = map[ui.tab];
    if (!m) return '';
    return '';
  }

  function render() {
    const app = document.getElementById('app');
    if (!app) return;
    const scrollY = window.scrollY;
    const active = document.activeElement;
    const chatInputFocused = active && active.id === 'chat-input';
    const chatDraft = chatInputFocused ? active.value : null;
    app.innerHTML = renderTopbar() + tabContent();
    renderTabbar();
    hydratePhotos(app);
    // Restaura rolagem (e foco do campo de chat quando aplicável)
    if (ui.tab === 'assistant') {
      scrollChat();
      if (chatDraft != null) {
        const inp = document.getElementById('chat-input');
        if (inp) { inp.focus({ preventScroll: true }); if (!inp.value) inp.value = chatDraft; }
      }
    } else if (ui.sheet == null) {
      window.scrollTo(0, scrollY);
    }
    if (NUTRE.renderSheet) NUTRE.renderSheet();
  }

  // Exporta API para assistant.js / actions.js
  const NUTRE = window.NUTRE = {
    E, state, ui, STORAGE_KEY, AI_DEFAULT, TODAY: todayKey,
    defaultState, normalizeState, loadState, saveState, uid, toast, icon,
    normalizeCustomFood, addCustomFood, removeCustomFood,
    resetState(next) {
      const fresh = normalizeState(next);
      if (window.NUTRE_DB && window.NUTRE_DB.setCustomFoods) window.NUTRE_DB.setCustomFoods(fresh.customFoods);
      Object.keys(state).forEach(k => { delete state[k]; });
      Object.assign(state, fresh);
    },
    render, renderTabbar, renderTopbar, renderChatBody, scrollChat, hydratePhotos,
    photoHtml, photoCache, Photos, compressImage,
    goalPct, barWidth, densityTagHtml, microLabel, periodSummary, catalogUses,
    renderSheet: null, openSheet: null, closeSheet: null, ask: null,
    get photoCount() { return photoCache.size; }
  };
})();

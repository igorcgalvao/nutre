/* ==========================================================================
   Nutre. Na medida certa! — busca online de alimentos
   Consulta Open Food Facts e USDA FoodData Central (APIs públicas, direto do
   navegador), valida os valores por 100 g e salva o alimento escolhido em
   "Meus alimentos" (estado local, disponível para o parser e para o diário).
   ========================================================================== */
(() => {
  'use strict';
  const N = window.NUTRE;
  if (!N) return;
  const E = N.E, S = N.state;
  const { esc, norm, fmtNum, fmtKcal, fmt1, fmtQty, round } = E;

  const OFF_URL = 'https://search.openfoodfacts.org/search';
  const USDA_URL = 'https://api.nal.usda.gov/fdc/v1/foods/search';
  const CUSTOM_PER = ['kcal', 'p', 'c', 'f', 'fib', 'ca', 'fe', 'mg', 'k', 'na', 'zn', 'vc', 'va'];
  const CUSTOM_LIMITS = { kcal: 900, p: 100, c: 100, f: 100, fib: 100, ca: 10000, fe: 1000, mg: 10000, k: 100000, na: 100000, zn: 1000, vc: 5000, va: 100000 };
  const STOP = new Set(['de', 'da', 'do', 'em', 'com', 'e', 'a', 'o', 'para', 'por', 'sem', 'ou', 'ao', 'na', 'no', 'dos', 'das', 'um', 'uma']);
  const EN_HINTS = [
    [/\bproteina isolada de soja\b|\bproteina de soja isolada\b/i, 'soy protein isolate'],
    [/\bchocolate em po\b/i, 'chocolate powder'],
    [/\bwhey protein\b|\bwhey\b/i, 'whey protein powder'],
    [/\bleite em po\b/i, 'milk powder'],
    [/\bpasta de amendoim\b/i, 'peanut butter'],
    [/\bbatata doce\b/i, 'sweet potato'],
    [/\bovo(s)? cozido(s)?\b|\bovo(s)?\b/i, 'egg'],
    [/\bfrango\b/i, 'chicken breast'],
    [/\barroz\b/i, 'rice'],
    [/\bfeijao\b/i, 'beans'],
    [/\baveia\b/i, 'oats'],
    [/\bbanana\b/i, 'banana'],
    [/\bmaca\b/i, 'apple'],
    [/\bbatata\b/i, 'potato'],
    [/\bpao\b/i, 'bread'],
    [/\bqueijo\b/i, 'cheese'],
    [/\biogurte\b/i, 'yogurt'],
    [/\bamendoim\b/i, 'peanut'],
    [/\bazeite\b/i, 'olive oil'],
    [/\bsalmao\b/i, 'salmon'],
    [/\batum\b/i, 'tuna'],
    [/\bmanteiga\b/i, 'butter'],
    [/\bmel\b/i, 'honey'],
    [/\bacucar\b/i, 'sugar'],
    [/\bfarinha de trigo\b/i, 'wheat flour']
  ];

  let searchSeq = 0;

  function num(v) {
    if (v == null || v === '') return null;
    const n = Number(String(v).replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }

  function cleanText(v, max = 120) {
    return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);
  }

  function parseServingG(v) {
    const t = String(v || '').toLowerCase().replace(',', '.');
    const m = t.match(/(\d+(?:\.\d+)?)\s*(kg|g|gramas?|ml|mililitros?)\b/);
    if (!m) return 0;
    let g = Number(m[1]);
    if (/^kg$/.test(m[2])) g *= 1000;
    return Number.isFinite(g) && g > 0 && g <= 5000 ? Math.round(g * 10) / 10 : 0;
  }

  function buildCandidate(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const name = cleanText(raw.name, 100);
    if (name.length < 2) return null;
    const source = raw.source && typeof raw.source === 'object' ? raw.source : {};
    const per = {};
    const p = num(raw.per && raw.per.p) || 0;
    const c = num(raw.per && raw.per.c) || 0;
    const f = num(raw.per && raw.per.f) || 0;
    let kcal = num(raw.per && raw.per.kcal);
    if (!(kcal > 0)) kcal = 4 * p + 4 * c + 9 * f;
    const fib = Math.max(0, num(raw.per && raw.per.fib) || 0);
    const na = Math.max(0, num(raw.per && raw.per.na) || 0);
    per.kcal = kcal; per.p = p; per.c = c; per.f = f; per.fib = fib; per.na = na;
    ['ca', 'fe', 'mg', 'k', 'zn', 'vc', 'va'].forEach(key => { per[key] = Math.max(0, num(raw.per && raw.per[key]) || 0); });
    if (!Number.isFinite(kcal) || kcal < 5 || kcal > CUSTOM_LIMITS.kcal) return null;
    if ([p, c, f].some(v => !Number.isFinite(v) || v < 0 || v > 100)) return null;
    if (p + c + f > 110) return null;
    if (!Number.isFinite(fib) || fib > 100 || na > CUSTOM_LIMITS.na) return null;
    if (!Number.isFinite(na) || na < 0) return null;
    const servingG = Number(raw.servingG) > 0 && Number(raw.servingG) <= 5000 ? Math.round(Number(raw.servingG)) : 0;
    return {
      name,
      per: {
        kcal: Math.round(kcal * 10) / 10,
        p: Math.round(p * 100) / 100,
        c: Math.round(c * 100) / 100,
        f: Math.round(f * 100) / 100,
        fib: Math.round(fib * 100) / 100,
        na: Math.round(na),
        ca: 0, fe: 0, mg: 0, k: 0, zn: 0, vc: 0, va: 0
      },
      servingG,
      source: {
        provider: cleanText(source.provider || 'Busca online', 40),
        brand: cleanText(source.brand || '', 70),
        label: cleanText(source.label || '', 90),
        code: cleanText(source.code || '', 60),
        url: /^https?:\/\//i.test(String(source.url || '')) ? String(source.url).slice(0, 400) : ''
      }
    };
  }

  function fromOpenFoodFacts(hit) {
    if (!hit || typeof hit !== 'object') return null;
    const n = hit.nutriments || {};
    const p = num(n.proteins_100g), c = num(n.carbohydrates_100g), f = num(n.fat_100g);
    if (p == null && c == null && f == null) return null;
    let kcal = num(n['energy-kcal_100g']);
    if (!(kcal > 0)) {
      const kj = num(n['energy-kj_100g']);
      if (kj > 0) kcal = kj / 4.184;
    }
    let na = num(n.sodium_100g);
    if (na == null) {
      const salt = num(n.salt_100g);
      if (salt != null) na = salt * 0.4;
    }
    const name = cleanText(hit.product_name || hit.product_name_pt || hit.generic_name, 100)
      || [cleanText(hit.brands, 50), cleanText(hit.generic_name, 50)].filter(Boolean).join(' ');
    const brands = Array.isArray(hit.brands)
      ? hit.brands.map(b => String(b || '').replace(/^[a-z]{2}:/i, '').trim()).filter(Boolean).slice(0, 3).join(', ')
      : cleanText(hit.brands, 70);
    const code = cleanText(hit.code, 40);
    return buildCandidate({
      name: name || brands,
      per: {
        kcal,
        p: Math.max(0, p || 0),
        c: Math.max(0, c || 0),
        f: Math.max(0, f || 0),
        fib: Math.max(0, num(n.fiber_100g) || 0),
        na: Math.max(0, na || 0) * 1000
      },
      servingG: parseServingG(hit.serving_size) || parseServingG(hit.quantity),
      source: {
        provider: 'Open Food Facts',
        brand: brands,
        label: cleanText(hit.quantity, 40),
        code,
        url: code ? `https://world.openfoodfacts.org/product/${encodeURIComponent(code)}` : 'https://world.openfoodfacts.org'
      }
    });
  }

  function usdaValue(nutrients, ids) {
    const list = Array.isArray(nutrients) ? nutrients : [];
    for (const id of ids) {
      const item = list.find(x => x && (Number(x.nutrientId) === id || Number(x.nutrientNumber) === id));
      if (item) {
        const v = num(item.value);
        if (v != null) return v;
      }
    }
    return null;
  }

  function fromUsda(food) {
    if (!food || typeof food !== 'object') return null;
    const list = food.foodNutrients || [];
    const p = usdaValue(list, [1003]);
    const c = usdaValue(list, [1005]);
    const f = usdaValue(list, [1004]);
    if (p == null && c == null && f == null) return null;
    let kcal = usdaValue(list, [1008, 2047, 2048]);
    if (!(kcal > 0)) kcal = 4 * (p || 0) + 4 * (c || 0) + 9 * (f || 0);
    const name = cleanText(food.description || food.lowercaseDescription || '', 100);
    const brand = cleanText(food.brandOwner || food.brandName || '', 70);
    const servingG = food.servingSize && /g/i.test(String(food.servingSizeUnit || '')) ? Number(food.servingSize) : 0;
    const fdcId = cleanText(food.fdcId, 30);
    return buildCandidate({
      name,
      per: {
        kcal,
        p: Math.max(0, p || 0),
        c: Math.max(0, c || 0),
        f: Math.max(0, f || 0),
        fib: Math.max(0, usdaValue(list, [1079]) || 0),
        na: Math.max(0, usdaValue(list, [1093]) || 0)
      },
      servingG,
      source: {
        provider: 'USDA',
        brand,
        label: cleanText(food.dataType, 40),
        code: fdcId,
        url: fdcId ? `https://fdc.nal.usda.gov/food-details/${encodeURIComponent(fdcId)}/nutrients` : 'https://fdc.nal.usda.gov'
      }
    });
  }

  async function fetchJson(url, ms = 11000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    try {
      const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  function englishQuery(q) {
    let out = q;
    let matched = false;
    EN_HINTS.forEach(([re, en]) => {
      if (re.test(out)) { out = out.replace(re, en); matched = true; }
    });
    return matched ? out : q;
  }

  async function fetchOff(q) {
    const params = new URLSearchParams({
      q, page_size: '10', langs: 'pt',
      fields: 'code,product_name,product_name_pt,generic_name,brands,quantity,serving_size,nutriments'
    });
    const data = await fetchJson(`${OFF_URL}?${params.toString()}`);
    const hits = Array.isArray(data && data.hits) ? data.hits : [];
    return hits.map(fromOpenFoodFacts).filter(Boolean);
  }

  async function fetchUsda(q) {
    const params = new URLSearchParams({
      api_key: 'DEMO_KEY', query: englishQuery(q), pageSize: '6',
      dataType: 'Foundation,SR Legacy,Branded'
    });
    const data = await fetchJson(`${USDA_URL}?${params.toString()}`);
    const foods = Array.isArray(data && data.foods) ? data.foods : [];
    return foods.map(fromUsda).filter(Boolean);
  }

  function relevance(candidate, q) {
    const tokens = norm(q).split(' ').filter(t => t.length > 2 && !STOP.has(t));
    if (!tokens.length) return 0;
    const hay = norm(candidate.name + ' ' + (candidate.source.brand || ''));
    return tokens.reduce((sum, t) => sum + (hay.includes(t) ? 1 : 0), 0);
  }

  async function search(q) {
    const query = cleanText(q, 80);
    if (!query) return { results: [], errors: [] };
    const [off, usda] = await Promise.allSettled([fetchOff(query), fetchUsda(query)]);
    const errors = [];
    const merged = [];
    if (off.status === 'fulfilled') merged.push(...off.value);
    else errors.push(`Open Food Facts: ${off.reason && off.reason.message ? off.reason.message : 'falhou'}`);
    if (usda.status === 'fulfilled') merged.push(...usda.value);
    else errors.push(`USDA: ${usda.reason && usda.reason.message ? usda.reason.message : 'falhou'}`);
    const seen = new Set();
    const unique = merged.filter(c => {
      const key = norm(c.name);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    unique.forEach((c, i) => { c._i = i; c._score = relevance(c, query); });
    unique.sort((a, b) => b._score - a._score || a._i - b._i);
    return { results: unique.slice(0, 12), errors };
  }

  // -------------------------------------------------------------------------
  // Interface
  // -------------------------------------------------------------------------
  function open(query, opts = {}) {
    const q = cleanText(query, 80);
    const current = N.ui.sheet;
    const fromMeal = !!(N.ui.draft && current && current.kind === 'meal');
    const mode = opts.mode || (fromMeal ? 'draft' : 'catalog');
    const sheet = {
      kind: 'online', query: q, results: [], loading: false, error: '', searched: false,
      mode, date: opts.date || N.TODAY(), returnTo: fromMeal ? 'meal' : null, seq: ++searchSeq
    };
    if (!N.openSheet) return;
    N.openSheet(sheet);
    if (q) runSearch(q);
  }

  function submit(query) {
    const sheet = N.ui.sheet;
    if (!sheet || sheet.kind !== 'online') return;
    const q = cleanText(query, 80);
    if (!q) { sheet.error = 'Digite o nome do alimento para buscar.'; sheet.results = []; sheet.searched = false; N.renderSheet(); return; }
    sheet.query = q;
    runSearch(q);
  }

  async function runSearch(q) {
    const sheet = N.ui.sheet;
    if (!sheet || sheet.kind !== 'online') return;
    const seq = ++searchSeq;
    sheet.query = q;
    sheet.loading = true;
    sheet.error = '';
    sheet.searched = true;
    sheet.results = [];
    sheet.seq = seq;
    N.renderSheet();
    let out;
    try {
      if (!navigator.onLine) throw new Error('sem internet');
      out = await search(q);
    } catch (err) {
      out = { results: [], errors: [err && err.message === 'sem internet' ? 'Sem internet agora.' : 'Não foi possível conectar aos serviços de busca.'] };
    }
    if (N.ui.sheet !== sheet || sheet.seq !== seq) return;
    sheet.loading = false;
    sheet.results = out.results || [];
    if (!sheet.results.length) {
      const detail = out.errors && out.errors.length ? ` (${out.errors.slice(0, 2).join(' · ')})` : '';
      sheet.error = `Nenhum alimento encontrado para “${q}”. Tente um nome mais simples, em português ou inglês.${detail}`;
    } else {
      sheet.error = '';
    }
    N.renderSheet();
  }

  function saveResult(candidate) {
    if (!candidate) return null;
    const units = { porcao: candidate.servingG > 0 ? candidate.servingG : 100 };
    const aliases = [candidate.name];
    if (candidate.source.brand) aliases.push(`${candidate.source.brand} ${candidate.name}`);
    const per = { ca: 0, fe: 0, mg: 0, k: 0, zn: 0, vc: 0, va: 0 };
    CUSTOM_PER.forEach(key => { per[key] = candidate.per[key] || 0; });
    return N.addCustomFood({
      name: candidate.name,
      aliases,
      per,
      units,
      opts: { du: 'porcao' },
      source: candidate.source
    });
  }

  function pick(index) {
    const sheet = N.ui.sheet;
    if (!sheet || sheet.kind !== 'online') return;
    const c = sheet.results[Number(index)];
    if (!c) return;
    const food = saveResult(c);
    if (!food) { N.toast('Não consegui salvar: os valores nutricionais desse resultado parecem inválidos.', 'info'); return; }
    const unit = 'porcao';
    const qty = 1;

    if (sheet.mode === 'draft' && N.ui.draft) {
      N.ui.draft.rows.push({ foodId: food.id, qty, unit });
      N.ui.draft.rowsEdited = true;
      if (N.openSheet) N.openSheet({ kind: 'meal' });
      N.toast(`${food.name} salvo em “Meus alimentos” e adicionado à refeição.`, 'plus');
      return;
    }

    if (sheet.mode === 'chat') {
      const date = sheet.date || N.TODAY();
      const item = { foodId: food.id, qty, unit };
      const meal = N.ops && N.ops.addItems ? N.ops.addItems(date, [item], { mergeSlot: true, undoLabel: 'Adicionar alimento da busca' }) : null;
      if (meal) {
        if (N.assistant && N.assistant.pushUser) N.assistant.pushUser(`Adicionar ${food.name}`);
        if (N.assistant && N.assistant.pushBot) {
          const html = `<strong>Salvo e anotado!</strong> ${esc(fmtQty(qty))} ${esc(E.unitLabel(unit, qty))} de <strong>${esc(food.name)}</strong> entrou em <em>${esc(meal.name)}</em>.<p style="margin-top:5px;font-size:11px;color:var(--muted)">${fmtKcal(E.gramsForItem(item) / 100 * food.per.kcal)} kcal · P ${fmt1(E.gramsForItem(item) / 100 * food.per.p)} g · C ${fmt1(E.gramsForItem(item) / 100 * food.per.c)} g · G ${fmt1(E.gramsForItem(item) / 100 * food.per.f)} g. O alimento ficou salvo em “Meus alimentos”.</p>${N.assistant.dayLine ? N.assistant.dayLine(date) : ''}`;
          N.assistant.pushBot(html, [{ label: 'Desfazer', cmd: 'undo', tone: 'undo', icon: 'undo' }], 'local');
        }
        N.closeSheet();
        N.ui.tab = 'assistant';
        N.saveState();
        N.render();
        N.toast(`${food.name} salvo e adicionado ao diário.`, 'check');
        return;
      }
    }

    N.closeSheet();
    if (N.ui.tab === 'catalog') N.render();
    N.toast(`${food.name} salvo em “Meus alimentos”.`, 'check');
  }

  function sheetHtml(sheet) {
    const q = esc(sheet.query || '');
    let body = '';
    if (sheet.loading) {
      body = `<div class="online-empty"><span class="typing"><i></i><i></i><i></i></span><p>Buscando em Open Food Facts e USDA…</p></div>`;
    } else if (sheet.error) {
      body = `<div class="note-warn online-warn">${N.icon('info')}<span>${esc(sheet.error)}</span></div>`;
    } else if (sheet.results && sheet.results.length) {
      body = `<div class="online-results">${sheet.results.map((c, i) => {
        const p = c.per, src = c.source || {};
        return `<div class="online-result">
          <div class="online-result-head"><strong>${esc(c.name)}</strong><span class="online-badge">${esc(src.provider || 'online')}</span></div>
          ${(src.brand || src.label) ? `<div class="online-result-sub">${esc([src.brand, src.label].filter(Boolean).join(' · '))}</div>` : ''}
          <div class="online-macros">
            <span><b>${fmtKcal(p.kcal)}</b> kcal</span>
            <span>P ${fmt1(p.p)} g</span><span>C ${fmt1(p.c)} g</span><span>G ${fmt1(p.f)} g</span><span>Fib ${fmt1(p.fib)} g</span><span>Na ${fmtNum(Math.round(p.na))} mg</span>
          </div>
          <div class="online-result-foot">
            <small>por 100 g${c.servingG ? ` · porção de ${fmtNum(c.servingG)} g` : ''}</small>
            <button class="primary-btn small" type="button" data-action="online-pick" data-index="${i}">${N.icon('plus')}Salvar e usar</button>
          </div>
        </div>`;
      }).join('')}</div>`;
    } else {
      body = `<div class="online-empty">
        <span class="empty-ic">${N.icon('search')}</span>
        <p>Digite o nome de um alimento ou produto para buscar valores nutricionais por 100 g. Ex.: <b>chocolate em pó 33%</b>, <b>proteína isolada de soja</b>, <b>iogurte grego</b>.</p>
      </div>`;
    }
    return `<div class="sheet-grab" aria-hidden="true"></div>
      <div class="sheet-head">
        <div>
          <div class="kicker">Busca online</div>
          <h2 class="sheet-title">Buscar alimento na <em>internet</em></h2>
          <p class="sheet-sub">Consulta aberta em Open Food Facts e USDA. Escolha um resultado para salvar em “Meus alimentos” e usar no diário.</p>
        </div>
        <button class="sheet-close" type="button" data-action="sheet-close" aria-label="Fechar">${N.icon('xmark')}</button>
      </div>
      <form class="online-form" data-form="online" autocomplete="off">
        <input class="text-input" id="online-query" name="q" type="search" value="${q}" placeholder="Ex.: chocolate em pó 33%, proteína isolada de soja…" maxlength="80" aria-label="Nome do alimento para buscar">
        <button class="primary-btn" type="submit" ${sheet.loading ? 'disabled' : ''}>${N.icon(sheet.loading ? 'clock' : 'search')}${sheet.loading ? 'Buscando…' : 'Buscar'}</button>
      </form>
      <div class="online-note">${N.icon('info')}<span>Valores aproximados por 100 g enviados por rótulos/consumidores ou bases públicas. Confira no rótulo e ajuste a quantidade e a unidade na refeição.</span></div>
      <div id="online-results">${body}</div>
      <p class="sheet-footnote">Internet necessária para buscar. O alimento escolhido fica salvo só neste aparelho e passa a funcionar offline.</p>`;
  }

  N.online = { open, submit, pick, search, sheetHtml, saveResult };
})();

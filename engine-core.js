/* ==========================================================================
   Nutre. Na medida certa! — motor nutricional (parte 1: dados e cálculos)
   Parser de refeições em texto livre, medidas caseiras, macros/micros,
   densidade, resumos e insights. Sem dependências.
   ========================================================================== */
(() => {
  'use strict';

  const DB = window.NUTRE_DB;
  if (!DB) return;
  const { FOODS, FOOD_MAP, ALIASES, norm: dbNorm } = DB;

  // -------------------------------------------------------------------------
  // Unidades caseiras — gramas aproximadas por unidade (podem ser
  // sobrescritas por alimento em foods.js)
  // -------------------------------------------------------------------------
  const UNITS = {
    g: { label: 'g', grams: 1 },
    kg: { label: 'kg', grams: 1000 },
    ml: { label: 'ml', grams: 1 },
    l: { label: 'L', grams: 1000 },
    unidade: { label: 'unidade', plural: 'unidades', grams: 50 },
    porcao: { label: 'porção', plural: 'porções', grams: 100 },
    colher_sopa: { label: 'colher de sopa', plural: 'colheres de sopa', grams: 15 },
    colher_cha: { label: 'colher de chá', plural: 'colheres de chá', grams: 5 },
    colher_servir: { label: 'colher de servir', plural: 'colheres de servir', grams: 25 },
    xicara: { label: 'xícara', plural: 'xícaras', grams: 160 },
    copo: { label: 'copo', plural: 'copos', grams: 250 },
    fatia: { label: 'fatia', plural: 'fatias', grams: 25 },
    dente: { label: 'dente', plural: 'dentes', grams: 5 },
    punhado: { label: 'punhado', plural: 'punhados', grams: 30 },
    pitada: { label: 'pitada', plural: 'pitadas', grams: 0.5 },
    lata: { label: 'lata', plural: 'latas', grams: 120 },
    bife: { label: 'bife', plural: 'bifes', grams: 100 },
    file: { label: 'filé', plural: 'filés', grams: 100 },
    posta: { label: 'posta', plural: 'postas', grams: 100 },
    pacote: { label: 'pacote', plural: 'pacotes', grams: 80 },
    pote: { label: 'pote', plural: 'potes', grams: 170 },
    sache: { label: 'sachê', plural: 'sachês', grams: 15 },
    barra: { label: 'barra', plural: 'barras', grams: 30 },
    tablete: { label: 'tablete', plural: 'tabletes', grams: 25 },
    quadrado: { label: 'quadrado', plural: 'quadradinhos', grams: 10 },
    espiga: { label: 'espiga', plural: 'espigas', grams: 120 },
    folha: { label: 'folha', plural: 'folhas', grams: 15 },
    ramo: { label: 'ramo', plural: 'ramos', grams: 10 },
    rodela: { label: 'rodela', plural: 'rodelas', grams: 15 },
    cubo: { label: 'cubo', plural: 'cubos', grams: 3 },
    concha: { label: 'concha', plural: 'conchas', grams: 100 },
    garfada: { label: 'garfada', plural: 'garfadas', grams: 40 },
    scoop: { label: 'scoop', plural: 'scoops', grams: 30 },
    caixa: { label: 'caixa', plural: 'caixas', grams: 200 },
    garrafa: { label: 'garrafa', plural: 'garrafas', grams: 500 },
    cacho: { label: 'cacho', plural: 'cachos', grams: 150 },
    gomo: { label: 'gomo', plural: 'gomos', grams: 12 },
    pedaco: { label: 'pedaço', plural: 'pedaços', grams: 60 },
    prato: { label: 'prato', plural: 'pratos', grams: 60 }
  };

  const UNIT_ALIASES = [
    ['colheres de sopa', 'colher_sopa'], ['colher de sopa', 'colher_sopa'], ['colheres sopa', 'colher_sopa'], ['colher sopa', 'colher_sopa'],
    ['colheres', 'colher_sopa'], ['colher', 'colher_sopa'], ['colherzona', 'colher_servir'],
    ['colheres de cha', 'colher_cha'], ['colher de cha', 'colher_cha'], ['colher cha', 'colher_cha'], ['colheres de cha', 'colher_cha'], ['colherzinha', 'colher_cha'],
    ['colheres de servir', 'colher_servir'], ['colher de servir', 'colher_servir'], ['colher servir', 'colher_servir'],
    ['xicaras de cha', 'xicara'], ['xicara de cha', 'xicara'], ['xicaras', 'xicara'], ['xicara', 'xicara'],
    ['copo americano', 'copo'], ['copos', 'copo'], ['copo', 'copo'],
    ['garrafas', 'garrafa'], ['garrafinha', 'garrafa'], ['garrafa', 'garrafa'],
    ['latas', 'lata'], ['lata', 'lata'],
    ['fatias', 'fatia'], ['fatia', 'fatia'],
    ['unidades', 'unidade'], ['unidade', 'unidade'], ['unid', 'unidade'],
    ['porcoes', 'porcao'], ['porcao', 'porcao'],
    ['scoops', 'scoop'], ['scoop', 'scoop'], ['dosador', 'scoop'],
    ['pacotes', 'pacote'], ['pacotinho', 'pacote'], ['pacote', 'pacote'],
    ['caixinhas', 'caixa'], ['caixinha', 'caixa'], ['caixas', 'caixa'], ['caixa', 'caixa'],
    ['potes', 'pote'], ['pote', 'pote'],
    ['saches', 'sache'], ['sache', 'sache'],
    ['barrinhas', 'barra'], ['barrinha', 'barra'], ['barras', 'barra'], ['barra', 'barra'],
    ['tabletes', 'tablete'], ['tablete', 'tablete'],
    ['quadradinhos', 'quadrado'], ['quadradinho', 'quadrado'], ['quadrados', 'quadrado'], ['quadrado', 'quadrado'],
    ['espigas', 'espiga'], ['espiga', 'espiga'],
    ['folhas', 'folha'], ['folha', 'folha'],
    ['ramos', 'ramo'], ['ramo', 'ramo'],
    ['rodelas', 'rodela'], ['rodela', 'rodela'],
    ['cubos', 'cubo'], ['cubo', 'cubo'],
    ['dentes', 'dente'], ['dente', 'dente'],
    ['punhados', 'punhado'], ['punhado', 'punhado'],
    ['pitadas', 'pitada'], ['pitada', 'pitada'],
    ['filezinhos', 'file'], ['filezinho', 'file'], ['files', 'file'], ['file', 'file'],
    ['bifes', 'bife'], ['bife', 'bife'],
    ['postas', 'posta'], ['posta', 'posta'],
    ['conchas', 'concha'], ['concha', 'concha'],
    ['garfadas', 'garfada'], ['garfada', 'garfada'],
    ['cachos', 'cacho'], ['cacho', 'cacho'],
    ['gomos', 'gomo'], ['gomo', 'gomo'],
    ['pedacos', 'pedaco'], ['pedaco', 'pedaco'],
    ['pratos', 'prato'], ['prato', 'prato'],
    ['quilogramas', 'kg'], ['quilograma', 'kg'], ['quilos', 'kg'], ['quilo', 'kg'], ['kg', 'kg'],
    ['gramas', 'g'], ['grama', 'g'], ['gr', 'g'], ['g', 'g'],
    ['mililitros', 'ml'], ['mililitro', 'ml'], ['ml', 'ml'],
    ['litros', 'l'], ['litro', 'l'], ['l', 'l']
  ].sort((a, b) => b[0].length - a[0].length).map(([alias, unit]) => ({
    alias, unit, re: new RegExp('(^|[^a-z])' + alias.replace(/ /g, '\\s+') + '(?=$|[^a-z])')
  }));

  const NUM_WORDS = {
    um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5,
    seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, meia: 0.5, meio: 0.5
  };

  // -------------------------------------------------------------------------
  // Metas de micronutrientes (referências diárias aproximadas para adultos)
  // -------------------------------------------------------------------------
  const MICROS = [
    { key: 'fib', label: 'Fibras', unit: 'g', goal: 30, tip: 'frutas, feijão, aveia e chia' },
    { key: 'ca', label: 'Cálcio', unit: 'mg', goal: 1000, tip: 'iogurte, queijo, leite e tofu' },
    { key: 'fe', label: 'Ferro', unit: 'mg', goal: 14, tip: 'feijão, lentilha, carnes e aveia' },
    { key: 'mg', label: 'Magnésio', unit: 'mg', goal: 420, tip: 'castanhas, aveia e cacau 70%' },
    { key: 'k', label: 'Potássio', unit: 'mg', goal: 3500, tip: 'banana, feijão, batata e abacate' },
    { key: 'zn', label: 'Zinco', unit: 'mg', goal: 11, tip: 'ovos, carnes, grão-de-bico e castanhas' },
    { key: 'vc', label: 'Vitamina C', unit: 'mg', goal: 90, tip: 'laranja, morango, pimentão e brócolis' },
    { key: 'va', label: 'Vitamina A', unit: 'mcg', goal: 900, tip: 'cenoura, batata-doce, espinafre e couve' },
    { key: 'na', label: 'Sódio', unit: 'mg', goal: 2300, limit: true, tip: 'evite embutidos, molhos prontos e excesso de sal' }
  ];
  const MICRO_MAP = Object.fromEntries(MICROS.map(m => [m.key, m]));
  const NUTRIENT_LABELS = {
    kcal: 'Calorias', p: 'Proteína', c: 'Carboidratos', f: 'Gordura', fib: 'Fibras',
    ca: 'Cálcio', fe: 'Ferro', mg: 'Magnésio', k: 'Potássio', na: 'Sódio', zn: 'Zinco', vc: 'Vitamina C', va: 'Vitamina A'
  };
  const MACRO_KEYS = ['kcal', 'p', 'c', 'f', 'fib', 'ca', 'fe', 'mg', 'k', 'na', 'zn', 'vc', 'va'];

  const SLOT_NAMES = { cafe: 'Café da manhã', almoco: 'Almoço', lanche: 'Lanche da tarde', jantar: 'Jantar' };
  const SLOT_HINTS = { cafe: ['cafe', 'manha'], almoco: ['almoco'], lanche: ['lanche'], jantar: ['jantar', 'janta'] };

  // -------------------------------------------------------------------------
  // Utilidades gerais
  // -------------------------------------------------------------------------
  const norm = s => String(s == null ? '' : s).toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s.,/]/g, ' ')
    .replace(/\s+/g, ' ').trim();
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad2 = n => String(n).padStart(2, '0');
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const round = (n, d = 1) => { const p = Math.pow(10, d); return Math.round((Number(n) + Number.EPSILON) * p) / p; };
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;

  function fmtNum(n, d = 0) {
    const v = Number(n);
    if (!Number.isFinite(v)) return '0';
    return v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  const fmtKcal = n => fmtNum(Math.round(Number(n) || 0), 0);
  const fmt1 = n => fmtNum(Number(n) || 0, 1);
  const fmtQty = n => {
    const v = round(Number(n) || 0, 2);
    return Number.isInteger(v) ? String(v) : String(v).replace('.', ',');
  };
  const fmtGrams = g => {
    const v = Number(g) || 0;
    if (v >= 100) return fmtNum(Math.round(v), 0);
    if (v >= 10) return fmtNum(round(v, 0), 0);
    return fmtNum(round(v, 1), 1);
  };
  const fmtMg = (v, unit) => {
    if (unit === 'g') return fmt1(v) + ' g';
    if (unit === 'mcg') return fmtNum(Math.round(v), 0) + ' mcg';
    return fmtNum(v >= 100 ? Math.round(v) : round(v, 1), v >= 100 ? 0 : 1) + ' mg';
  };

  // Datas (sempre ao meio-dia local para evitar saltos de fuso)
  function dateKey(d = new Date()) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }
  function parseDateKey(key) {
    const [y, m, d] = String(key).split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
  }
  function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); x.setHours(12, 0, 0, 0); return x; }
  function startOfWeek(d) { const x = new Date(d); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - x.getDay()); return x; }
  function weekDates(offset = 0) {
    const start = addDays(startOfWeek(new Date()), offset * 7);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }
  function weekDatesOf(dateKeyStr) { return weekDates(weekOffsetOf(parseDateKey(dateKeyStr))); }
  function weekOffsetOf(d) { return Math.round((startOfWeek(d).getTime() - startOfWeek(new Date()).getTime()) / (7 * 86400000)); }
  function monthDates(year, month) {
    const days = new Date(year, month + 1, 0).getDate();
    return Array.from({ length: days }, (_, i) => new Date(year, month, i + 1, 12, 0, 0, 0));
  }
  function shiftMonth(offset) { const n = new Date(); return new Date(n.getFullYear(), n.getMonth() + offset, 1, 12, 0, 0, 0); }
  const WEEKDAYS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  const WEEKDAYS_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const longDate = d => `${WEEKDAYS[d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()]}`;
  const shortDate = d => `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
  const monthYear = d => `${cap(MONTHS[d.getMonth()])} ${d.getFullYear()}`;
  const weekRangeLabel = dates => {
    const a = dates[0], b = dates[6];
    if (a.getMonth() === b.getMonth()) return `${a.getDate()}–${b.getDate()} de ${MONTHS[a.getMonth()]}`;
    return `${shortDate(a)} – ${shortDate(b)}`;
  };
  const timeOfDay = ms => { const d = new Date(ms); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };

  function defaultSlotKey(hour = new Date().getHours()) {
    if (hour < 11) return 'cafe';
    if (hour < 15) return 'almoco';
    if (hour < 18) return 'lanche';
    return 'jantar';
  }
  function slotKeyFromName(name) {
    const n = norm(name);
    for (const k of Object.keys(SLOT_HINTS)) if (SLOT_HINTS[k].some(h => n.includes(h))) return k;
    return null;
  }

  // -------------------------------------------------------------------------
  // Parser de texto livre: "2 ovos, 1 colher de leite em pó, 100 g de aveia"
  // -------------------------------------------------------------------------
  function parseNumToken(tok) {
    const t = String(tok).trim();
    if (t.includes('/')) { const [a, b] = t.split('/').map(x => Number(String(x).replace(',', '.'))); return b ? a / b : NaN; }
    return Number(t.replace(',', '.'));
  }

  function findUnit(n) {
    for (const u of UNIT_ALIASES) {
      const m = u.re.exec(n);
      if (m) {
        const start = m.index + m[1].length;
        return { unit: u.unit, alias: u.alias, start, end: start + m[0].length - m[1].length };
      }
    }
    return null;
  }

  function findFood(n) {
    if (!n) return null;
    for (const item of ALIASES) {
      const alias = item.alias;
      let from = 0, idx;
      while ((idx = n.indexOf(alias, from)) !== -1) {
        const before = idx > 0 ? n[idx - 1] : ' ';
        const after = n[idx + alias.length] || ' ';
        if (!/[a-z0-9]/.test(before) && !/[a-z0-9]/.test(after)) return FOOD_MAP[item.foodId];
        from = idx + 1;
      }
    }
    return null;
  }

  function parseQtyFromText(s) {
    const str = String(s || '').trim();
    const startNum = str.match(/^(\d+\s*\/\s*\d+|\d+(?:[.,]\d+)?)/);
    if (startNum) return { qty: parseNumToken(startNum[1].replace(/\s+/g, '')), rest: str.slice(startNum[0].length).trim() };
    const startWord = str.match(/^(meia|meio|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)(?=\s|$)/);
    if (startWord) return { qty: NUM_WORDS[startWord[1]], rest: str.slice(startWord[0].length).trim() };
    const any = str.match(/(?:^|\s)(\d+\s*\/\s*\d+|\d+(?:[.,]\d+)?)(?=\s|$)/);
    if (any) {
      const rest = (str.slice(0, any.index) + ' ' + str.slice(any.index + any[0].length)).replace(/\s+/g, ' ').trim();
      return { qty: parseNumToken(any[1].replace(/\s+/g, '')), rest };
    }
    return { qty: null, rest: str };
  }

  function removeSpan(str, start, len) {
    return (str.slice(0, start) + ' ' + str.slice(start + len)).replace(/\s+/g, ' ').trim();
  }

  function parseSegment(seg) {
    let n = norm(seg).replace(/^[.,;:!?\s-]+|[.,;:!?\s-]+$/g, '');
    if (!n) return null;
    const food = findFood(n);
    if (!food) return { unknown: true, raw: String(seg).trim() };
    const uInfo = findUnit(n);
    let unit = uInfo ? uInfo.unit : null;
    const work = uInfo ? removeSpan(n, uInfo.start, uInfo.end - uInfo.start) : n;
    const pq = parseQtyFromText(work);
    let qty = pq.qty;
    if (qty == null || !Number.isFinite(qty) || qty <= 0) qty = 1;
    qty = round(clamp(qty, 0.01, 100000), 3);
    if (!unit) {
      if (food.units && food.units.unidade != null) unit = 'unidade';
      else if (food.opts && food.opts.du) unit = food.opts.du;
      else if (food.units && food.units.porcao != null) unit = 'porcao';
      else if (food.opts && food.opts.liq) unit = 'ml';
      else unit = 'g';
    }
    return { foodId: food.id, qty, unit };
  }

  function splitSegments(text) {
    return String(text || '')
      .split(/[\n;]+|,(?!\d)/)
      .flatMap(part => part.split(/\s+(?:e|com|\+|mais)\s+(?!leite\b|\d+\s*%)/i))
      .map(s => s.replace(/^[\s\-•*]+|[\s.]+$/g, '').trim())
      .filter(Boolean);
  }

  function parseMealText(text) {
    const items = [], unknown = [];
    splitSegments(text).forEach(seg => {
      const p = parseSegment(seg);
      if (!p) return;
      if (p.unknown) { if (!unknown.includes(p.raw)) unknown.push(p.raw); }
      else items.push(p);
    });
    return { items, unknown };
  }

  // -------------------------------------------------------------------------
  // Conversão de medidas e cálculo nutricional
  // -------------------------------------------------------------------------
  function gramsPerUnit(food, unit) {
    if (!food) return 1;
    const density = (food.opts && food.opts.d) || 1;
    if (unit === 'g') return 1;
    if (unit === 'kg') return 1000;
    if (unit === 'ml') return density;
    if (unit === 'l') return 1000 * density;
    if (food.units && food.units[unit] != null) return food.units[unit];
    if (UNITS[unit] && UNITS[unit].grams != null) return UNITS[unit].grams;
    return 100;
  }

  function gramsForItem(item) {
    const food = FOOD_MAP[item.foodId];
    if (!food) return 0;
    return Math.max(0, (Number(item.qty) || 0) * gramsPerUnit(food, item.unit));
  }

  function unitLabel(unit, qty = 1) {
    const u = UNITS[unit];
    if (!u) return unit || 'g';
    return qty > 1 && u.plural ? u.plural : u.label;
  }

  function emptyTotals() {
    const t = { grams: 0, items: 0, meals: 0 };
    MACRO_KEYS.forEach(k => { t[k] = 0; });
    return t;
  }

  function nutrientsForItems(items) {
    const t = emptyTotals();
    (items || []).forEach(it => {
      const food = FOOD_MAP[it.foodId];
      if (!food) return;
      const g = gramsForItem(it);
      if (!(g > 0)) return;
      const k = g / 100;
      t.grams += g;
      t.items += 1;
      MACRO_KEYS.forEach(key => { t[key] += (food.per[key] || 0) * k; });
    });
    return t;
  }

  function addTotals(a, b) {
    const t = emptyTotals();
    t.grams = (a.grams || 0) + (b.grams || 0);
    t.items = (a.items || 0) + (b.items || 0);
    t.meals = (a.meals || 0) + (b.meals || 0);
    MACRO_KEYS.forEach(k => { t[k] = (a[k] || 0) + (b[k] || 0); });
    return t;
  }

  function scaleTotals(t, factor) {
    const out = { ...t };
    ['grams', ...MACRO_KEYS].forEach(k => { out[k] = (t[k] || 0) * factor; });
    return out;
  }

  function mealTotals(meal) {
    const t = nutrientsForItems(meal && meal.items);
    t.meals = meal ? 1 : 0;
    t.grams = t.grams || 0;
    t.density = t.grams > 0 ? (t.kcal / t.grams) * 100 : 0;
    return t;
  }

  function dayMeals(state, date) {
    return (state && state.meals && Array.isArray(state.meals[date])) ? state.meals[date] : [];
  }

  function dayTotals(state, date) {
    const t = emptyTotals();
    const meals = dayMeals(state, date);
    meals.forEach(meal => {
      const mt = mealTotals(meal);
      t.grams += mt.grams; t.items += mt.items; t.meals += 1;
      MACRO_KEYS.forEach(k => { t[k] += mt[k]; });
    });
    t.density = t.grams > 0 ? (t.kcal / t.grams) * 100 : 0;
    return t;
  }

  function densityInfo(kcalPer100) {
    if (!(kcalPer100 > 0)) return { cls: 'mid', label: 'Sem dados', note: 'Registre refeições para ver a densidade calórica média.' };
    if (kcalPer100 < 100) return { cls: 'low', label: 'Leve', note: 'Comida com pouca caloria por 100 g: bom volume no prato e mais saciedade por caloria.' };
    if (kcalPer100 <= 250) return { cls: 'mid', label: 'Moderada', note: 'Densidade intermediária: equilibre com vegetais, frutas e uma fonte de proteína.' };
    return { cls: 'high', label: 'Densa', note: 'Muitas calorias por 100 g: vale dosar porções e priorizar alimentos que dão volume (vegetais, frutas, feijão).' };
  }

  function goalFor(key, goals) {
    if (key === 'kcal') return goals.kcal;
    if (['p', 'c', 'f', 'fib'].includes(key)) return goals[key] != null ? goals[key] : (key === 'fib' ? 30 : 0);
    if (MICRO_MAP[key]) return MICRO_MAP[key].goal;
    return 100;
  }
  const pctOfGoal = (value, key, goals) => {
    const g = goalFor(key, goals);
    return g > 0 ? (value / g) * 100 : 0;
  };

  function roundPortion(qty, unit, min = 0) {
    const q = Math.max(min, Number(qty) || 0);
    if (unit === 'g' || unit === 'ml') return Math.max(5, Math.round(q / 5) * 5);
    if (unit === 'unidade') return Math.max(0.5, Math.round(q * 2) / 2);
    if (['colher_sopa', 'colher_cha', 'colher_servir', 'xicara', 'copo', 'porcao', 'fatia', 'scoop'].includes(unit)) return Math.max(0.25, Math.round(q * 4) / 4);
    return Math.max(0.5, Math.round(q * 2) / 2);
  }

  function itemsToText(items) {
    return (items || []).map(it => {
      const food = FOOD_MAP[it.foodId];
      if (!food) return '';
      return `${fmtQty(it.qty)} ${unitLabel(it.unit, it.qty)} de ${food.name}`;
    }).filter(Boolean).join('\n');
  }

  function unitOptionsFor(food, current) {
    const opts = ['g'];
    if (food.opts && food.opts.liq) opts.push('ml');
    Object.keys(food.units || {}).forEach(u => { if (!opts.includes(u)) opts.push(u); });
    if (!opts.includes(current)) opts.push(current);
    if (!opts.includes('porcao')) opts.push('porcao');
    return opts;
  }

  function searchFoods(query, limit = 12) {
    const q = norm(query);
    if (!q) return [];
    return FOODS.filter(f => {
      if (norm(f.name).includes(q)) return true;
      return f.aliases.some(a => a.includes(q));
    }).slice(0, limit);
  }

  // -------------------------------------------------------------------------
  // Períodos e resumos (semana/mês)
  // -------------------------------------------------------------------------
  function weekDatesForSummary(offset = 0) { return weekDates(offset).map(dateKey); }
  function monthDatesForSummary(offset = 0) {
    const m = shiftMonth(offset);
    return monthDates(m.getFullYear(), m.getMonth()).map(dateKey);
  }
  function previousDatesForMode(mode, offset = 0) {
    return mode === 'week' ? weekDatesForSummary(offset - 1) : monthDatesForSummary(offset - 1);
  }

  function summarize(state, dates, goals) {
    const logged = [];
    const top = {};
    dates.forEach(date => {
      const meals = dayMeals(state, date);
      if (!meals.length) return;
      const t = dayTotals(state, date);
      logged.push({ date, totals: t });
      meals.forEach(meal => (meal.items || []).forEach(it => {
        const food = FOOD_MAP[it.foodId];
        if (!food) return;
        const g = gramsForItem(it);
        if (!(g > 0)) return;
        const k = g / 100;
        const rec = top[it.foodId] || (top[it.foodId] = { foodId: it.foodId, name: food.name, grams: 0, kcal: 0, count: 0 });
        rec.grams += g; rec.kcal += food.per.kcal * k; rec.count += 1;
      }));
    });
    const n = logged.length;
    const sum = emptyTotals();
    let kcalInGoal = 0;
    logged.forEach(entry => {
      const t = entry.totals;
      sum.grams += t.grams; sum.meals += t.meals; sum.items += t.items;
      MACRO_KEYS.forEach(k => { sum[k] += t[k]; });
      const kp = goals.kcal > 0 ? t.kcal / goals.kcal : 0;
      if (kp >= 0.9 && kp <= 1.1) kcalInGoal += 1;
    });
    const avg = n ? scaleAvg(sum, n) : emptyTotals();
    avg.meals = n ? sum.meals / n : 0;
    avg.items = n ? sum.items / n : 0;
    const totalGrams = logged.reduce((s, e) => s + e.totals.grams, 0);
    const totalKcal = logged.reduce((s, e) => s + e.totals.kcal, 0);
    avg.density = totalGrams > 0 ? (totalKcal / totalGrams) * 100 : 0;
    const topFoods = Object.values(top).sort((a, b) => b.kcal - a.kcal).slice(0, 6);
    return {
      dates, loggedDays: n, totalDays: dates.length,
      logged, sum, avg, kcalInGoal, density: avg.density,
      pctKcal: goals.kcal > 0 ? (avg.kcal / goals.kcal) * 100 : 0,
      mealsTotal: sum.meals, topFoods
    };
  }

  function scaleAvg(sum, n) {
    const t = emptyTotals();
    t.grams = sum.grams / n; t.items = sum.items / n; t.meals = sum.meals / n;
    MACRO_KEYS.forEach(k => { t[k] = sum[k] / n; });
    return t;
  }

  function trendBetween(cur, prev) {
    if (!cur || !prev || !cur.loggedDays || !prev.loggedDays) return null;
    const change = (a, b) => b > 0 ? ((a - b) / b) * 100 : null;
    return {
      kcal: change(cur.avg.kcal, prev.avg.kcal),
      p: change(cur.avg.p, prev.avg.p),
      fib: change(cur.avg.fib, prev.avg.fib),
      density: change(cur.avg.density, prev.avg.density)
    };
  }

  function buildInsights(summary, mode, goals, prev) {
    const out = [];
    if (!summary.loggedDays) {
      out.push({ tone: 'info', html: 'Ainda não há refeições registradas neste período. Registre uma refeição para começar o acompanhamento.' });
      return out;
    }
    const a = summary.avg;
    const periodWord = mode === 'week' ? 'semana' : 'mês';
    const minDays = mode === 'week' ? 4 : 12;
    if (summary.loggedDays < minDays) {
      out.push({ tone: 'info', html: `<strong>${summary.loggedDays} ${summary.loggedDays === 1 ? 'dia registrado' : 'dias registrados'}</strong> na ${periodWord} — quanto mais dias preenchidos, mais fiel fica a média.` });
    }
    // Calorias
    const kp = summary.pctKcal;
    if (kp > 110) out.push({ tone: 'warn', html: `Média de <strong>${fmtKcal(a.kcal)} kcal/dia</strong>, ${fmtNum(kp - 100)}% acima da meta de ${fmtKcal(goals.kcal)} kcal.` });
    else if (kp > 0 && kp < 85) out.push({ tone: 'warn', html: `Média de <strong>${fmtKcal(a.kcal)} kcal/dia</strong>, ${fmtNum(100 - kp)}% abaixo da meta de ${fmtKcal(goals.kcal)} kcal.` });
    else out.push({ tone: 'good', html: `Calorias dentro da meta: média de <strong>${fmtKcal(a.kcal)} kcal/dia</strong> (${fmtNum(kp)}% de ${fmtKcal(goals.kcal)}).` });
    // Proteína
    const pp = goals.p > 0 ? (a.p / goals.p) * 100 : 0;
    if (goals.p > 0 && pp < 75) out.push({ tone: 'warn', html: `Proteína em <strong>${fmt1(a.p)} g/dia</strong> (${fmtNum(pp)}% da meta). Ovos, iogurte grego, frango ou feijão ajudam a fechar a conta.` });
    else if (goals.p > 0) out.push({ tone: 'good', html: `Proteína bem encaminhada: <strong>${fmt1(a.p)} g/dia</strong> (${fmtNum(pp)}% da meta).` });
    // Fibras
    const fp = (a.fib / 30) * 100;
    if (fp < 70) out.push({ tone: 'warn', html: `Fibras em <strong>${fmt1(a.fib)} g/dia</strong> (${fmtNum(fp)}% de 30 g). Frutas com casca, feijão e aveia são atalhos práticos.` });
    else out.push({ tone: 'good', html: `Boa quantidade de fibras: <strong>${fmt1(a.fib)} g/dia</strong> (${fmtNum(fp)}% de 30 g).` });
    // Densidade
    if (summary.density > 250) out.push({ tone: 'warn', html: `Densidade calórica média <strong>alta (${fmtKcal(summary.density)} kcal/100 g)</strong>. Mais vegetais e frutas aumentam o volume sem pesar nas calorias.` });
    else if (summary.density > 0 && summary.density < 110) out.push({ tone: 'good', html: `Densidade calórica média <strong>baixa (${fmtKcal(summary.density)} kcal/100 g)</strong>: bom volume de comida por caloria.` });
    // Sódio
    if (a.na > 2300) out.push({ tone: 'warn', html: `Sódio médio de <strong>${fmtNum(a.na)} mg/dia</strong>, acima da referência de 2.300 mg. Olho em embutidos, molhos e temperos prontos.` });
    // Microzinho mais atrasado
    const lagging = MICROS.filter(m => !m.limit && m.key !== 'fib')
      .map(m => ({ m, pct: (a[m.key] / m.goal) * 100 }))
      .sort((x, y) => x.pct - y.pct)[0];
    if (lagging && lagging.pct < 65) {
      out.push({ tone: 'warn', html: `${lagging.m.label} em <strong>${fmtNum(lagging.pct)}% da referência</strong> (${fmtMg(a[lagging.m.key], lagging.m.unit)} de ${fmtMg(lagging.m.goal, lagging.m.unit)}). Boas fontes: ${lagging.m.tip}.` });
    }
    // Tendência
    if (prev && prev.loggedDays) {
      const tr = trendBetween(summary, prev);
      if (tr && tr.kcal != null && Math.abs(tr.kcal) >= 8) {
        const dir = tr.kcal > 0 ? 'subiu' : 'desceu';
        out.push({ tone: 'info', html: `A média de calorias ${dir} <strong>${fmtNum(Math.abs(tr.kcal))}%</strong> em relação ao período anterior.` });
      }
    }
    return out.slice(0, 5);
  }

  function summaryPlainText(state, mode, offset = 0) {
    const dates = mode === 'week' ? weekDatesForSummary(offset) : monthDatesForSummary(offset);
    const goals = state.goals;
    const s = summarize(state, dates, goals);
    const prev = summarize(state, previousDatesForMode(mode, offset), goals);
    const title = mode === 'week' ? `Resumo da semana (${weekRangeLabel(dates.map(parseDateKey))})` : `Resumo de ${monthYear(shiftMonth(offset))}`;
    const lines = [title];
    if (!s.loggedDays) { lines.push('Nenhuma refeição registrada no período.'); return lines.join('\n'); }
    lines.push(`Dias registrados: ${s.loggedDays} de ${s.totalDays}`);
    lines.push(`Média de calorias: ${fmtKcal(s.avg.kcal)} kcal/dia (meta ${fmtKcal(goals.kcal)})`);
    lines.push(`Proteína: ${fmt1(s.avg.p)} g | Carboidratos: ${fmt1(s.avg.c)} g | Gordura: ${fmt1(s.avg.f)} g | Fibras: ${fmt1(s.avg.fib)} g`);
    lines.push(`Densidade média: ${fmtKcal(s.density)} kcal/100 g`);
    lines.push(`Dias dentro da meta de calorias (±10%): ${s.kcalInGoal}`);
    const ins = buildInsights(s, mode, goals, prev);
    if (ins.length) {
      lines.push('Destaques:');
      ins.forEach(i => lines.push('- ' + i.html.replace(/<[^>]+>/g, '')));
    }
    lines.push('— Nutre. Na medida certa!');
    return lines.join('\n');
  }

  window.NUTRE_ENGINE = {
    FOODS, FOOD_MAP, ALIASES, UNITS, MICROS, MICRO_MAP, NUTRIENT_LABELS, MACRO_KEYS,
    SLOT_NAMES, SLOT_HINTS, WEEKDAYS, WEEKDAYS_SHORT, MONTHS,
    norm, esc, pad2, clamp, round, cap, fmtNum, fmtKcal, fmt1, fmtQty, fmtGrams, fmtMg,
    dateKey, parseDateKey, addDays, startOfWeek, weekDates, weekDatesOf, weekOffsetOf,
    monthDates, shiftMonth, longDate, shortDate, monthYear, weekRangeLabel, timeOfDay,
    defaultSlotKey, slotKeyFromName,
    parseMealText, parseSegment, splitSegments, findFood, findUnit, parseQtyFromText, removeSpan,
    gramsPerUnit, gramsForItem, unitLabel, emptyTotals, nutrientsForItems, addTotals,
    scaleTotals, mealTotals, dayMeals, dayTotals, densityInfo, goalFor, pctOfGoal,
    roundPortion, itemsToText, unitOptionsFor, searchFoods,
    weekDatesForSummary, monthDatesForSummary, previousDatesForMode,
    summarize, trendBetween, buildInsights, summaryPlainText
  };
})();

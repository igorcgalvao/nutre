/* ==========================================================================
   Nutre. Na medida certa! — interações: formulário de refeição, sheets,
   ajustes, backup, navegação e inicialização.
   ========================================================================== */
(() => {
  'use strict';
  const N = window.NUTRE;
  if (!N) return;
  const E = N.E, S = N.state, OPS = N.ops, ui = N.ui, SH = N.sheets, B = window.NUTRE_BODY;
  const { FOOD_MAP, esc, fmtKcal, fmtNum, fmtQty, round } = E;
  const sheetRoot = document.getElementById('sheet-root');
  let parseTimer = null;

  // -------------------------------------------------------------------------
  // Sheets
  // -------------------------------------------------------------------------
  function renderSheet() {
    const s = ui.sheet;
    if (!s) { sheetRoot.innerHTML = ''; document.body.classList.remove('sheet-open'); return; }
    sheetRoot.innerHTML = `<div class="sheet-backdrop" data-action="sheet-close" aria-hidden="true"></div><section class="sheet" role="dialog" aria-modal="true" aria-label="Painel" tabindex="-1">${SH.render(s)}</section>`;
    N.hydratePhotos(sheetRoot);
  }
  function openSheet(sheet) {
    ui.sheet = sheet;
    document.body.classList.add('sheet-open');
    renderSheet();
    const sc = sheetRoot.querySelector('.sheet');
    if (sc) sc.scrollTop = 0;
  }
  function closeSheet() {
    clearTimeout(parseTimer);
    ui.sheet = null; ui.draft = null;
    document.body.classList.remove('sheet-open');
    sheetRoot.innerHTML = '';
  }
  N.openSheet = openSheet; N.closeSheet = closeSheet; N.renderSheet = renderSheet;
  // Volta para o formulário de refeição se a busca online foi aberta de dentro dele.
  function dismissSheet() {
    const s = ui.sheet;
    if (s && s.kind === 'online' && s.returnTo === 'meal' && ui.draft) { openSheet({ kind: 'meal' }); return; }
    closeSheet();
  }
  N.dismissSheet = dismissSheet;

  // -------------------------------------------------------------------------
  // Formulário de refeição
  // -------------------------------------------------------------------------
  function openMealForm(date, opts = {}) {
    const editing = !!opts.editMeal;
    const now = new Date();
    ui.draft = {
      date,
      mealId: editing ? opts.editMeal.id : null,
      name: editing ? opts.editMeal.name : (E.SLOT_NAMES[E.defaultSlotKey(now.getHours())] || 'Refeição'),
      time: editing ? opts.editMeal.time : N.ops.nowTime(now),
      text: editing ? E.itemsToText(opts.editMeal.items) : '',
      rows: editing ? opts.editMeal.items.map(it => ({ foodId: it.foodId, qty: it.qty, unit: it.unit })) : [],
      rowsEdited: editing,
      unknown: [],
      photoId: editing ? (opts.editMeal.photoId || null) : null,
      photoData: null,
      photoMode: editing && opts.editMeal.photoId ? 'keep' : 'none',
      saveCatalog: !!opts.saveCatalog,
      addFoodId: '',
      addQty: '1'
    };
    openSheet({ kind: 'meal' });
  }
  N.openMealForm = openMealForm;
  N.openBodyProfile = openBodyProfile;
  N.openBodyCheckin = openBodyCheckin;

  function refreshDraftParts() {
    const d = ui.draft;
    if (!d) return;
    const t = E.nutrientsForItems(d.rows);
    const region = document.getElementById('draft-items-region');
    if (region) region.innerHTML = SH.draftItemsHtml(d);
    const totals = document.getElementById('draft-totals');
    if (totals) totals.innerHTML = SH.draftTotalsHtml(t);
    const line = document.getElementById('draft-total-line');
    if (line) line.innerHTML = SH.draftTotalLine(t, d.rows.length);
    const save = document.getElementById('save-meal-btn');
    if (save) save.disabled = d.rows.length === 0;
    const hint = document.getElementById('add-unit-hint');
    if (hint) hint.textContent = SH.addUnitHint(d);
  }

  function reparseDraft() {
    const d = ui.draft;
    if (!d) return;
    const parsed = E.parseMealText(d.text || '');
    d.rows = parsed.items;
    d.unknown = parsed.unknown;
    d.rowsEdited = false;
    refreshDraftParts();
  }

  function deletePhotoIfUnused(id) {
    if (!id) return;
    const used = Object.values(S.meals).some(list => list.some(m => m.photoId === id))
      || S.catalog.some(c => c.photoId === id)
      || ((S.body && S.body.entries) || []).some(e => (e.photos || []).some(ph => ph.photoId === id))
      || (S.chat || []).some(m => m.attachment && m.attachment.photoId === id);
    if (!used) N.Photos.del(id);
  }

  async function saveMeal() {
    const d = ui.draft;
    if (!d) return;
    if (!d.rows.length) { N.toast('Adicione pelo menos um alimento.', 'info'); return; }
    const btn = document.getElementById('save-meal-btn');
    if (btn) { btn.disabled = true; }
    const oldPhoto = d.photoId || null;
    let photoId = d.photoMode === 'none' ? null : d.photoId;
    if (d.photoMode === 'new' && d.photoData) {
      const newId = N.uid('p');
      const ok = await N.Photos.put(newId, d.photoData);
      if (!ok) {
        N.toast('Não foi possível guardar a foto (armazenamento cheio?). Tente salvar sem foto.', 'image');
        if (btn) btn.disabled = false;
        return;
      }
      photoId = newId;
    }
    const items = d.rows.filter(r => FOOD_MAP[r.foodId] && r.qty > 0).map(r => ({ foodId: r.foodId, qty: round(r.qty, 3), unit: r.unit }));
    if (!items.length) { N.toast('Adicione pelo menos um alimento.', 'info'); if (btn) btn.disabled = false; return; }
    const name = (d.name || '').trim().slice(0, 90) || E.SLOT_NAMES[E.slotKeyFromName(d.name)] || 'Refeição';
    const time = /^\d{2}:\d{2}$/.test(d.time || '') ? d.time : N.ops.nowTime();
    const date = d.date;
    if (d.mealId) {
      OPS.replaceMeal(date, d.mealId, { name, time, items, photoId });
      N.toast('Refeição atualizada.', 'check');
    } else {
      const meal = OPS.addItems(date, items, { name, time, mergeSlot: false, undoLabel: 'Registrar refeição' });
      if (meal) {
        meal.photoId = photoId;
        if (d.saveCatalog) {
          S.catalog.push({ id: N.uid('c'), name, photoId, items: items.map(it => ({ ...it })), createdAt: Date.now(), uses: 0 });
        }
        N.saveState();
      }
      N.toast(d.saveCatalog ? 'Refeição salva no diário e no catálogo.' : 'Refeição registrada.', 'check');
    }
    if (oldPhoto && oldPhoto !== photoId) deletePhotoIfUnused(oldPhoto);
    ui.draft = null;
    closeSheet();
    ui.tab = 'diary'; ui.selectedDate = date;
    ui.weekOffset = E.weekOffsetOf(E.parseDateKey(date));
    N.render();
  }

  async function onPhotoFile(input) {
    const d = ui.draft;
    const file = input.files && input.files[0];
    if (!d || !file) return;
    try {
      const dataUrl = await N.compressImage(file);
      if (!ui.draft) return;
      ui.draft.photoData = dataUrl;
      ui.draft.photoMode = 'new';
      renderSheet();
      N.toast('Foto adicionada.', 'camera');
    } catch (err) {
      N.toast((err && err.message) || 'Não foi possível usar essa imagem.', 'image');
    } finally {
      try { input.value = ''; } catch (err) { /* ignora */ }
    }
  }

  function addRowFromPicker() {
    const d = ui.draft;
    if (!d) return;
    const sel = document.getElementById('add-food');
    const food = sel && FOOD_MAP[sel.value];
    if (!food) { N.toast('Escolha um alimento no seletor.', 'info'); return; }
    const qtyEl = document.getElementById('add-qty');
    const qty = Number(String(qtyEl ? qtyEl.value : d.addQty).replace(',', '.'));
    if (!(qty > 0)) { N.toast('Informe uma quantidade maior que zero.', 'info'); return; }
    d.rows.push({ foodId: food.id, qty: round(Math.min(100000, qty), 3), unit: SH.defaultUnitFor(food) });
    d.rowsEdited = true;
    d.addFoodId = '';
    d.addQty = '1';
    refreshDraftParts();
    const qi = document.getElementById('add-qty');
    if (qi) { qi.value = '1'; qi.focus(); }
    N.toast(`${food.name} adicionado.`, 'plus');
  }

  // -------------------------------------------------------------------------
  // Corpo: perfil, check-ins, fotos e metas sugeridas
  // -------------------------------------------------------------------------
  function openBodyProfile() {
    ui.bodyDraft = { profile: { ...(S.body.profile || {}) } };
    openSheet({ kind: 'body-profile' });
  }

  function openBodyCheckin(entry) {
    const e = entry || null;
    const photos = {};
    (e && e.photos || []).forEach(ph => { if (ph && ph.photoId) photos[ph.view] = ph.photoId; });
    ui.bodyDraft = {
      id: e ? e.id : null,
      date: e ? e.date : N.TODAY(),
      weight: e ? e.weight : 0,
      waist: e ? e.waist : 0,
      hip: e ? e.hip : 0,
      neck: e ? e.neck : 0,
      chest: e ? e.chest : 0,
      arm: e ? e.arm : 0,
      thigh: e ? e.thigh : 0,
      calf: e ? e.calf : 0,
      note: e ? (e.note || '') : '',
      photos,
      newPhotos: {}
    };
    openSheet({ kind: 'body-checkin' });
  }

  async function onBodyPhoto(input) {
    const d = ui.bodyDraft;
    const view = input.dataset.view;
    const file = input.files && input.files[0];
    if (!d || !view || !file) return;
    try {
      const dataUrl = await N.compressImage(file);
      if (!ui.bodyDraft) return;
      ui.bodyDraft.newPhotos = ui.bodyDraft.newPhotos || {};
      ui.bodyDraft.newPhotos[view] = dataUrl;
      renderSheet();
      N.toast('Foto adicionada ao check-in.', 'camera');
    } catch (err) {
      N.toast((err && err.message) || 'Não foi possível usar essa imagem.', 'image');
    } finally {
      try { input.value = ''; } catch (err) { /* ignora */ }
    }
  }

  function bodyNumber(fd, key, min, max) {
    const raw = String(fd.get(key) == null ? '' : fd.get(key)).trim().replace(',', '.');
    if (!raw) return { value: 0, ok: true };
    const n = Number(raw);
    if (!Number.isFinite(n) || n < min || n > max) return { value: 0, ok: false };
    return { value: n, ok: true };
  }

  function saveBodyProfile(form) {
    const fd = new FormData(form);
    const nums = {};
    const limits = { age: [10, 110], height: [80, 260], goalBf: [3, 70] };
    for (const [key, range] of Object.entries(limits)) {
      const r = bodyNumber(fd, key, range[0], range[1]);
      if (!r.ok) { N.toast(`Confira ${key === 'goalBf' ? 'a meta de % de gordura' : key === 'height' ? 'a altura' : 'a idade'}: valor fora da faixa.`, 'info'); return; }
      nums[key] = r.value;
    }
    const sex = fd.get('sex') === 'm' || fd.get('sex') === 'f' ? fd.get('sex') : '';
    const activity = B.ACTIVITY.some(a => a.id === fd.get('activity')) ? fd.get('activity') : 'leve';
    const goal = B.GOALS.some(g => g.id === fd.get('goal')) ? fd.get('goal') : 'cut';
    const rate = B.RATES.some(r => r.v === Number(fd.get('rate'))) ? Number(fd.get('rate')) : 0.5;
    S.body.profile = {
      sex,
      age: Math.round(nums.age),
      height: nums.height,
      goalBf: Math.round(nums.goalBf),
      activity,
      goal,
      rate
    };
    N.saveState();
    closeSheet();
    ui.tab = 'corpo';
    N.render();
    window.scrollTo(0, 0);
    N.toast('Perfil corporal salvo.', 'check');
    if (!nums.height || !sex) N.toast('Dica: informe altura e sexo para a estimativa por medidas ficar mais completa.', 'info');
  }

  async function saveBodyCheckin(form) {
    const d = ui.bodyDraft;
    if (!d) return;
    const fd = new FormData(form);
    const date = String(fd.get('date') || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > N.TODAY()) { N.toast('Escolha uma data válida (até hoje).', 'calendar'); return; }
    const keys = [['weight', 20, 400], ['waist', 30, 250], ['hip', 40, 250], ['neck', 15, 100], ['chest', 40, 200], ['arm', 10, 100], ['thigh', 15, 150], ['calf', 15, 100]];
    const values = {};
    for (const [key, min, max] of keys) {
      const r = bodyNumber(fd, key, min, max);
      if (!r.ok) { N.toast(`Confira ${key}: valor fora da faixa.`, 'info'); return; }
      values[key] = r.value;
    }
    const photos = [];
    const newPhotos = d.newPhotos || {};
    for (const [view] of B.VIEWS) {
      if (newPhotos[view]) {
        const photoId = N.uid('b');
        const ok = await N.Photos.put(photoId, newPhotos[view]);
        if (!ok) { N.toast('Não foi possível guardar uma das fotos (armazenamento cheio?).', 'image'); return; }
        photos.push({ view, photoId });
      } else if (d.photos && d.photos[view]) {
        photos.push({ view, photoId: d.photos[view] });
      }
    }
    const hasData = Object.values(values).some(v => v > 0) || photos.length > 0;
    if (!hasData) { N.toast('Preencha pelo menos uma medida, o peso ou uma foto.', 'info'); return; }
    const entry = {
      id: d.id || N.uid('be'),
      date,
      createdAt: d.id ? (S.body.entries.find(e => e.id === d.id) || {}).createdAt || Date.now() : Date.now(),
      weight: values.weight,
      waist: values.waist,
      hip: values.hip,
      neck: values.neck,
      chest: values.chest,
      arm: values.arm,
      thigh: values.thigh,
      calf: values.calf,
      note: String(fd.get('note') || '').trim().slice(0, 300),
      photos
    };
    if (d.id) {
      const i = S.body.entries.findIndex(e => e.id === d.id);
      if (i !== -1) S.body.entries[i] = entry; else S.body.entries.push(entry);
    } else S.body.entries.push(entry);
    S.body.entries.sort((a, b) => String(a.date).localeCompare(String(b.date)) || (a.createdAt || 0) - (b.createdAt || 0));
    N.saveState();
    ui.bodyDraft = null;
    closeSheet();
    ui.tab = 'corpo';
    N.render();
    window.scrollTo(0, 0);
    await N.Photos.prune();
    renderSheet();
    N.toast('Check-in salvo.', 'check');
  }

  function applyBodyGoal() {
    const a = B.analyze(S.body);
    const p = a.plan;
    if (!p) { N.toast('Ainda faltam dados para calcular a meta.', 'info'); return; }
    openSheet({
      kind: 'confirm', icon: 'check', title: 'Aplicar <em>meta sugerida</em>?',
      msg: `Sua meta diária passará a ser <strong>${fmtKcal(p.kcal)} kcal</strong> com <strong>${fmtNum(p.protein)} g</strong> de proteína, <strong>${fmtNum(p.carbs)} g</strong> de carboidratos, <strong>${fmtNum(p.fat)} g</strong> de gordura e <strong>${fmtNum(p.fiber)} g</strong> de fibras. Você pode ajustar depois em Ajustes.`,
      confirmLabel: 'Aplicar meta',
      onConfirm: () => {
        S.goals = { kcal: p.kcal, p: p.protein, c: p.carbs, f: p.fat, fib: p.fiber };
        N.saveState();
        ui.tab = 'corpo';
        N.render();
        N.toast('Meta diária atualizada com a sugestão.', 'check');
      }
    });
  }

  async function onChatPhoto(input) {
    const file = input.files && input.files[0];
    if (!file) return;
    try {
      const dataUrl = await N.compressImage(file);
      const photoId = N.uid('a');
      const ok = await N.Photos.put(photoId, dataUrl);
      if (!ok) { N.toast('Não foi possível preparar a foto (armazenamento cheio?).', 'image'); return; }
      ui.chatAttachment = { photoId, label: 'Foto anexada' };
      N.render();
      N.toast('Foto anexada à próxima mensagem.', 'camera');
    } catch (err) {
      N.toast((err && err.message) || 'Não foi possível usar essa imagem.', 'image');
    } finally {
      try { input.value = ''; } catch (err) { /* ignora */ }
    }
  }

  function askNutri(text) {
    const q = String(text || '').trim();
    if (!q) return;
    if (ui.sheet) closeSheet();
    ui.tab = 'assistant';
    N.render();
    window.scrollTo(0, 0);
    N.ask(q);
  }

  function openPhoto(sheet) {
    if (!sheet.photoId) return;
    openSheet({ kind: 'photo', photoId: sheet.photoId, label: sheet.label || 'Foto' });
  }

  // -------------------------------------------------------------------------
  // Ajustes: metas, IA, backup
  // -------------------------------------------------------------------------
  function saveGoals(form) {
    const fd = new FormData(form);
    const num = k => Number(String(fd.get(k) == null ? '' : fd.get(k)).replace(',', '.'));
    const g = { kcal: num('kcal'), p: num('p'), c: num('c'), f: num('f'), fib: num('fib') };
    if (![g.kcal, g.p, g.c, g.f, g.fib].every(v => Number.isFinite(v) && v >= 0) || g.kcal < 500) {
      N.toast('Confira as metas: use números positivos e pelo menos 500 kcal.', 'info');
      return;
    }
    S.goals = { kcal: Math.min(20000, g.kcal), p: Math.min(1000, g.p), c: Math.min(2000, g.c), f: Math.min(1000, g.f), fib: Math.min(300, g.fib) };
    N.saveState();
    N.render();
    N.toast('Metas atualizadas.', 'check');
  }

  function readAIForm(form) {
    const fd = new FormData(form);
    return {
      enabled: fd.get('enabled') === 'on',
      endpoint: String(fd.get('endpoint') || '').trim() || N.AI_DEFAULT.endpoint,
      model: String(fd.get('model') || '').trim() || N.AI_DEFAULT.model,
      apiKey: String(fd.get('apiKey') || '').trim()
    };
  }

  function saveAI(form) {
    const cfg = readAIForm(form);
    if (!/^https?:\/\//i.test(cfg.endpoint)) { N.toast('Endpoint inválido: use um endereço http(s) completo.', 'info'); return; }
    S.settings.ai = cfg;
    ui.aiTest = null;
    N.saveState();
    N.render();
    if (cfg.enabled && !cfg.apiKey) N.toast('IA ativada, mas falta a chave de API — sigo no modo local.', 'key');
    else if (cfg.enabled) N.toast('IA na nuvem ativada.', 'sparkles');
    else N.toast('Ajustes de IA salvos.', 'check');
  }

  async function testAI(btn) {
    const form = document.getElementById('ai-form');
    if (!form) return;
    const cfg = readAIForm(form);
    const row = form.querySelector('.ai-status-row');
    if (!cfg.apiKey) { if (row) row.innerHTML = `${N.icon('info')}<span>Informe a chave de API para testar.</span>`; return; }
    if (!/^https?:\/\//i.test(cfg.endpoint)) { if (row) row.innerHTML = `${N.icon('info')}<span>Endpoint inválido: use um endereço http(s) completo.</span>`; return; }
    const oldHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `${N.icon('clock')}Testando…`;
    if (row) row.innerHTML = `${N.icon('clock')}<span>Fazendo uma chamada de teste ao endpoint…</span>`;
    const res = await N.assistant.testCloud(cfg);
    btn.disabled = false;
    btn.innerHTML = oldHtml;
    if (row) row.innerHTML = `${N.icon(res.ok ? 'check' : 'info')}<span>${esc(res.msg)}</span>`;
  }

  async function exportBackup() {
    try {
      const photos = await N.Photos.all();
      const payload = { app: 'nutre', version: 1, exportedAt: new Date().toISOString(), state: JSON.parse(JSON.stringify(N.state)), photos };
      const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `nutre-backup-${N.TODAY()}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      N.toast('Backup exportado.', 'download');
    } catch (err) {
      console.warn('Exportação falhou:', err);
      N.toast('Não foi possível exportar o backup.', 'info');
    }
  }

  async function importBackup(file) {
    if (!file) return;
    try {
      if (file.size > 80 * 1024 * 1024) throw new Error('Arquivo muito grande');
      const text = await file.text();
      const data = JSON.parse(text);
      const rawState = data && data.state ? data.state : data;
      if (!rawState || typeof rawState !== 'object' || (!rawState.meals && !rawState.goals && !rawState.catalog)) throw new Error('Formato não reconhecido');
      const next = N.normalizeState(rawState);
      let importedPhotos = 0;
      if (data && data.photos && typeof data.photos === 'object') {
        for (const [key, val] of Object.entries(data.photos).slice(0, 1000)) {
          if (/^[\w-]{1,64}$/.test(key) && typeof val === 'string' && val.indexOf('data:image/') === 0 && val.length < 1600000) {
            if (await N.Photos.put(key, val)) importedPhotos += 1;
          }
        }
      }
      N.resetState(next);
      OPS.resetUndo();
      N.saveState();
      ui.tab = 'diary'; ui.selectedDate = N.TODAY(); ui.weekOffset = 0;
      ui.summaryOffset = { week: 0, month: 0 }; ui.summaryMode = 'week';
      closeSheet();
      N.render();
      await N.Photos.prune();
      N.toast(`Backup importado: ${Object.keys(next.meals).length} dias e ${importedPhotos} ${importedPhotos === 1 ? 'foto' : 'fotos'}.`, 'upload');
    } catch (err) {
      console.warn('Importação falhou:', err);
      N.toast('Arquivo de backup inválido ou corrompido.', 'info');
    }
  }

  async function copySummary() {
    const mode = ui.summaryMode, offset = ui.summaryOffset[mode];
    const text = E.summaryPlainText(S, mode, offset);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); N.toast('Resumo copiado.', 'copy'); return; }
      throw new Error('sem clipboard');
    } catch (err) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
        N.toast('Resumo copiado.', 'copy');
      } catch (e) { N.toast('Não foi possível copiar neste navegador.', 'info'); }
    }
  }

  // -------------------------------------------------------------------------
  // Ações (cliques)
  // -------------------------------------------------------------------------
  const handlers = {
    'tab': el => { ui.tab = el.dataset.tab; N.render(); window.scrollTo(0, 0); },
    'about': () => openSheet({ kind: 'about' }),
    'sheet-close': () => dismissSheet(),
    'new-meal': () => openMealForm(ui.selectedDate || N.TODAY(), {}),
    'new-meal-catalog': () => openMealForm(N.TODAY(), { saveCatalog: true }),
    'open-resumos': () => { ui.tab = 'summaries'; ui.summaryMode = 'week'; ui.summaryOffset.week = Math.min(0, E.weekOffsetOf(E.parseDateKey(ui.selectedDate))); N.render(); window.scrollTo(0, 0); },

    'week-prev': () => { ui.weekOffset -= 1; const ds = E.weekDates(ui.weekOffset); ui.selectedDate = E.dateKey(ds[new Date().getDay()]); N.render(); },
    'week-next': () => { if (ui.weekOffset >= 0) return; ui.weekOffset += 1; const ds = E.weekDates(ui.weekOffset); ui.selectedDate = ui.weekOffset === 0 ? N.TODAY() : E.dateKey(ds[new Date().getDay()]); N.render(); },
    'week-today': () => { ui.weekOffset = 0; ui.selectedDate = N.TODAY(); N.render(); },
    'select-day': el => { ui.selectedDate = el.dataset.date; N.render(); },
    'jump-day': el => { const date = el.dataset.date; ui.tab = 'diary'; ui.selectedDate = date; ui.weekOffset = E.weekOffsetOf(E.parseDateKey(date)); N.render(); window.scrollTo(0, 0); },

    'summary-mode': el => { ui.summaryMode = el.dataset.mode === 'month' ? 'month' : 'week'; N.render(); },
    'summary-prev': () => { const m = ui.summaryMode; ui.summaryOffset[m] -= 1; N.render(); },
    'summary-next': () => { const m = ui.summaryMode; if (ui.summaryOffset[m] >= 0) return; ui.summaryOffset[m] += 1; N.render(); },
    'summary-today': () => { ui.summaryOffset[ui.summaryMode] = 0; N.render(); },
    'copy-summary': () => copySummary(),

    'open-meal': el => openSheet({ kind: 'meal-detail', date: el.dataset.date, mealId: el.dataset.id }),
    'open-catalog': el => openSheet({ kind: 'catalog-detail', id: el.dataset.id }),
    'edit-meal': el => {
      const meal = ((S.meals[el.dataset.date] || []).find(m => m.id === el.dataset.id));
      if (!meal) { N.toast('Refeição não encontrada.', 'info'); closeSheet(); return; }
      openMealForm(el.dataset.date, { editMeal: meal });
    },
    'meal-to-catalog': el => {
      const meal = ((S.meals[el.dataset.date] || []).find(m => m.id === el.dataset.id));
      if (!meal) { closeSheet(); return; }
      S.catalog.push({ id: N.uid('c'), name: meal.name, photoId: meal.photoId || null, items: meal.items.map(it => ({ ...it })), createdAt: Date.now(), uses: 0 });
      N.saveState();
      closeSheet();
      N.render();
      N.toast('Refeição salva no catálogo.', 'book');
    },
    'delete-meal-detail': el => {
      const { date, id } = el.dataset;
      const meal = ((S.meals[date] || []).find(m => m.id === id));
      if (!meal) { closeSheet(); return; }
      openSheet({
        kind: 'confirm', danger: true, icon: 'trash', title: 'Excluir <em>refeição</em>?',
        msg: `“${esc(meal.name)}” (${fmtKcal(E.mealTotals(meal).kcal)} kcal) será removida do diário de ${esc(E.longDate(E.parseDateKey(date)))}.`,
        confirmLabel: 'Excluir',
        onConfirm: () => {
          OPS.deleteMeal(date, id);
          ui.tab = 'diary'; ui.selectedDate = date;
          N.render();
          N.toast('Refeição excluída.', 'trash');
        }
      });
    },
    'repeat-catalog': el => {
      const cat = S.catalog.find(c => c.id === el.dataset.id);
      if (!cat) { closeSheet(); return; }
      const meal = OPS.addCatalogMeal(N.TODAY(), cat, { undoLabel: `Repetir ${cat.name}` });
      if (!meal) { N.toast('Não foi possível registrar essa refeição.', 'info'); return; }
      ui.tab = 'diary'; ui.selectedDate = N.TODAY(); ui.weekOffset = 0;
      closeSheet();
      N.render();
      window.scrollTo(0, 0);
      N.toast(`${cat.name} registrada hoje.`, 'check');
    },
    'delete-catalog': el => {
      const cat = S.catalog.find(c => c.id === el.dataset.id);
      if (!cat) { closeSheet(); return; }
      openSheet({
        kind: 'confirm', danger: true, icon: 'trash', title: 'Excluir do <em>catálogo</em>?',
        msg: `“${esc(cat.name)}” sairá do catálogo. As refeições já registradas no diário continuam lá.`,
        confirmLabel: 'Excluir',
        onConfirm: () => {
          S.catalog = S.catalog.filter(c => c.id !== cat.id);
          N.saveState();
          N.render();
          N.Photos.prune();
          N.toast('Removido do catálogo.', 'trash');
        }
      });
    },

    // Formulário de refeição
    'pick-photo': () => { const inp = document.getElementById('photo-file'); if (inp) inp.click(); },
    'photo-remove': () => { const d = ui.draft; if (!d) return; d.photoMode = 'none'; d.photoData = null; renderSheet(); },
    'unknown-dismiss': el => { const d = ui.draft; if (!d) return; d.unknown.splice(Number(el.dataset.index), 1); refreshDraftParts(); },
    'row-remove': el => { const d = ui.draft; if (!d) return; d.rows.splice(Number(el.dataset.index), 1); d.rowsEdited = true; refreshDraftParts(); },
    'row-add': () => addRowFromPicker(),
    'save-meal': () => saveMeal(),
    'online-open': () => { if (N.online) N.online.open(''); },
    'online-search': el => { if (N.online) N.online.open(el.dataset.query || '', { mode: 'draft' }); },
    'online-pick': el => { if (N.online) N.online.pick(el.dataset.index); },
    'custom-food-remove': el => {
      const food = (S.customFoods || []).find(f => f.id === el.dataset.id);
      if (!food) return;
      openSheet({
        kind: 'confirm', danger: true, icon: 'trash', title: 'Remover de <em>Meus alimentos</em>?',
        msg: `“${esc(food.name)}” sai do seu banco local. Itens desse alimento já lançados no diário ou no catálogo também serão removidos.`,
        confirmLabel: 'Remover',
        onConfirm: () => {
          const removed = N.removeCustomFood(food.id);
          ui.tab = 'catalog';
          N.render();
          N.toast(removed ? 'Alimento removido de Meus alimentos.' : 'Alimento não encontrado.', 'trash');
        }
      });
    },

    // Ajustes
    'ai-test': el => testAI(el),
    'export': () => exportBackup(),
    'import': () => { const inp = document.getElementById('import-file'); if (inp) { inp.value = ''; inp.click(); } },
    'clear-all': () => openSheet({
      kind: 'confirm', danger: true, icon: 'trash', title: 'Apagar <em>todos os dados</em>?',
      msg: 'Isso remove deste navegador: diário, metas, catálogo, perfil corporal, check-ins, fotos, conversa com a Nutri e configurações. Não há como desfazer.',
      confirmLabel: 'Apagar tudo',
      onConfirm: async () => {
        N.resetState(N.defaultState());
        OPS.resetUndo();
        await N.Photos.clear();
        N.saveState();
        ui.tab = 'diary'; ui.selectedDate = N.TODAY(); ui.weekOffset = 0;
        ui.summaryOffset = { week: 0, month: 0 }; ui.summaryMode = 'week'; ui.aiTest = null;
        ui.chatAttachment = null; ui.bodyDraft = null;
        N.render();
        window.scrollTo(0, 0);
        N.toast('Todos os dados foram apagados.', 'trash');
      }
    }),

    // Corpo
    'new-checkin': () => openBodyCheckin(null),
    'edit-checkin': el => {
      const entry = ((S.body && S.body.entries) || []).find(e => e.id === el.dataset.id);
      if (!entry) { N.toast('Check-in não encontrado.', 'info'); return; }
      openBodyCheckin(entry);
    },
    'edit-body-profile': () => openBodyProfile(),
    'delete-checkin': el => {
      const entry = ((S.body && S.body.entries) || []).find(e => e.id === el.dataset.id);
      if (!entry) return;
      openSheet({
        kind: 'confirm', danger: true, icon: 'trash', title: 'Excluir <em>check-in</em>?',
        msg: `O check-in de ${esc(E.longDate(E.parseDateKey(entry.date)))} e suas fotos sairão do histórico. As fotos usadas em conversas continuam lá.`,
        confirmLabel: 'Excluir',
        onConfirm: async () => {
          S.body.entries = S.body.entries.filter(e => e.id !== entry.id);
          N.saveState();
          ui.tab = 'corpo';
          N.render();
          await N.Photos.prune();
          N.toast('Check-in excluído.', 'trash');
        }
      });
    },
    'apply-body-goal': () => applyBodyGoal(),
    'ask-nutri': el => askNutri(el.dataset.text),
    'body-photo-pick': el => {
      const inp = document.getElementById(`body-photo-${el.dataset.view}`);
      if (inp) { inp.value = ''; inp.click(); }
    },
    'body-photo-remove': el => {
      const d = ui.bodyDraft;
      if (!d) return;
      const view = el.dataset.view;
      if (d.newPhotos) delete d.newPhotos[view];
      if (d.photos) delete d.photos[view];
      renderSheet();
    },
    'view-photo': el => openPhoto({ photoId: el.dataset.photo, label: el.dataset.label }),

    // Nutri
    'chat-chip': el => { N.ask(el.dataset.text); },
    'chat-run': el => { N.chatRun(el.dataset.cmd); },
    'chat-attach': () => openSheet({ kind: 'attach' }),
    'chat-attach-new': () => {
      closeSheet();
      const inp = document.getElementById('chat-photo-file');
      if (inp) { inp.value = ''; inp.click(); }
    },
    'chat-attach-saved': el => {
      ui.chatAttachment = { photoId: el.dataset.photo, label: el.dataset.label || 'Foto anexada' };
      closeSheet();
      N.render();
      N.toast('Foto anexada à próxima mensagem.', 'camera');
    },
    'chat-attach-remove': () => { ui.chatAttachment = null; N.render(); },

    'confirm-yes': () => {
      const s = ui.sheet;
      if (!s || s.kind !== 'confirm') return;
      const cb = s.onConfirm;
      closeSheet();
      if (typeof cb === 'function') cb();
    }
  };
  N.handlers = handlers;

  document.addEventListener('click', e => {
    const el = e.target && e.target.closest ? e.target.closest('[data-action]') : null;
    if (!el) return;
    const fn = handlers[el.dataset.action];
    if (!fn) return;
    e.preventDefault();
    try { fn(el, e); } catch (err) { console.error('Nutre ação:', el.dataset.action, err); N.toast('Algo deu errado nessa ação.', 'info'); }
  });

  // -------------------------------------------------------------------------
  // Campos (input / change / submit)
  // -------------------------------------------------------------------------
  document.addEventListener('input', e => {
    const el = e.target && e.target.closest ? e.target.closest('[data-input]') : null;
    if (!el) return;
    const kind = el.dataset.input;
    const d = ui.draft;
    if (kind === 'meal-text') {
      if (!d) return;
      d.text = el.value;
      d.rowsEdited = false;
      clearTimeout(parseTimer);
      parseTimer = setTimeout(() => { if (ui.draft) reparseDraft(); }, 340);
    } else if (kind === 'draft-name') { if (d) d.name = el.value; }
    else if (kind === 'draft-time') { if (d) d.time = el.value; }
    else if (kind === 'add-qty') { if (d) d.addQty = el.value; }
  });

  document.addEventListener('change', e => {
    const el = e.target && e.target.closest ? e.target.closest('[data-change]') : null;
    if (!el) return;
    const kind = el.dataset.change;
    const d = ui.draft;
    if (kind === 'photo-file') { onPhotoFile(el); }
    else if (kind === 'body-photo') { onBodyPhoto(el); }
    else if (kind === 'chat-photo-file') { onChatPhoto(el); }
    else if (kind === 'row-field') {
      if (!d) return;
      const i = Number(el.dataset.index);
      const row = d.rows[i];
      if (!row) return;
      if (el.dataset.field === 'qty') {
        const q = Number(String(el.value).replace(',', '.'));
        if (q > 0 && Number.isFinite(q)) { row.qty = round(Math.min(100000, q), 3); d.rowsEdited = true; refreshDraftParts(); }
        else { el.value = fmtQty(row.qty); N.toast('Quantidade inválida.', 'info'); }
      } else if (el.dataset.field === 'unit') {
        row.unit = el.value; d.rowsEdited = true; refreshDraftParts();
      }
    }
    else if (kind === 'add-food') { if (d) { d.addFoodId = el.value; const hint = document.getElementById('add-unit-hint'); if (hint) hint.textContent = SH.addUnitHint(d); } }
    else if (kind === 'save-catalog') { if (d) d.saveCatalog = el.checked; }
    else if (kind === 'import-file') { const f = el.files && el.files[0]; if (f) importBackup(f); }
  });

  document.addEventListener('submit', e => {
    const form = e.target && e.target.closest ? e.target.closest('form[data-form]') : null;
    if (!form) return;
    e.preventDefault();
    const kind = form.dataset.form;
    if (kind === 'chat') {
      const inp = document.getElementById('chat-input');
      const val = inp ? inp.value.trim() : '';
      const att = ui.chatAttachment || null;
      if (!val && !att) return;
      if (inp) inp.value = '';
      ui.chatAttachment = null;
      N.ask(val || 'O que você vê nesta foto?', att);
    } else if (kind === 'goals') { saveGoals(form); }
    else if (kind === 'ai') { saveAI(form); }
    else if (kind === 'online') {
      const inp = form.querySelector('input[name="q"]');
      if (N.online) N.online.submit(inp ? inp.value : '');
    }
    else if (kind === 'body-profile') { saveBodyProfile(form); }
    else if (kind === 'body-checkin') { saveBodyCheckin(form); }
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && ui.sheet) { e.preventDefault(); dismissSheet(); }
  });

  // -------------------------------------------------------------------------
  // Inicialização
  // -------------------------------------------------------------------------
  N.renderSheet = renderSheet;
  N.render();

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(err => console.warn('Service worker não registrado:', err));
    });
  }
})();

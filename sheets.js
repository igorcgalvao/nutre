/* ==========================================================================
   Nutre. Na medida certa! — folhas (sheets): refeição, detalhes, sobre, confirmação
   ========================================================================== */
(() => {
  'use strict';
  const N = window.NUTRE;
  if (!N) return;
  const E = N.E, S = N.state, { FOOD_MAP, FOODS, MICROS, esc, fmtNum, fmtKcal, fmt1, fmtQty, fmtGrams, fmtMg, round } = E;

  const CATS = ['Frutas', 'Proteínas', 'Laticínios', 'Grãos e carboidratos', 'Gorduras', 'Vegetais', 'Bebidas', 'Doces e lanches'];

  function defaultUnitFor(food) {
    const u = food.units || {};
    if (u.unidade != null) return 'unidade';
    if (food.opts && food.opts.du) return food.opts.du;
    if (u.porcao != null) return 'porcao';
    if (food.opts && food.opts.liq) return 'ml';
    return 'g';
  }

  function microValue(v, unit) {
    if (unit === 'g') return fmt1(v);
    if (unit === 'mcg') return fmtNum(Math.round(v));
    return v >= 100 ? fmtNum(Math.round(v)) : fmt1(v);
  }

  function closeBtn() {
    return `<button class="sheet-close" type="button" data-action="sheet-close" aria-label="Fechar">${N.icon('xmark')}</button>`;
  }

  // -------------------------------------------------------------------------
  // Blocos compartilhados por detalhes
  // -------------------------------------------------------------------------
  function itemRowsHtml(items) {
    return items.map(it => {
      const f = FOOD_MAP[it.foodId];
      if (!f) return '';
      const g = E.gramsForItem(it), k = g / 100, kcal = k * f.per.kcal;
      return `<li class="ing-item">
        <span class="ing-copy"><strong>${esc(f.name)}</strong><span>${esc(N.intents.portionText(it.qty, it.unit))} · ${fmtGrams(g)} g · P ${fmt1(k * f.per.p)} · C ${fmt1(k * f.per.c)} · G ${fmt1(k * f.per.f)} g</span></span>
        <span class="ing-kcal">${fmtKcal(kcal)} kcal</span>
      </li>`;
    }).join('');
  }

  function microMiniHtml(t) {
    return `<div class="micro-mini-grid">${MICROS.map(m => `<div class="micro-mini"><span>${esc(m.label)}</span><strong>${microValue(t[m.key] || 0, m.unit)}<small>${esc(m.unit)}</small></strong></div>`).join('')}</div>`;
  }

  function statsHtml(t) {
    return `<div class="detail-stats">
      <div class="is-kcal"><span class="stat-label">Calorias</span><strong>${fmtKcal(t.kcal)}<small> kcal</small></strong></div>
      <div><span class="stat-label">Proteína</span><strong>${fmt1(t.p)}<small> g</small></strong></div>
      <div><span class="stat-label">Carboidratos</span><strong>${fmt1(t.c)}<small> g</small></strong></div>
      <div><span class="stat-label">Gordura</span><strong>${fmt1(t.f)}<small> g</small></strong></div>
      <div><span class="stat-label">Fibras</span><strong>${fmt1(t.fib)}<small> g</small></strong></div>
      <div><span class="stat-label">Peso</span><strong>${fmtGrams(t.grams)}<small> g</small></strong></div>
    </div>`;
  }

  // -------------------------------------------------------------------------
  // Folha: formulário de refeição
  // -------------------------------------------------------------------------
  function draftItemsHtml(d) {
    const unknown = d.unknown.map((u, i) => `<div class="unknown-row">${N.icon('info')}<span>Não reconheci <strong>“${esc(u)}”</strong>. Tente outro nome ou busque na internet.</span><span class="unknown-actions">${N.online ? `<button type="button" class="unknown-search" data-action="online-search" data-query="${esc(u)}">${N.icon('search')}Buscar na internet</button>` : ''}<button type="button" data-action="unknown-dismiss" data-index="${i}">Ignorar</button></span></div>`).join('');
    if (!d.rows.length) {
      return `${unknown}<div class="no-items">Nenhum alimento ainda. Escreva acima (ex.: <b>“2 ovos, 1 pão francês e 200 ml de café com leite”</b>) ou adicione pelo seletor abaixo.</div>`;
    }
    const rows = d.rows.map((row, i) => {
      const f = FOOD_MAP[row.foodId];
      if (!f) return '';
      const grams = E.gramsForItem(row), k = grams / 100, kcal = k * f.per.kcal;
      const opts = E.unitOptionsFor(f, row.unit).map(u => `<option value="${u}" ${u === row.unit ? 'selected' : ''}>${esc(E.unitLabel(u, row.qty))}</option>`).join('');
      return `<div class="item-row">
        <input class="qty-input" type="text" inputmode="decimal" value="${fmtQty(row.qty)}" data-change="row-field" data-index="${i}" data-field="qty" aria-label="Quantidade de ${esc(f.name)}">
        <select class="unit-select" data-change="row-field" data-index="${i}" data-field="unit" aria-label="Unidade de ${esc(f.name)}">${opts}</select>
        <span class="item-copy"><span class="item-name">${esc(f.name)}</span><span class="item-sub">${fmtGrams(grams)} g · <b>${fmtKcal(kcal)} kcal</b> · P ${fmt1(k * f.per.p)} · C ${fmt1(k * f.per.c)} · G ${fmt1(k * f.per.f)}</span></span>
        <button class="item-remove" type="button" data-action="row-remove" data-index="${i}" aria-label="Remover ${esc(f.name)}">${N.icon('xmark')}</button>
      </div>`;
    }).join('');
    return unknown + `<div class="item-rows">${rows}</div>`;
  }

  function draftTotalsHtml(t) {
    return `<div class="mt-item kcal"><span>kcal</span><strong>${fmtKcal(t.kcal)}</strong></div>
      <div class="mt-item"><span>Prot.</span><strong>${fmt1(t.p)} g</strong></div>
      <div class="mt-item"><span>Carb.</span><strong>${fmt1(t.c)} g</strong></div>
      <div class="mt-item"><span>Gord.</span><strong>${fmt1(t.f)} g</strong></div>
      <div class="mt-item"><span>Fibra</span><strong>${fmt1(t.fib)} g</strong></div>`;
  }

  function draftTotalLine(t, rows) {
    return `<span>${rows} ${rows === 1 ? 'alimento' : 'alimentos'} · <strong>${fmtGrams(t.grams)} g</strong></span><span><strong>${fmtKcal(t.kcal)} kcal</strong> na refeição</span>`;
  }

  function addFoodSelectHtml(d) {
    const byCat = {};
    FOODS.forEach(f => { (byCat[f.cat] = byCat[f.cat] || []).push(f); });
    const groups = Object.keys(byCat).sort((a, b) => {
      const ia = CATS.indexOf(a), ib = CATS.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    }).map(cat => `<optgroup label="${esc(cat)}">${byCat[cat].map(f => `<option value="${f.id}" ${d.addFoodId === f.id ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</optgroup>`).join('');
    return `<option value="">Adicionar alimento…</option>${groups}`;
  }

  function addUnitHint(d) {
    const f = d.addFoodId ? FOOD_MAP[d.addFoodId] : null;
    if (!f) return 'unidade';
    return `em ${E.unitLabel(defaultUnitFor(f), 1)}`;
  }

  function mealFormHtml(d) {
    const editing = !!d.mealId;
    const dateLabel = E.longDate(E.parseDateKey(d.date));
    const t = E.nutrientsForItems(d.rows);
    const hasPhoto = d.photoMode !== 'none' && (d.photoData || d.photoId);
    const photoBlock = hasPhoto
      ? `<div class="photo-preview">${d.photoData ? `<img src="${d.photoData}" alt="Foto da refeição">` : N.photoHtml(d.photoId, 'Foto da refeição')}
           <div class="photo-actions"><button type="button" data-action="pick-photo">${N.icon('camera')}Trocar</button><button type="button" data-action="photo-remove">${N.icon('trash')}Remover</button></div>
         </div>`
      : `<button class="photo-pick" type="button" data-action="pick-photo">
           <span class="pp-ic">${N.icon('camera')}</span>
           <strong>Fotografar ou escolher uma foto</strong>
           <span>Opcional · a imagem é comprimida e fica só neste aparelho</span>
         </button>`;
    return `
      <div class="sheet-grab" aria-hidden="true"></div>
      <div class="sheet-head">
        <div>
          <div class="kicker">${editing ? 'Editar registro' : 'Novo registro'}</div>
          <h2 class="sheet-title">${editing ? 'Editar <em>refeição</em>' : 'Registrar <em>refeição</em>'}</h2>
          <p class="sheet-sub">${esc(dateLabel)} · descreva os alimentos e quantidades; eu calculo macros, micros e fibras.</p>
        </div>
        ${closeBtn()}
      </div>
      <input type="file" id="photo-file" data-change="photo-file" accept="image/*" hidden>
      ${photoBlock}
      <div class="meal-form">
        <div>
          <span class="meal-date-chip">${N.icon('calendar')}${esc(dateLabel)}</span>
          <div class="meal-form-row">
            <label class="field"><span class="field-label">Nome da refeição</span><input class="text-input" type="text" id="draft-name" data-input="draft-name" maxlength="60" placeholder="Ex.: Almoço" value="${esc(d.name)}"></label>
            <label class="field"><span class="field-label">Horário</span><input class="text-input" type="time" id="draft-time" data-input="draft-time" value="${esc(d.time)}"></label>
          </div>
        </div>
        <label class="field">
          <span class="field-label">O que você comeu e quanto?</span>
          <textarea class="textarea" id="meal-text" data-input="meal-text" rows="3" placeholder="Ex.: 2 ovos mexidos, 1 pão francês, 1 banana prata e 200 ml de café com leite" aria-describedby="meal-text-hint">${esc(d.text)}</textarea>
          <span class="field-hint" id="meal-text-hint">Texto livre: “2 colheres de sopa de leite em pó”, “100 g de arroz”, “1 xícara de feijão”, “meia banana”. Ajuste as linhas abaixo se precisar.</span>
        </label>
        <div>
          <div class="ingest-head"><h4>Ingredientes detectados</h4><span>${d.rowsEdited ? 'linhas editadas por você' : 'reconhecimento automático'}</span></div>
          <div class="item-rows" id="draft-items-region" style="display:flex;flex-direction:column;gap:7px">${draftItemsHtml(d)}</div>
        </div>
        <div>
          <div class="add-row">
            <select class="text-input" id="add-food" data-change="add-food" aria-label="Escolher alimento">${addFoodSelectHtml(d)}</select>
            <input class="text-input qty" id="add-qty" data-input="add-qty" type="text" inputmode="decimal" value="${esc(d.addQty || '1')}" aria-label="Quantidade">
            <span class="field-hint" id="add-unit-hint" style="text-align:center;line-height:1.2">${esc(addUnitHint(d))}</span>
            <button class="add-btn" type="button" data-action="row-add" aria-label="Adicionar alimento">${N.icon('plus')}</button>
          </div>
          <button class="soft-btn small online-open-btn" type="button" data-action="online-open">${N.icon('search')}Buscar alimento na internet e salvar em “Meus alimentos”</button>
        </div>
        <div class="meal-totals" id="draft-totals">${draftTotalsHtml(t)}</div>
        <div class="draft-total-line" id="draft-total-line">${draftTotalLine(t, d.rows.length)}</div>
        ${editing ? '' : `<label class="check-row"><input type="checkbox" id="save-catalog" data-change="save-catalog" ${d.saveCatalog ? 'checked' : ''}><span>Guardar no catálogo<small>Salva a foto e as porções para repetir depois em um toque.</small></span></label>`}
        <button class="primary-btn full" type="button" id="save-meal-btn" data-action="save-meal" ${d.rows.length ? '' : 'disabled'}>${N.icon('check')}${editing ? 'Salvar alterações' : 'Salvar refeição'}</button>
        <p class="sheet-footnote">Valores nutricionais aproximados por 100 g (ou 100 ml), baseados em tabelas de composição. Ajuste a quantidade sempre que quiser.</p>
      </div>`;
  }

  // -------------------------------------------------------------------------
  // Folha: detalhe de refeição / do catálogo
  // -------------------------------------------------------------------------
  function mealDetailHtml(sheet) {
    const list = (S.meals && S.meals[sheet.date]) || [];
    const meal = list.find(m => m.id === sheet.mealId);
    if (!meal) {
      return `<div class="sheet-grab"></div><div class="sheet-head"><div><div class="kicker">Diário</div><h2 class="sheet-title">Refeição não <em>encontrada</em></h2></div>${closeBtn()}</div><p class="sheet-sub">Ela pode ter sido removida. Feche e veja o diário atualizado.</p><button class="soft-btn" type="button" data-action="sheet-close" style="width:100%;margin-top:14px">Fechar</button>`;
    }
    const t = E.mealTotals(meal);
    const date = E.parseDateKey(sheet.date);
    return `
      <div class="sheet-grab" aria-hidden="true"></div>
      <div class="sheet-head">
        <div>
          <div class="kicker">Detalhes da refeição</div>
          <h2 class="sheet-title">${esc(meal.name)}</h2>
          <p class="sheet-sub">${esc(E.longDate(date))} · ${esc(meal.time)}</p>
        </div>
        ${closeBtn()}
      </div>
      ${meal.photoId ? `<div class="detail-photo">${N.photoHtml(meal.photoId, meal.name)}</div>` : ''}
      ${statsHtml(t)}
      <div class="detail-section">
        <div class="detail-section-head"><h4>Ingredientes</h4><span>${meal.items.length} ${meal.items.length === 1 ? 'item' : 'itens'}</span></div>
        <ul class="ing-list">${itemRowsHtml(meal.items)}</ul>
      </div>
      <div class="detail-section">
        <div class="detail-section-head"><h4>Micronutrientes e fibras</h4><span>${t.grams > 0 ? fmtKcal(t.density) + ' kcal/100 g' : ''}</span></div>
        ${microMiniHtml(t)}
      </div>
      <div class="detail-actions">
        <button class="primary-btn" type="button" data-action="edit-meal" data-date="${sheet.date}" data-id="${esc(meal.id)}">${N.icon('edit')}Editar refeição</button>
        <button class="soft-btn" type="button" data-action="meal-to-catalog" data-date="${sheet.date}" data-id="${esc(meal.id)}">${N.icon('book')}Salvar no catálogo</button>
        <button class="soft-btn danger" type="button" data-action="delete-meal-detail" data-date="${sheet.date}" data-id="${esc(meal.id)}">${N.icon('trash')}Excluir</button>
      </div>
      <p class="detail-note">Densidade calórica: ${t.grams > 0 ? `${fmtKcal(t.density)} kcal/100 g — ${esc(E.densityInfo(t.density).label.toLowerCase())}. ` : ''}Valores aproximados; use como referência de hábitos.</p>`;
  }

  function catalogDetailHtml(sheet) {
    const cat = S.catalog.find(c => c.id === sheet.id);
    if (!cat) {
      return `<div class="sheet-grab"></div><div class="sheet-head"><div><div class="kicker">Catálogo</div><h2 class="sheet-title">Refeição não <em>encontrada</em></h2></div>${closeBtn()}</div><p class="sheet-sub">Ela pode ter sido removida do catálogo.</p><button class="soft-btn" type="button" data-action="sheet-close" style="width:100%;margin-top:14px">Fechar</button>`;
    }
    const t = E.nutrientsForItems(cat.items);
    t.density = t.grams > 0 ? (t.kcal / t.grams) * 100 : 0;
    return `
      <div class="sheet-grab" aria-hidden="true"></div>
      <div class="sheet-head">
        <div>
          <div class="kicker">Catálogo · refeição salva</div>
          <h2 class="sheet-title">${esc(cat.name)}</h2>
          <p class="sheet-sub">${cat.photoId ? 'Com foto · ' : ''}${fmtGrams(cat.items.reduce((s, it) => s + E.gramsForItem(it), 0))} g · porção pronta para repetir</p>
        </div>
        ${closeBtn()}
      </div>
      ${cat.photoId ? `<div class="detail-photo">${N.photoHtml(cat.photoId, cat.name)}</div>` : ''}
      ${statsHtml(t)}
      <div class="detail-section">
        <div class="detail-section-head"><h4>Ingredientes e porções</h4><span>${cat.items.length} ${cat.items.length === 1 ? 'item' : 'itens'}</span></div>
        <ul class="ing-list">${itemRowsHtml(cat.items)}</ul>
      </div>
      <div class="detail-section">
        <div class="detail-section-head"><h4>Micronutrientes e fibras</h4><span>${t.grams > 0 ? fmtKcal(t.density) + ' kcal/100 g' : ''}</span></div>
        ${microMiniHtml(t)}
      </div>
      <div class="detail-actions">
        <button class="primary-btn" type="button" data-action="repeat-catalog" data-id="${esc(cat.id)}">${N.icon('plus')}Registrar hoje</button>
        <button class="soft-btn danger" type="button" data-action="delete-catalog" data-id="${esc(cat.id)}">${N.icon('trash')}Excluir do catálogo</button>
      </div>
      <p class="detail-note">Ao registrar, as porções salvas entram no diário de hoje como uma nova refeição. Você pode editar em seguida no Diário.</p>`;
  }

  // -------------------------------------------------------------------------
  // Sobre e confirmação
  // -------------------------------------------------------------------------
  function aboutHtml() {
    return `
      <div class="sheet-grab" aria-hidden="true"></div>
      <div class="sheet-head"><div><div class="kicker">Sobre</div></div>${closeBtn()}</div>
      <div class="about-hero">
        <img src="assets/art.svg" alt="" width="82" height="97">
        <div><h3>Nutre.<br><em>Na medida certa!</em></h3><p>Diário de dieta com fotos, porções, macros, micros e uma assistente que cabe no seu aparelho.</p></div>
      </div>
      <div class="about-block">
        <h4>${N.icon('bowl')}Registrar sem atrito</h4>
        <p>Fotografe o prato e escreva do seu jeito: <b>“2 colheres de sopa de leite em pó, 1 banana e 30 g de aveia”</b>. O Nutre reconhece alimentos, medidas caseiras (colher, xícara, fatia, unidade…) e gramas, e você ainda pode ajustar cada linha. Salve no catálogo para repetir depois.</p>
      </div>
      <div class="about-block">
        <h4>${N.icon('leaf')}Quantidade e densidade</h4>
        <p>Além de calorias, proteína, carboidratos, gorduras e fibras, o app mostra micronutrientes (cálcio, ferro, magnésio, potássio, sódio, zinco, vitaminas C e A) e a <b>densidade calórica</b> (kcal/100 g). É um jeito simples de perceber que alimentos mais leves rendem mais volume por caloria.</p>
      </div>
      <div class="about-block">
        <h4>${N.icon('sparkles')}Nutri, sua assistente</h4>
        <p>Funciona offline com regras locais: resumos, metas, sugestões, ajustes de porção, trocas e simulações do tipo “e se eu adicionar…”. Opcionalmente, conecte uma IA compatível com OpenAI usando sua chave em Ajustes; sem internet ou sem chave, tudo continua funcionando localmente.</p>
      </div>
      <div class="about-block">
        <h4>${N.icon('lock')}Privacidade</h4>
        <p>Diário, metas, catálogo, conversa e fotos ficam no armazenamento local deste navegador (localStorage e IndexedDB). Nada é enviado a servidores nossos — não há servidor. Exporte um backup em Ajustes antes de trocar de aparelho ou limpar o navegador.</p>
      </div>
      <div class="about-block">
        <h4>${N.icon('info')}Aviso importante</h4>
        <p>Os valores nutricionais são <b>aproximados</b>, baseados em tabelas de composição (TACO/IBGE e USDA) e arredondados; marcas, preparo e tamanho das porções variam bastante. O Nutre tem fins educativos e de autoconhecimento e <b>não substitui nutricionista, médico ou outro profissional de saúde</b>.</p>
      </div>
      <button class="primary-btn full" type="button" data-action="sheet-close">${N.icon('check')}Entendi, vamos comer com atenção</button>
      <p class="sheet-footnote">Nutre 1.0 · PWA instalável · funciona offline · pt-BR</p>`;
  }

  // -------------------------------------------------------------------------
  // Folhas: corpo (perfil, check-in, fotos, anexo para a Nutri)
  // -------------------------------------------------------------------------
  const B = window.NUTRE_BODY;
  const val = (v, digits) => v ? fmtNum(v, digits == null ? 1 : digits) : '';

  function bodyProfileHtml() {
    const d = N.ui.bodyDraft || { profile: {} };
    const p = d.profile || {};
    const BODY = B;
    const opts = (list, current, getV, getL) => list.map(x => {
      const v = getV ? getV(x) : x.id;
      const l = getL ? getL(x) : x.label;
      return `<option value="${esc(v)}" ${String(v) === String(current) ? 'selected' : ''}>${esc(l)}</option>`;
    }).join('');
    return `
      <div class="sheet-grab" aria-hidden="true"></div>
      <div class="sheet-head"><div><span class="kicker">Perfil corporal</span><h2 class="sheet-title">Seu corpo, <em>do seu jeito</em></h2></div>${closeBtn()}</div>
      <p class="sheet-sub">Esses dados ficam neste aparelho e ajudam a Nutri a estimar composição, gasto diário e metas. Tudo é aproximado.</p>
      <form class="sheet-body" data-form="body-profile" autocomplete="off">
        <div class="form-grid">
          <label class="field"><span class="field-label">Sexo biológico</span>
            <select class="text-input" name="sex">
              <option value="" ${!p.sex ? 'selected' : ''}>Não informar</option>
              <option value="f" ${p.sex === 'f' ? 'selected' : ''}>Feminino</option>
              <option value="m" ${p.sex === 'm' ? 'selected' : ''}>Masculino</option>
            </select>
            <span class="field-hint">Usado nas fórmulas de estimativa.</span>
          </label>
          <label class="field"><span class="field-label">Idade (anos)</span>
            <input class="text-input" type="number" name="age" inputmode="numeric" min="10" max="110" step="1" value="${p.age || ''}" placeholder="ex.: 32">
          </label>
          <label class="field"><span class="field-label">Altura (cm)</span>
            <input class="text-input" type="number" name="height" inputmode="decimal" min="80" max="260" step="0.5" value="${val(p.height, 1)}" placeholder="ex.: 172">
          </label>
          <label class="field"><span class="field-label">Meta de % de gordura</span>
            <input class="text-input" type="number" name="goalBf" inputmode="decimal" min="3" max="70" step="1" value="${p.goalBf || ''}" placeholder="ex.: 20">
            <span class="field-hint">Opcional. Ajuda a estimar o tempo até a meta.</span>
          </label>
          <label class="field span-2"><span class="field-label">Objetivo principal</span>
            <select class="text-input" name="goal">${opts(BODY.GOALS, p.goal || 'cut')}</select>
          </label>
          <label class="field span-2"><span class="field-label">Rotina de atividade</span>
            <select class="text-input" name="activity">${opts(BODY.ACTIVITY, p.activity || 'leve', x => x.id, x => `${x.label} — ${x.desc}`)}</select>
          </label>
          <label class="field span-2"><span class="field-label">Ritmo desejado</span>
            <select class="text-input" name="rate">${opts(BODY.RATES, p.rate || 0.5, x => x.v, x => x.label)}</select>
            <span class="field-hint">O app limita o déficit a 25% do gasto e respeita um piso de segurança de calorias.</span>
          </label>
        </div>
        <div class="sheet-actions">
          <button class="soft-btn" type="button" data-action="sheet-close">Cancelar</button>
          <button class="primary-btn" type="submit">${N.icon('check')}Salvar perfil</button>
        </div>
        <p class="sheet-footnote">Estimativas educativas (fórmulas US Navy, Deurenberg, Mifflin-St Jeor e Katch-McArdle). Não são diagnóstico nem substituem avaliação profissional.</p>
      </form>`;
  }

  function bodySlotHtml(d, view, label) {
    const data = d.newPhotos && d.newPhotos[view];
    const id = d.photos && d.photos[view];
    const has = !!(data || id);
    const media = data ? `<img src="${data}" alt="Prévia da foto ${esc(label.toLowerCase())}">`
      : id ? N.photoHtml(id, `Foto ${label.toLowerCase()}`)
      : `<span class="body-slot-empty">${N.icon('camera')}<em>Adicionar</em></span>`;
    return `<div class="body-slot ${has ? 'has-photo' : ''}">
      <button class="body-slot-pick" type="button" data-action="body-photo-pick" data-view="${view}" aria-label="${has ? 'Trocar' : 'Adicionar'} foto ${esc(label.toLowerCase())}">
        <span class="body-slot-media">${media}</span>
        <span class="body-slot-label">${esc(label)}</span>
      </button>
      ${has ? `<button class="body-slot-del" type="button" data-action="body-photo-remove" data-view="${view}" aria-label="Remover foto ${esc(label.toLowerCase())}">${N.icon('xmark')}</button>` : ''}
      <input type="file" id="body-photo-${view}" data-change="body-photo" data-view="${view}" accept="image/*" hidden>
    </div>`;
  }

  function bodyCheckinHtml() {
    const d = N.ui.bodyDraft || {};
    const e = d;
    const today = N.TODAY();
    const on = v => e.date === v ? 'selected' : '';
    return `
      <div class="sheet-grab" aria-hidden="true"></div>
      <div class="sheet-head"><div><span class="kicker">${d.id ? 'Editar check-in' : 'Novo check-in'}</span><h2 class="sheet-title">Peso, medidas <em>e fotos</em></h2></div>${closeBtn()}</div>
      <p class="sheet-sub">Preencha o que tiver hoje. Campos em branco continuam usando o último valor informado. Medidas em centímetros.</p>
      <form class="sheet-body" data-form="body-checkin" autocomplete="off">
        <div class="form-grid">
          <label class="field span-2"><span class="field-label">Data</span>
            <input class="text-input" type="date" name="date" max="${today}" value="${esc(e.date || today)}">
          </label>
          <label class="field"><span class="field-label">Peso (kg)</span>
            <input class="text-input" type="number" name="weight" inputmode="decimal" min="20" max="400" step="0.1" value="${val(e.weight, 1)}" placeholder="ex.: 72,4">
          </label>
          <label class="field"><span class="field-label">Cintura (cm)</span>
            <input class="text-input" type="number" name="waist" inputmode="decimal" min="30" max="250" step="0.5" value="${val(e.waist, 1)}" placeholder="ex.: 84">
          </label>
          <label class="field"><span class="field-label">Pescoço (cm)</span>
            <input class="text-input" type="number" name="neck" inputmode="decimal" min="15" max="100" step="0.5" value="${val(e.neck, 1)}" placeholder="ex.: 37">
          </label>
          <label class="field"><span class="field-label">Quadril (cm)</span>
            <input class="text-input" type="number" name="hip" inputmode="decimal" min="40" max="250" step="0.5" value="${val(e.hip, 1)}" placeholder="ex.: 98">
            <span class="field-hint">Necessário para mulheres na fórmula Navy.</span>
          </label>
          <label class="field"><span class="field-label">Peito (cm)</span>
            <input class="text-input" type="number" name="chest" inputmode="decimal" min="40" max="200" step="0.5" value="${val(e.chest, 1)}" placeholder="opcional">
          </label>
          <label class="field"><span class="field-label">Braço (cm)</span>
            <input class="text-input" type="number" name="arm" inputmode="decimal" min="10" max="100" step="0.5" value="${val(e.arm, 1)}" placeholder="opcional">
          </label>
          <label class="field"><span class="field-label">Coxa (cm)</span>
            <input class="text-input" type="number" name="thigh" inputmode="decimal" min="15" max="150" step="0.5" value="${val(e.thigh, 1)}" placeholder="opcional">
          </label>
          <label class="field"><span class="field-label">Panturrilha (cm)</span>
            <input class="text-input" type="number" name="calf" inputmode="decimal" min="15" max="100" step="0.5" value="${val(e.calf, 1)}" placeholder="opcional">
          </label>
          <label class="field span-2"><span class="field-label">Observação</span>
            <input class="text-input" type="text" name="note" maxlength="300" value="${esc(e.note || '')}" placeholder="ex.: medições em jejum, pela manhã">
          </label>
        </div>
        <div class="body-photo-form">
          <div class="field-label">Fotos corporais (opcional)</div>
          <div class="body-slots">${B.VIEWS.map(([v, l]) => bodySlotHtml(e, v, l)).join('')}</div>
          <p class="field-hint">Ficam guardadas no IndexedDB deste navegador. Só são enviadas à IA se você anexar na conversa.</p>
        </div>
        <div class="sheet-actions">
          <button class="soft-btn" type="button" data-action="sheet-close">Cancelar</button>
          <button class="primary-btn" type="submit">${N.icon('check')}${d.id ? 'Salvar alterações' : 'Salvar check-in'}</button>
        </div>
      </form>`;
  }

  function photoViewHtml(sheet) {
    return `
      <div class="sheet-grab" aria-hidden="true"></div>
      <div class="sheet-head"><div><span class="kicker">Foto</span><h2 class="sheet-title">${esc(sheet.label || 'Sua foto')}</h2></div>${closeBtn()}</div>
      <div class="photo-view">${N.photoHtml(sheet.photoId, sheet.label || 'Foto', 'photo-view-img')}</div>
      <p class="sheet-footnote">As fotos ficam neste aparelho. Enviar para a IA na nuvem é sempre uma escolha sua.</p>
      <button class="soft-btn full" type="button" data-action="sheet-close">Fechar</button>`;
  }

  function attachHtml() {
    const body = S.body || {};
    const list = [];
    (body.entries || []).slice().reverse().forEach(e => (e.photos || []).forEach(ph => {
      if (list.length < 9 && ph.photoId) list.push({ photoId: ph.photoId, view: ph.view, date: e.date });
    }));
    const viewLabel = v => (B.VIEWS.find(x => x[0] === v) || ['', 'Foto'])[1];
    const grid = list.length ? `<div class="attach-grid">${list.map(ph => `<button class="attach-item" type="button" data-action="chat-attach-saved" data-photo="${esc(ph.photoId)}" data-label="${esc(viewLabel(ph.view) + ' · ' + E.shortDate(E.parseDateKey(ph.date)))}">${N.photoHtml(ph.photoId, 'Foto corporal ' + viewLabel(ph.view))}<span>${esc(viewLabel(ph.view))} · ${esc(E.shortDate(E.parseDateKey(ph.date)))}</span></button>`).join('')}</div>`
      : `<p class="attach-empty">Nenhuma foto corporal salva ainda. Você pode enviar uma nova foto agora ou adicionar fotos em <b>Corpo → check-in</b>.</p>`;
    return `
      <div class="sheet-grab" aria-hidden="true"></div>
      <div class="sheet-head"><div><span class="kicker">Anexar à conversa</span><h2 class="sheet-title">Uma foto para a <em>Nutri</em></h2></div>${closeBtn()}</div>
      <p class="sheet-sub">A análise visual usa a IA na nuvem configurada em Ajustes. A imagem só sai deste aparelho quando você envia a mensagem.</p>
      <button class="primary-btn full" type="button" data-action="chat-attach-new">${N.icon('camera')}Enviar nova foto</button>
      ${list.length ? '<div class="field-label" style="margin-top:14px">Fotos do seu perfil corporal</div>' : ''}
      ${grid}
      <div class="note-warn">${N.icon('lock')}<span>Fotos corporais são dados sensíveis. Verifique a política de privacidade do provedor de IA antes de enviar. No modo local, a Nutri não analisa imagens.</span></div>`;
  }

  function confirmHtml(sheet) {
    return `
      <div class="sheet-grab" aria-hidden="true"></div>
      <div class="sheet-head"><div></div>${closeBtn()}</div>
      <div class="confirm-ico ${sheet.danger ? 'danger' : ''}">${N.icon(sheet.icon || 'info')}</div>
      <h2 class="sheet-title">${sheet.title || 'Tem certeza?'}</h2>
      <p class="confirm-text">${sheet.msg || ''}</p>
      <div class="confirm-actions">
        <button class="soft-btn" type="button" data-action="sheet-close">Cancelar</button>
        <button class="primary-btn ${sheet.danger ? 'danger' : ''}" type="button" data-action="confirm-yes">${esc(sheet.confirmLabel || 'Confirmar')}</button>
      </div>`;
  }

  function render(sheet) {
    if (!sheet) return '';
    switch (sheet.kind) {
      case 'meal': return N.ui.draft ? mealFormHtml(N.ui.draft) : '';
      case 'meal-detail': return mealDetailHtml(sheet);
      case 'catalog-detail': return catalogDetailHtml(sheet);
      case 'about': return aboutHtml();
      case 'confirm': return confirmHtml(sheet);
      case 'body-profile': return bodyProfileHtml();
      case 'body-checkin': return bodyCheckinHtml();
      case 'photo': return photoViewHtml(sheet);
      case 'attach': return attachHtml();
      case 'online': return N.online ? N.online.sheetHtml(sheet) : '';
      default: return '';
    }
  }

  N.sheets = { render, defaultUnitFor, draftItemsHtml, draftTotalsHtml, draftTotalLine, addUnitHint, microValue };
})();

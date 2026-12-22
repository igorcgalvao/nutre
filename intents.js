/* ==========================================================================
   Nutre. Na medida certa! — interpretação local da Nutri (regras em pt-BR)
   Registra NUTRE.localReply(q, textoOriginal) → { html, actions } | null
   ========================================================================== */
(() => {
  'use strict';
  const N = window.NUTRE;
  if (!N) return;
  const E = N.E, S = N.state, OPS = N.ops;
  const { FOOD_MAP, FOODS, ALIASES, MICROS, MICRO_MAP, MACRO_KEYS, esc, norm, fmtNum, fmtKcal, fmt1, fmtQty, fmtGrams, fmtMg, round } = E;

  const CLI = N.assistant;
  const today = () => N.TODAY();
  const softNorm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  const strip = h => String(h || '').replace(/<[^>]+>/g, '');

  // -------------------------------------------------------------------------
  // Utilidades
  // -------------------------------------------------------------------------
  function findAllFoods(n) {
    const found = [];
    for (const item of ALIASES) {
      const alias = item.alias;
      let from = 0, idx;
      while ((idx = n.indexOf(alias, from)) !== -1) {
        const before = idx > 0 ? n[idx - 1] : ' ';
        const after = n[idx + alias.length] || ' ';
        if (!/[a-z0-9]/.test(before) && !/[a-z0-9]/.test(after)) {
          const end = idx + alias.length;
          if (!found.some(f => !(end <= f.start || idx >= f.end))) found.push({ foodId: item.foodId, alias, start: idx, end });
          break;
        }
        from = idx + 1;
      }
    }
    return found.sort((a, b) => a.start - b.start);
  }

  function defaultPortion(food) {
    const u = food.units || {};
    if (u.unidade != null) return { qty: 1, unit: 'unidade' };
    if (u.porcao != null) return { qty: 1, unit: 'porcao' };
    if (food.opts && food.opts.du) return { qty: 1, unit: food.opts.du };
    if (food.opts && food.opts.liq) return { qty: 200, unit: 'ml' };
    return { qty: 100, unit: 'g' };
  }

  function portionText(qty, unit) {
    return `${fmtQty(qty)} ${E.unitLabel(unit, qty)}`;
  }

  function encItems(items) {
    return items.map(i => `${i.foodId}~${round(i.qty, 3)}~${i.unit}`).join(';');
  }

  function itemsPhrase(items) {
    return items.map(it => {
      const f = FOOD_MAP[it.foodId];
      if (!f) return '';
      const more = items.length > 1 ? ` (${fmtKcal(E.gramsForItem(it) / 100 * f.per.kcal)} kcal)` : '';
      return `${portionText(it.qty, it.unit)} de ${f.name}${more}`;
    }).filter(Boolean).join(', ');
  }

  function statLine(label, value, cls = '') {
    return `<div class="stat-line"><span>${label}</span><strong class="${cls}">${value}</strong></div>`;
  }

  function itemsKcal(items) {
    let k = 0; (items || []).forEach(it => { const f = FOOD_MAP[it.foodId]; if (f) k += E.gramsForItem(it) / 100 * f.per.kcal; }); return k;
  }

  function noFoodHint(rest) {
    const clean = String(rest || '').trim();
    return clean ? ` Não reconheci “${esc(clean.slice(0, 60))}” no banco de alimentos.` : '';
  }

  // -------------------------------------------------------------------------
  // 1. Ajuda / saudação / desfazer
  // -------------------------------------------------------------------------
  function helpReply() {
    return {
      html: `<strong>Oi! Eu sou a Nutri.</strong> Leio seu diário e resolvo várias coisas por aqui mesmo, sem internet:<ul>
        <li><strong>Resumos:</strong> “resumo de hoje”, “como está minha semana?”, “resumo do mês”</li>
        <li><strong>Metas:</strong> “o que falta para bater a meta?”</li>
        <li><strong>Sugestões:</strong> “sugestões com fibras”, “lanche leve com proteína”, “ideias para o jantar”</li>
        <li><strong>Diário:</strong> “adiciona 2 ovos e 1 banana”, “remove o pão”, “troca o arroz por batata”</li>
        <li><strong>Ajustes:</strong> “dobra o frango”, “meia porção de arroz”, “aumenta 20% o arroz”, “muda o arroz para 200 g”, “ajusta o dia para 1800 kcal”</li>
        <li><strong>Simulações:</strong> “e se eu adicionar 100 g de feijão?”</li>
        <li><strong>Curiosidades:</strong> “quanto de proteína tem a banana?”, “densidade de hoje”, “meu catálogo”</li>
      </ul>Use os atalhos abaixo do campo ou escreva do seu jeito.`,
      actions: [
        { label: 'Resumo de hoje', cmd: 'ask|Resumo de hoje', icon: 'chart' },
        { label: 'O que falta na meta?', cmd: 'ask|O que falta para bater a meta?', icon: 'sparkles' }
      ]
    };
  }

  function undoReply() {
    const label = OPS.undo();
    if (!label) return { html: 'Não há nenhuma alteração recente para desfazer. Ações de adicionar, remover, ajustar, trocar e repetir podem ser desfeitas.' };
    return { html: `<strong>Desfeito!</strong> Voltei o diário para antes de: ${esc(label)}.` };
  }

  // -------------------------------------------------------------------------
  // 2. Simulações ("e se eu adicionar...")
  // -------------------------------------------------------------------------
  const SWAP_VERB = /^(trocasse|trocar|troco|substituir|substituisse)$/;
  const REM_VERB = /^(tirar|tira|remover|remove|retirar|retira)$/;

  function parseSim(q) {
    if (!/^(e se|se |quanto fica|como fica|o que acontece|o que muda|qual o impacto|qual impacto|simul)/.test(q)) return null;
    let rest = q.replace(/^(?:e se|se|quanto fica(?: se)?|como fica(?: se)?|o que acontece(?: se)?|o que muda(?: se)?|qual (?:o )?impacto(?: se)?|simul\w*)\s*/, '').trim();
    rest = rest.replace(/^(?:eu|a gente|voce)\s+/, '').trim();
    let verb = null;
    const vm = rest.match(/^(adicionar|adiciona|add|comer|comesse|incluir|incluo|tomar|beber|tirar|remover|retirar|trocasse|trocar|troco|substituir|substituisse)\b\s*(.*)$/);
    if (vm) { verb = vm[1]; rest = vm[2]; }
    if (!rest) return null;
    if (SWAP_VERB.test(verb || '')) return { kind: 'swap', verb, rest, q };
    const items = E.parseMealText(rest);
    if (!items.items.length) return null;
    return { kind: REM_VERB.test(verb || '') ? 'rem' : 'add', verb, rest, q, items: items.items, unknown: items.unknown };
  }

  // Interpreta "troca X por Y" (usado na simulação e na troca real)
  function parseSwap(q, rawSoft) {
    const soft = rawSoft || q;
    const m = soft.match(/\b(?:por|no lugar de)\b/);
    if (!m) return null;
    const idx = m.index;
    const left = q.slice(0, idx);
    const right = q.slice(idx + m[0].length);
    const lf = findAllFoods(left);
    const rf = findAllFoods(right);
    if (!lf.length || !rf.length) return null;
    const from = FOOD_MAP[lf[0].foodId], to = FOOD_MAP[rf[0].foodId];
    if (!from || !to) return null;
    const explicitLeft = /\d|meia|meio|uma? |dois|duas|tres/.test(left.replace(/^.*\b(troca\w*|substitui\w*|no lugar de)\b/, ' '));
    const explicitRight = /\d|meia|meio|uma? |dois|duas|tres/.test(right);
    return { from, to, left, right, explicitLeft, explicitRight };
  }

  function swapTargets(sw, date) {
    // item de origem (do diário ou da esquerda explícita)
    const found = OPS.findItem(date, sw.from.id, null);
    let fromQty = 1, fromUnit = defaultPortion(sw.from).unit, fromGrams = null, fromItems = null;
    if (found) {
      fromQty = found.item.qty; fromUnit = found.item.unit; fromGrams = E.gramsForItem(found.item);
      fromItems = [{ foodId: sw.from.id, qty: fromQty, unit: fromUnit }];
    } else if (sw.explicitLeft) {
      const p = E.parseMealText(sw.left).items.find(it => it.foodId === sw.from.id) || E.parseMealText(sw.left).items[0];
      if (p) { fromQty = p.qty; fromUnit = p.unit; fromGrams = E.gramsForItem(p); fromItems = [p]; }
    } else {
      const dp = defaultPortion(sw.from);
      fromQty = dp.qty; fromUnit = dp.unit; fromGrams = E.gramsForItem({ foodId: sw.from.id, qty: fromQty, unit: fromUnit });
      fromItems = [{ foodId: sw.from.id, qty: fromQty, unit: fromUnit }];
    }
    // destino
    let target;
    if (sw.explicitRight) {
      const parsed = E.parseMealText(sw.right).items[0];
      target = parsed ? { qty: parsed.qty, unit: parsed.unit } : defaultPortion(sw.to);
    } else if (sw.to.opts && sw.to.opts.liq) {
      target = { qty: round(Math.max(5, fromGrams / ((sw.to.opts && sw.to.opts.d) || 1)), 0), unit: 'ml' };
    } else {
      const g = Math.max(5, round((fromGrams || 100) / 5) * 5);
      target = { qty: g, unit: 'g' };
      // se o alimento destino só tem unidade caseira e não é compacto, usa porção padrão
      const dp = defaultPortion(sw.to);
      if (dp.unit === 'unidade' && g > 250) target = dp;
    }
    return { found, fromItem: { foodId: sw.from.id, qty: fromQty, unit: fromUnit }, fromItems, target };
  }

  function simGrid(nt, d) {
    const deltaTxt = (v, fmt, eps) => Math.abs(v) < eps ? 'sem diferença' : `${v > 0 ? '+' : '−'}${fmt(Math.abs(v))}`;
    const gramsTxt = v => Math.abs(v) < 0.5 ? 'sem diferença' : `${v > 0 ? '+' : '−'}${fmtGrams(Math.abs(v))} g`;
    const cells = [
      ['Calorias', `${fmtKcal(nt.kcal)} kcal`, deltaTxt(d.kcal, fmtKcal, 0.5) + (Math.abs(d.kcal) >= 0.5 ? ' kcal' : '')],
      ['Proteína', `${fmt1(nt.p)} g`, deltaTxt(d.p, fmt1, 0.05) + (Math.abs(d.p) >= 0.05 ? ' g' : '')],
      ['Carboidratos', `${fmt1(nt.c)} g`, deltaTxt(d.c, fmt1, 0.05) + (Math.abs(d.c) >= 0.05 ? ' g' : '')],
      ['Gordura', `${fmt1(nt.f)} g`, deltaTxt(d.f, fmt1, 0.05) + (Math.abs(d.f) >= 0.05 ? ' g' : '')],
      ['Fibras', `${fmt1(nt.fib)} g`, deltaTxt(d.fib, fmt1, 0.05) + (Math.abs(d.fib) >= 0.05 ? ' g' : '')],
      ['Peso da comida', `${fmtGrams(nt.grams)} g`, gramsTxt(d.grams)]
    ];
    return `<div class="sim-grid">${cells.map(c => `<div class="sim-cell"><span>${c[0]}</span><strong>${c[1]}</strong><small>${c[2]}</small></div>`).join('')}</div>`;
  }

  function newTotals(base, d) {
    const nt = {};
    ['grams', ...MACRO_KEYS].forEach(k => { nt[k] = Math.max(0, (base[k] || 0) + (d[k] || 0)); });
    nt.density = nt.grams > 0 ? (nt.kcal / nt.grams) * 100 : 0;
    return nt;
  }

  function fullDelta(a, b) {
    const d = {};
    ['grams', ...MACRO_KEYS].forEach(k => { d[k] = (a[k] || 0) - (b[k] || 0); });
    return d;
  }

  function negDelta(d) {
    const out = {};
    ['grams', ...MACRO_KEYS].forEach(k => { out[k] = -(d[k] || 0); });
    return out;
  }

  function dayItems(date) {
    return E.dayMeals(S, date).flatMap(m => m.items.map(it => ({ meal: m, item: it })));
  }

  function goalNote(nt, goals, sign) {
    const diff = nt.kcal - goals.kcal;
    if (sign > 0 && diff > goals.kcal * 0.1) return `<div class="note-warn">${N.icon('info')}<span>Com isso o dia vai a <strong>${fmtKcal(nt.kcal)} kcal</strong>, cerca de ${fmtKcal(diff)} kcal (${fmtNum(Math.round((nt.kcal / Math.max(1, goals.kcal) - 1) * 100))}%) acima da meta de ${fmtKcal(goals.kcal)} kcal. Vale dosar o restante.</span></div>`;
    if (diff <= 0) return `<p style="margin-top:7px;font-size:11px;color:var(--muted);font-weight:600">Depois disso ainda restariam <strong style="color:var(--accent-strong)">${fmtKcal(-diff)} kcal</strong> para a meta de ${fmtKcal(goals.kcal)} kcal.</p>`;
    return `<p style="margin-top:7px;font-size:11px;color:var(--muted);font-weight:600">Ficaria ${fmtKcal(diff)} kcal acima da meta de ${fmtKcal(goals.kcal)} kcal (dentro da margem de 10%).</p>`;
  }

  function simReply(sim) {
    const date = today(), goals = S.goals, base = E.dayTotals(S, date);
    if (sim.kind === 'swap') {
      const sw = parseSwap(sim.q);
      if (!sw) return { html: 'Para simular uma troca, diga os dois alimentos: <em>“e se eu trocar o arroz por batata?”</em>' };
      if (sw.from.id === sw.to.id) return { html: 'Os dois alimentos são iguais — o resultado não mudaria nada. 🙂' };
      const tg = swapTargets(sw, date);
      const fromT = E.nutrientsForItems(tg.fromItems);
      const toT = E.nutrientsForItems([{ foodId: sw.to.id, qty: tg.target.qty, unit: tg.target.unit }]);
      const d = fullDelta(toT, fromT);
      const nt = newTotals(base, d);
      const swapCmd = `swap|${date}|${sw.from.id}~${sw.to.id}~${tg.target.qty}~${tg.target.unit}`;
      return {
        html: `<strong>Simulação de troca</strong> (sem alterar o diário):<div class="suggest-food"><span class="sf-emoji">${N.icon('undo')}</span><span class="sf-copy"><strong>Sai: ${esc(sw.from.name)}</strong><span>${esc(portionText(tg.fromItem.qty, tg.fromItem.unit))} · ${fmtKcal(fromT.kcal)} kcal</span></span></div>
          <div class="suggest-food"><span class="sf-emoji">${N.icon('leaf')}</span><span class="sf-copy"><strong>Entra: ${esc(sw.to.name)}</strong><span>${esc(portionText(tg.target.qty, tg.target.unit))} · ${fmtKcal(toT.kcal)} kcal</span></span></div>
          ${simGrid(nt, d)}${goalNote(nt, goals, d.kcal >= 0 ? 1 : 0)}${tg.found ? '' : `<p style="margin-top:6px;font-size:10.5px;color:var(--muted)">Obs.: ${esc(sw.from.name)} não está no diário de hoje; usei a porção indicada como referência.</p>`}`,
        actions: [{ label: `Trocar no diário`, cmd: swapCmd, icon: 'undo' }]
      };
    }
    const sign = sim.kind === 'rem' ? -1 : 1;
    let items = sim.items, positive, d, nt, cmd, act, extra = '';
    if (sim.kind === 'rem') {
      const day = dayItems(date);
      const targets = [];
      const missing = [];
      sim.items.forEach(it => {
        const hit = day.find(x => x.item.foodId === it.foodId);
        if (hit) { if (!targets.some(x => x.foodId === hit.item.foodId)) targets.push({ foodId: hit.item.foodId, qty: hit.item.qty, unit: hit.item.unit }); }
        else missing.push(it.foodId);
      });
      if (!targets.length) {
        const list = day.length
          ? `<span class="md-h">O que está no diário hoje</span><ul>${day.map(x => `<li>${esc(x.meal.name)} — ${esc(portionText(x.item.qty, x.item.unit))} de ${esc(FOOD_MAP[x.item.foodId].name)}</li>`).join('')}</ul>`
          : '<p style="margin-top:6px">Você ainda não registrou nada hoje.</p>';
        return { html: `<strong>Não encontrei ${esc(itemsPhrase(sim.items))} no diário de hoje</strong> para simular a remoção.${list}`, actions: day.length ? [{ label: 'Resumo de hoje', cmd: 'ask|Resumo de hoje', icon: 'chart' }] : [] };
      }
      items = targets;
      positive = E.nutrientsForItems(items);
      d = negDelta(positive);
      nt = newTotals(base, d);
      cmd = `simrem|${date}|${items.map(i => i.foodId).join(';')}`;
      if (missing.length) extra = `<p style="margin-top:6px;font-size:10.5px;color:var(--muted)">Obs.: ${esc(missing.map(id => FOOD_MAP[id] ? FOOD_MAP[id].name : id).join(', '))} não está no diário de hoje e ficou de fora.</p>`;
    } else {
      positive = E.nutrientsForItems(items);
      d = positive;
      nt = newTotals(base, d);
      cmd = `simadd|${date}|${encItems(items)}`;
    }
    act = sim.kind === 'rem'
      ? [{ label: 'Remover do dia', cmd, icon: 'trash', tone: 'undo' }]
      : [{ label: 'Adicionar ao dia', cmd, icon: 'plus' }];
    return {
      html: `<strong>${sim.kind === 'rem' ? 'Simulação: tirar do dia' : 'Simulação: adicionar ao dia'}</strong> (o diário ainda não mudou).<div class="suggest-food"><span class="sf-emoji">${N.icon(sim.kind === 'rem' ? 'undo' : 'bowl')}</span><span class="sf-copy"><strong>${sim.kind === 'rem' ? 'Sairia' : 'Entraria'}: ${esc(itemsPhrase(items))}</strong><span>${fmtGrams(positive.grams)} g · ${fmtKcal(positive.kcal)} kcal</span></span><span class="sf-kcal">${sim.kind === 'rem' ? '−' : '+'}${fmtKcal(positive.kcal)}</span></div>
        ${simGrid(nt, d)}
        ${base.kcal > 0 ? '' : `<p style="margin-top:7px;font-size:10.5px;color:var(--muted)">Você ainda não tinha registros hoje; a conta parte de zero.</p>`}
        ${goalNote(nt, goals, sign)}
        ${extra}
        ${sim.unknown && sim.unknown.length ? `<div class="note-warn">${N.icon('info')}<span>Não reconheci: ${esc(sim.unknown.join(', '))}</span></div>` : ''}`,
      actions: act
    };
  }


  // -------------------------------------------------------------------------
  // 3. Resumos e metas
  // -------------------------------------------------------------------------
  function linesToHtml(text) {
    const lines = String(text || '').split('\n').filter(l => l.trim());
    const out = [];
    let list = null;
    const close = () => { if (list) { out.push(`<ul>${list.join('')}</ul>`); list = null; } };
    lines.forEach((ln, i) => {
      if (i === 0) { close(); out.push(`<span class="md-h">${esc(ln)}</span>`); return; }
      if (ln.startsWith('- ')) { if (!list) list = []; list.push(`<li>${esc(ln.slice(2))}</li>`); return; }
      close();
      out.push(`<p>${esc(ln)}</p>`);
    });
    close();
    return out.join('');
  }

  function periodReply(mode, offset = 0) {
    const text = E.summaryPlainText(S, mode, offset);
    return {
      html: linesToHtml(text),
      actions: [{ label: mode === 'week' ? 'Ver resumo do mês' : 'Ver resumo da semana', cmd: mode === 'week' ? 'ask|Resumo do mês' : 'ask|Resumo da semana', icon: 'chart' }]
    };
  }

  function daySummaryReply() {
    const date = today(), t = E.dayTotals(S, date), g = S.goals, meals = E.dayMeals(S, date);
    if (!meals.length) {
      return {
        html: `<strong>Ainda não há nada registrado hoje.</strong> Quando quiser, escreva no Diário algo como <em>“2 ovos, 1 pão francês e 200 ml de café com leite”</em>, ou me peça: <em>“adiciona 1 banana e 30 g de aveia”</em>.`,
        actions: [{ label: 'Registrar refeição', cmd: `openmeal|${date}`, icon: 'plus' }]
      };
    }
    const kp = g.kcal > 0 ? (t.kcal / g.kcal) * 100 : 0;
    const pc = (v, goal) => goal > 0 ? Math.round((v / goal) * 100) : 0;
    const lines = [
      statLine('Calorias', `${fmtKcal(t.kcal)} de ${fmtKcal(g.kcal)} kcal (${Math.round(kp)}%)`, kp > 110 ? 'warn' : kp >= 90 ? 'good' : ''),
      statLine('Proteína', `${fmt1(t.p)} g · ${pc(t.p, g.p)}% da meta`, pc(t.p, g.p) >= 90 ? 'good' : pc(t.p, g.p) < 60 ? 'warn' : ''),
      statLine('Carboidratos', `${fmt1(t.c)} g · ${pc(t.c, g.c)}% da meta`),
      statLine('Gordura', `${fmt1(t.f)} g · ${pc(t.f, g.f)}% da meta`),
      statLine('Fibras', `${fmt1(t.fib)} g · ${pc(t.fib, g.fib)}% da meta`, pc(t.fib, g.fib) >= 90 ? 'good' : ''),
      statLine('Peso e densidade', `${fmtGrams(t.grams)} g · ${fmtKcal(t.density)} kcal/100 g`)
    ];
    const mealList = meals.map(m => `<li>${esc(m.name)} (${esc(m.time)}) — ${fmtKcal(E.mealTotals(m).kcal)} kcal</li>`).join('');
    const rem = g.kcal - t.kcal;
    return {
      html: `<strong>Resumo de hoje</strong>${lines.join('')}<span class="md-h">Refeições</span><ul>${mealList}</ul><p style="margin-top:6px">${rem >= 0 ? `Restam <strong>${fmtKcal(rem)} kcal</strong> para a meta.` : `Você passou <strong>${fmtKcal(-rem)} kcal</strong> da meta hoje.`}</p>`,
      actions: [{ label: 'O que falta na meta?', cmd: 'ask|O que falta para bater a meta?', icon: 'sparkles' }]
    };
  }

  function remainingReply() {
    const date = today(), t = E.dayTotals(S, date), g = S.goals;
    const rows = [];
    const line = (label, val, goal, unit, digits = 1) => {
      const rem = goal - val;
      const pct = goal > 0 ? Math.round((val / goal) * 100) : 0;
      const fmtV = v => digits === 0 ? fmtKcal(v) : fmt1(v);
      rows.push(statLine(label, rem >= 0 ? `faltam ${fmtV(rem)} ${unit} (${pct}% da meta)` : `passou ${fmtV(-rem)} ${unit} (${pct}%)`, rem < -goal * 0.1 ? 'warn' : rem <= 0 ? 'good' : ''));
    };
    line('Calorias', t.kcal, g.kcal, 'kcal', 0);
    line('Proteína', t.p, g.p, 'g');
    line('Carboidratos', t.c, g.c, 'g');
    line('Gordura', t.f, g.f, 'g');
    line('Fibras', t.fib, g.fib, 'g');
    const low = MICROS.filter(m => !m.limit && m.key !== 'fib').map(m => ({ m, pct: (t[m.key] / m.goal) * 100 })).filter(x => x.pct < 60).sort((a, b) => a.pct - b.pct).slice(0, 3);
    const microHtml = low.length ? `<span class="md-h">Micronutrientes que mais pedem atenção</span><ul>${low.map(x => `<li>${esc(x.m.label)}: ${fmtMg(t[x.m.key] || 0, x.m.unit)} de ${fmtMg(x.m.goal, x.m.unit)} (${fmtNum(Math.round(x.pct))}%) — fontes: ${esc(x.m.tip)}</li>`).join('')}</ul>` : '';
    const overSodium = t.na > 2300 ? `<div class="note-warn">${N.icon('info')}<span>Sódio em ${fmtNum(Math.round(t.na))} mg, acima da referência de 2.300 mg. Cuidado com embutidos, molhos e temperos prontos.</span></div>` : '';
    return {
      html: `<strong>${t.meals ? 'O que falta para bater a meta de hoje' : 'Suas metas de hoje (nada registrado ainda)'}</strong>${rows.join('')}${microHtml}${overSodium}${t.meals ? '' : '<p style="margin-top:6px">Assim que você registrar refeições, eu atualizo quanto falta de cada coisa.</p>'}`,
      actions: [{ label: 'Sugestões para o que falta', cmd: 'ask|Sugestões para o que falta na meta', icon: 'leaf' }, { label: 'Resumo de hoje', cmd: 'ask|Resumo de hoje', icon: 'chart' }]
    };
  }

  // -------------------------------------------------------------------------
  // 4. Densidade, catálogo, troca e ajustes
  // -------------------------------------------------------------------------
  function densityReply() {
    const t = E.dayTotals(S, today());
    if (!t.grams) return { html: `Ainda não dá para calcular a densidade porque não há refeições hoje. A densidade é kcal por 100 g: alimentos <strong>leves</strong> (frutas, vegetais, caldos) têm menos de 100 kcal/100 g e dão mais volume; <strong>densos</strong> (castanhas, óleos, doces, queijos) passam de 250 kcal/100 g.` };
    const info = E.densityInfo(t.density);
    const todayDate = N.TODAY();
    const items = E.dayMeals(S, todayDate).flatMap(m => m.items).map(it => {
      const f = FOOD_MAP[it.foodId], g = E.gramsForItem(it);
      return f ? { name: f.name, g, kcal: g / 100 * f.per.kcal, dens: f.per.kcal } : null;
    }).filter(Boolean).sort((a, b) => b.kcal - a.kcal).slice(0, 4);
    return {
      html: `<strong>Densidade calórica de hoje</strong>${statLine('Média do que você comeu', `${fmtKcal(t.density)} kcal/100 g · ${info.label}`, info.cls === 'high' ? 'warn' : 'good')}${statLine('Peso total de comida', `${fmtGrams(t.grams)} g`)}<p style="margin-top:6px">${esc(info.note)}</p><span class="md-h">O que mais pesou nas calorias</span><ul>${items.map(i => `<li>${esc(i.name)}: ${fmtGrams(i.g)} g · ${fmtKcal(i.kcal)} kcal · ${fmtKcal(i.dens)} kcal/100 g</li>`).join('')}</ul>`,
      actions: [{ label: 'Sugestões leves', cmd: 'ask|Sugestões de lanche leve', icon: 'leaf' }]
    };
  }

  function catalogReply() {
    if (!S.catalog.length) {
      return { html: 'Seu catálogo ainda está vazio. Registre uma refeição no Diário com a opção <strong>“Guardar no catálogo”</strong> ativada (ou abra uma refeição e toque em “Salvar no catálogo”). Aí eu posso repetir por aqui: <em>“repete o almoço do catálogo”</em>.' };
    }
    const list = S.catalog.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 6);
    const html = `<strong>Seu catálogo</strong> (${S.catalog.length} ${S.catalog.length === 1 ? 'refeição' : 'refeições'})<ul>${list.map(c => { const t = E.nutrientsForItems(c.items); return `<li>${esc(c.name)} — ${fmtKcal(t.kcal)} kcal · P ${fmt1(t.p)} g · C ${fmt1(t.c)} g · G ${fmt1(t.f)} g</li>`; }).join('')}</ul><p style="margin-top:6px">Toque em “Registrar” para adicionar uma delas ao dia de hoje.</p>`;
    const actions = list.slice(0, 4).map(c => ({ label: `Registrar ${c.name.length > 24 ? c.name.slice(0, 22) + '…' : c.name}`, cmd: `repeat|${today()}|${c.id}`, icon: 'plus' }));
    return { html, actions };
  }

  function swapLiveReply(sw) {
    const date = today();
    if (sw.from.id === sw.to.id) return { html: 'Os dois alimentos são iguais — nada a trocar. 🙂' };
    const tg = swapTargets(sw, date);
    if (!tg.found) return { html: `Não encontrei <strong>${esc(sw.from.name)}</strong> no diário de hoje para trocar. Se quiser só simular, pergunte: <em>“e se eu trocar ${esc(sw.from.name.toLowerCase())} por ${esc(sw.to.name.toLowerCase())}?”</em>` };
    const before = E.dayTotals(S, date);
    const r = OPS.swapItem(date, sw.from.id, sw.to.id, tg.target.qty, tg.target.unit, { undoLabel: 'Troca pela Nutri' });
    if (!r) return { html: 'Não consegui fazer a troca.' };
    const after = E.dayTotals(S, date);
    const diff = after.kcal - before.kcal;
    return {
      html: `<strong>Trocado!</strong> ${esc(tg.fromItem.qty ? portionText(tg.fromItem.qty, tg.fromItem.unit) : '')} de ${esc(sw.from.name)} saiu e entrou ${esc(portionText(r.item.qty, r.item.unit))} de ${esc(sw.to.name)}.<div style="margin-top:6px">${statLine('Calorias do dia', `${fmtKcal(before.kcal)} → ${fmtKcal(after.kcal)} kcal (${diff >= 0 ? '+' : '−'}${fmtKcal(Math.abs(diff))})`)}${statLine('Proteína', `${fmt1(before.p)} → ${fmt1(after.p)} g`)}${statLine('Carboidratos', `${fmt1(before.c)} → ${fmt1(after.c)} g`)}${statLine('Gordura', `${fmt1(before.f)} → ${fmt1(after.f)} g`)}${statLine('Fibras', `${fmt1(before.fib)} → ${fmt1(after.fib)} g`)}</div>`,
      actions: [{ label: 'Desfazer', cmd: 'undo', icon: 'undo', tone: 'undo' }]
    };
  }

  function scaleReply(date, factor, mealId, label) {
    const meals = S.meals[date] || [];
    const before = mealId ? E.mealTotals(meals.find(m => m.id === mealId) || { items: [] }) : E.dayTotals(S, date);
    if (!(before.kcal > 0)) return { html: 'Não há nada registrado para ajustar.' };
    const r = OPS.scaleItems(date, factor, mealId, label);
    if (!r) return { html: 'Não consegui ajustar as porções.' };
    const afterItems = mealId ? ((S.meals[date] || []).find(m => m.id === mealId) || { items: [] }).items : (S.meals[date] || []).flatMap(m => m.items);
    return {
      html: `<strong>Porções ajustadas!</strong> ${mealId ? 'A refeição' : 'O dia'} foi de ${fmtKcal(r.before.kcal)} kcal para <em>${fmtKcal(r.after.kcal)} kcal</em> (fator ${fmtNum(r.factor, 2)}×).<div style="margin-top:6px">${afterItems.slice(0, 7).map(it => statLine(esc(FOOD_MAP[it.foodId].name), `${fmtQty(it.qty)} ${esc(E.unitLabel(it.unit, it.qty))}`)).join('')}${afterItems.length > 7 ? `<p style="font-size:10.5px;color:var(--muted)">e mais ${afterItems.length - 7} itens…</p>` : ''}</div>`,
      actions: [{ label: 'Desfazer', cmd: 'undo', icon: 'undo', tone: 'undo' }]
    };
  }

  function handleScaleKcal(q) {
    if (!/\b(ajust\w*|deix\w*|defin\w*|coloc\w*|mud\w*|alter\w*|reduz\w*|aument\w*|corta\w*|limita\w*)\b/.test(q)) return null;
    if (!/\b(dia|tudo|total|hoje|refeicao|almoco|jantar|cafe|lanche|manha|tarde|noite)\b/.test(q)) return null;
    const km = q.match(/(\d+(?:[.,]\d+)?)\s*(?:kcal|calorias?)\b/);
    if (!km) return null;
    const target = Number(km[1].replace(',', '.'));
    if (!(target >= 50)) return { html: 'Informe uma meta em calorias a partir de 50 kcal, por exemplo: <em>“ajusta o dia para 1800 kcal”</em>.' };
    const date = today();
    const slotWords = [['cafe', 'cafe'], ['almoco', 'almoco'], ['jantar', 'jantar'], ['lanche', 'lanche']];
    let scopeWord = null;
    for (const [w, slot] of slotWords) if (new RegExp(`\\b${w}\\b`).test(q)) { scopeWord = slot; break; }
    const wholeDay = /\b(dia|tudo|total|hoje)\b/.test(q) && !/\b(refeicao|almoco|jantar|cafe|lanche)\b/.test(q);
    if (wholeDay) return scaleReply(date, target / Math.max(1, E.dayTotals(S, date).kcal), null, 'Ajuste do dia para meta de kcal');
    if (!scopeWord) return null;
    const meals = S.meals[date] || [];
    const meal = meals.find(m => E.slotKeyFromName(m.name) === scopeWord) || meals.find(m => norm(m.name).includes(scopeWord));
    if (!meal) return { html: `Não encontrei uma refeição de <strong>${esc(E.SLOT_NAMES[scopeWord])}</strong> hoje para ajustar. Registre-a primeiro ou use <em>“ajusta o dia para ${fmtKcal(target)} kcal”</em>.` };
    return scaleReply(date, target / Math.max(0.01, E.mealTotals(meal).kcal), meal.id, 'Ajuste de refeição para kcal');
  }

  function findTodayItem(foodId) { return OPS.findItem(today(), foodId, null); }

  function handlePercent(rawSoft, q) {
    const pm = rawSoft.match(/\b(aument\w*|acrescent\w*|diminu\w*|reduz\w*|cort\w*)\b.*?(\d+(?:[.,]\d+)?)\s*%/);
    if (!pm) return null;
    const pct = Number(pm[2].replace(',', '.'));
    if (!(pct > 0) || pct > 500) return null;
    const up = /^(aument|acrescent)/.test(pm[1]);
    const factor = up ? 1 + pct / 100 : 1 - pct / 100;
    if (!(factor > 0)) return null;
    const date = today();
    const foods = findAllFoods(q);
    const verb = up ? 'aumentar' : 'diminuir';
    if (foods.length) {
      const food = FOOD_MAP[foods[0].foodId];
      const found = findTodayItem(food.id);
      if (!found) return { html: `Não encontrei <strong>${esc(food.name)}</strong> no diário de hoje. Para ${verb} o dia inteiro em ${pct}%, diga: <em>“${up ? 'aumenta' : 'diminui'} ${pct}% o dia”</em>.` };
      const before = { qty: found.item.qty, unit: found.item.unit };
      const newQty = round(before.qty * factor, 2);
      const r = OPS.setItem(date, food.id, newQty, before.unit, { undoLabel: `${up ? 'Aumentar' : 'Diminuir'} ${pct}% ${food.name}` });
      if (!r) return { html: 'Não consegui ajustar essa porção.' };
      return {
        html: `<strong>Pronto!</strong> ${esc(food.name)} foi de ${fmtQty(before.qty)} para <em>${fmtQty(r.item.qty)} ${esc(E.unitLabel(r.item.unit, r.item.qty))}</em> (${up ? '+' : '−'}${fmtNum(pct)}%).<div style="margin-top:6px">${CLI.dayLine(date)}</div>`,
        actions: [{ label: 'Desfazer', cmd: 'undo', icon: 'undo', tone: 'undo' }]
      };
    }
    return scaleReply(date, factor, null, `${up ? 'Aumentar' : 'Diminuir'} ${pct}% o dia`);
  }

  function handleMultiplier(q) {
    const dm = q.match(/\b(dobra\w*|duplica\w*|triplica\w*)\b/);
    const hm = /\b(pela metade|a metade|metade|meia porcao)\b/.test(q);
    if (!dm && !hm) return null;
    if (hm && /\b(adicion\w*|comi|comer|inclu\w*|tomar|beber)\b/.test(q)) return null;
    if (!dm && !/\b(reduz\w*|diminu\w*|cort\w*|deixa\w*|meia|metade)\b/.test(q)) return null;
    const factor = dm ? (/^triplica/.test(dm[1]) ? 3 : 2) : 0.5;
    const date = today();
    const foods = findAllFoods(q);
    if (foods.length) {
      const food = FOOD_MAP[foods[0].foodId];
      const found = findTodayItem(food.id);
      if (!found) return { html: `Não encontrei <strong>${esc(food.name)}</strong> no diário de hoje para ajustar a porção. Se quiser adicionar, diga: <em>“adiciona ${esc(food.name.toLowerCase())}”</em>.` };
      const before = { qty: found.item.qty, unit: found.item.unit };
      const r = OPS.setItem(date, food.id, round(before.qty * factor, 2), before.unit, { undoLabel: `${factor > 1 ? 'Multiplicar' : 'Reduzir'} ${food.name}` });
      if (!r) return { html: 'Não consegui ajustar essa porção.' };
      return {
        html: `<strong>${factor > 1 ? 'Multiplicado' : 'Reduzido'}!</strong> ${esc(food.name)} foi de ${fmtQty(before.qty)} para <em>${fmtQty(r.item.qty)} ${esc(E.unitLabel(r.item.unit, r.item.qty))}</em>.<div style="margin-top:6px">${CLI.dayLine(date)}</div>`,
        actions: [{ label: 'Desfazer', cmd: 'undo', icon: 'undo', tone: 'undo' }]
      };
    }
    return scaleReply(date, factor, null, factor > 1 ? 'Multiplicar porções do dia' : 'Reduzir porções do dia pela metade');
  }

  function handleSetQty(q) {
    if (!/\bpara\b/.test(q)) return null;
    if (!/\b(muda\w*|altera\w*|ajust\w*|define\w*|defin\w*|coloc\w*|corrig\w*|deixa\w*|passa\w*|aumenta\w*|aumente\w*|diminui\w*|diminua\w*|reduz\w*|sobe\w*|suba\w*|baixa\w*|mude\w*|altere\w*|corrija\w*|ajuste\w*)\b/.test(q)) return null;
    if (/\b(kcal|calorias?|dia|refeicao|refeicoes|jantar|almoco|cafe|lanche)\b/.test(q.replace(/^.*\bpara\b/, ''))) return null;
    const afterRaw = q.replace(/^.*\bpara\b/, '').trim();
    const nm = afterRaw.match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/);
    if (!nm) return null;
    const qty = Number(nm[1].replace(',', '.'));
    if (!(qty > 0)) return null;
    const foods = findAllFoods(q);
    if (!foods.length) return null;
    const date = today();
    const food = FOOD_MAP[foods[0].foodId];
    const found = findTodayItem(food.id);
    if (!found) return { html: `Não encontrei <strong>${esc(food.name)}</strong> no diário de hoje. Para adicionar, diga: <em>“adiciona ${fmtQty(qty)} ${esc(E.unitLabel((E.findUnit(nm[2]) || {}).unit || 'g', qty))} de ${esc(food.name.toLowerCase())}”</em>.` };
    const unitInfo = E.findUnit(nm[2]);
    const unit = unitInfo ? unitInfo.unit : found.item.unit;
    const before = { qty: found.item.qty, unit: found.item.unit };
    const r = OPS.setItem(date, food.id, qty, unit, { undoLabel: `Ajustar porção de ${food.name}` });
    if (!r) return { html: 'Não consegui ajustar essa porção.' };
    if (unitInfo && !E.unitOptionsFor(food, unit).includes(unit)) {
      // unidade não usual para o alimento: ainda é aceita pelo conversor genérico
    }
    return {
      html: `<strong>Porção atualizada!</strong> ${esc(food.name)} foi de ${fmtQty(before.qty)} ${esc(E.unitLabel(before.unit, before.qty))} para <em>${fmtQty(r.item.qty)} ${esc(E.unitLabel(r.item.unit, r.item.qty))}</em>.<div style="margin-top:6px">${CLI.dayLine(date)}</div>`,
      actions: [{ label: 'Desfazer', cmd: 'undo', icon: 'undo', tone: 'undo' }]
    };
  }

  function handleAdd(q) {
    const t = q.trim();
    // Perguntas e pedidos de opinião não podem virar lançamento no diário.
    if (/^(posso|pode|devo|sera|seria|qual|quais|como|o que|quanto|quantas|quando|onde|por que|porque|vale|e possivel|eh possivel|faz mal|tem como)\b/.test(t)
      && !/^pode\s+(?:me\s+)?(adicionar|adiciona|incluir|inclui|registrar|registra|anotar|anota|colocar|coloca)\b/.test(t)) return null;
    if (/\b(me ajuda|me ajude|me explica|dica|dicas|sugest\w*|ideia\w*|vale a pena|faz mal|e saudavel|eh saudavel|devo|posso)\b/.test(t)) return null;
    const am = t.match(/^(?:(?:oi|ola|nutri|por favor|pode|quero|vou|preciso|gostaria de|me|eu|hoje)[, ]+)*(adicionar|adiciona|add|incluir|inclui|comer|comi|tomar|tomei|beber|bebi|jantar|jantei|almocar|almochei|lanchar|lanchei|registrar|registra|anotar|anota|anote|coloquei|colocar|coloca|bota|bote|poe|manda|mandar)\b(.*)$/);
    if (!am) return null;
    const verb = am[1], rest = am[2];
    // Verbos no infinitivo ("comer", "tomar"...) só como pedido explícito: "quero comer 2 ovos".
    if (/^(comer|tomar|beber|jantar|almocar|lanchar)$/.test(verb)
      && !/\b(quero|vou|preciso|gostaria de|pode)\s+(?:me\s+)?(comer|tomar|beber|jantar|almocar|lanchar)\b/.test(t)) return null;
    if (!rest.trim()) return null;
    const parsed = E.parseMealText(rest);
    if (!parsed.items.length) return null;
    const date = today();
    let slot = E.defaultSlotKey(new Date().getHours());
    if (/^almoc/.test(verb)) slot = 'almoco';
    else if (/^jant/.test(verb)) slot = 'jantar';
    else if (/^lanch/.test(verb)) slot = 'lanche';
    else if (/\b(cafe da manha|no cafe)\b/.test(q)) slot = 'cafe';
    else if (/\b(no almoco|almoco)\b/.test(q) && /\b(adicion\w*|inclu\w*|comi|registr\w*)\b/.test(q)) slot = 'almoco';
    else if (/\b(no jantar|jantar)\b/.test(q) && /\b(adicion\w*|inclu\w*|comi|registr\w*)\b/.test(q)) slot = 'jantar';
    const meal = OPS.addItems(date, parsed.items, { mergeSlot: true, slot, undoLabel: 'Adicionar pela Nutri' });
    if (!meal) return null;
    const actions = [{ label: 'Desfazer', cmd: 'undo', icon: 'undo', tone: 'undo' }];
    if (parsed.unknown.length && N.online) {
      actions.unshift({ label: 'Buscar na internet', cmd: `online|${encodeURIComponent(parsed.unknown[0].slice(0, 80))}|${date}`, icon: 'search' });
    }
    return {
      html: `<strong>Anotado!</strong> Adicionei ${esc(itemsPhrase(parsed.items))} em <em>${esc(meal.name)}</em>.${parsed.unknown.length ? `<div class="note-warn">${N.icon('info')}<span>Não reconheci: ${esc(parsed.unknown.join(', '))}. Tente usar outro nome, adicione manualmente pelo Diário ou busque na internet.</span></div>` : ''}<div style="margin-top:6px">${CLI.dayLine(date)}</div>`,
      actions
    };
  }

  function handleRemove(q) {
    // Perguntas de orientação ("como remover gordura...") não executam remoção.
    if (/^(como|por que|porque|qual|quais|o que|posso|devo|sera|vale|e possivel|eh possivel|tem como)\b/.test(q)) return null;
    const rm = q.match(/^(?:(?:por favor|pode|quero|vou|preciso|me)[, ]+)*(remover|remove|tirar|tira|apagar|apaga|excluir|exclui|retirar|retira)\b(.*)$/);
    if (!rm) return null;
    const rest = rm[2], date = today();
    if (/\b(ultima|ultimo|essa|esta)\b.*\b(refeicao|lanche|jantar|almoco|cafe)\b/.test(rest) || /\b(refeicao|lanche|jantar|almoco|cafe)\b.*\b(ultima|ultimo|anterior)\b/.test(rest)) {
      const meal = OPS.removeLastMeal(date);
      if (!meal) return { html: 'Não há refeição registrada hoje para remover.' };
      return { html: `<strong>Removido!</strong> Tirei a refeição <em>${esc(meal.name)}</em> (${fmtKcal(E.mealTotals(meal).kcal)} kcal).<div style="margin-top:6px">${CLI.dayLine(date)}</div>`, actions: [{ label: 'Desfazer', cmd: 'undo', icon: 'undo', tone: 'undo' }] };
    }
    const foods = findAllFoods(rest);
    if (!foods.length) return null;
    for (const f of foods) {
      const food = FOOD_MAP[f.foodId];
      const r = OPS.removeItem(date, food.id, { undoLabel: `Remover ${food.name}` });
      if (r) {
        return {
          html: `<strong>Removido!</strong> Tirei ${fmtQty(r.removed.qty)} ${esc(E.unitLabel(r.removed.unit, r.removed.qty))} de ${esc(food.name)} de <em>${esc(r.meal.name)}</em>.${r.meal.items.length ? '' : ' A refeição ficou vazia e também saiu.'}<div style="margin-top:6px">${CLI.dayLine(date)}</div>`,
          actions: [{ label: 'Desfazer', cmd: 'undo', icon: 'undo', tone: 'undo' }]
        };
      }
    }
    const food = FOOD_MAP[foods[0].foodId];
    return { html: `Não encontrei <strong>${esc(food.name)}</strong> no diário de hoje. Veja o que está registrado:${CLI.dayLine(date)}` };
  }

  // -------------------------------------------------------------------------
  // 5. Info de alimento e sugestões
  // -------------------------------------------------------------------------
  function foodInfoReply(foodId, askedKeys) {
    const f = FOOD_MAP[foodId];
    const per = f.per;
    const dp = defaultPortion(f);
    const grams = E.gramsForItem({ foodId, qty: dp.qty, unit: dp.unit });
    const k = grams / 100;
    const today = N.TODAY();
    const found = OPS.findItem(today, foodId, null);
    const item = found ? found.item : { foodId, qty: dp.qty, unit: dp.unit };
    const fmtVal = (key, v) => key === 'kcal' ? `${fmtKcal(v)} kcal`
      : key === 'p' || key === 'fib' ? `${fmt1(v)} g`
      : fmtMg(v, MICRO_MAP[key] ? MICRO_MAP[key].unit : 'mg');
    const labelOf = key => key === 'kcal' ? 'Calorias' : key === 'p' ? 'Proteína' : key === 'fib' ? 'Fibras'
      : MICRO_MAP[key] ? MICRO_MAP[key].label : key;
    const asked = (askedKeys || []).filter(key => key === 'kcal' || key === 'p' || key === 'fib' || MICRO_MAP[key]);
    const askedHtml = asked.length
      ? `<span class="md-h">${asked.length === 1 ? 'O que você perguntou' : 'O que você perguntou'} — ${esc(portionText(dp.qty, dp.unit))}</span>${asked.map(key => statLine(`${labelOf(key)} · por 100 g`, `${fmtVal(key, per[key] || 0)} · <strong>${fmtVal(key, (per[key] || 0) * k)}</strong> na porção`)).join('')}`
      : '';
    return {
      html: `<strong>${esc(f.name)}</strong> <span style="font-weight:600;color:var(--muted);font-size:11px">(${esc(f.cat)})</span>
        ${askedHtml}
        <span class="md-h">Por 100 g</span>${statLine('Calorias', `${fmtKcal(per.kcal)} kcal`)}${statLine('Proteína · Carboidratos · Gordura', `${fmt1(per.p)} g · ${fmt1(per.c)} g · ${fmt1(per.f)} g`)}${statLine('Fibras', `${fmt1(per.fib)} g`)}${statLine('Cálcio · Ferro · Magnésio', `${fmtMg(per.ca, 'mg')} · ${fmtMg(per.fe, 'mg')} · ${fmtMg(per.mg, 'mg')}`)}${statLine('Potássio · Zinco · Sódio', `${fmtMg(per.k, 'mg')} · ${fmtMg(per.zn, 'mg')} · ${fmtMg(per.na, 'mg')}`)}${statLine('Vitamina C · Vitamina A', `${fmtMg(per.vc, 'mg')} · ${fmtMg(per.va, 'mcg')}`)}
        <span class="md-h">Porção padrão</span><p>${esc(portionText(dp.qty, dp.unit))} ≈ ${fmtGrams(grams)} g · <strong>${fmtKcal(grams / 100 * per.kcal)} kcal</strong> · P ${fmt1(k * per.p)} g · C ${fmt1(k * per.c)} g · G ${fmt1(k * per.f)} g · fibras ${fmt1(k * per.fib)} g</p>
        <p style="margin-top:6px;font-size:10.5px;color:var(--muted)">Valores aproximados por 100 g (ou 100 ml), baseados em tabelas de composição.${found ? ` No diário de hoje constam ${esc(portionText(item.qty, item.unit))}.` : ''}</p>`,
      actions: [
        { label: `Adicionar ${dp.unit === 'unidade' ? '1 unidade' : portionText(dp.qty, dp.unit)}`, cmd: `add|${today}|${encItems([{ foodId: f.id, qty: dp.qty, unit: dp.unit }])}`, icon: 'plus' },
        { label: 'Simular no dia', cmd: `ask|E se eu adicionar ${portionText(dp.qty, dp.unit)} de ${f.name.toLowerCase()}?`, icon: 'flame' }
      ]
    };
  }

  function detectNutrients(q) {
    const defs = [
      ['vc', /\b(vitamina c|vit c|vitamina c)\b/g],
      ['va', /\b(vitamina a|vit a)\b/g],
      ['p', /\b(proteinas?|proteic[oa]s?)\b/g],
      ['fib', /\b(fibras?)\b/g],
      ['fe', /\b(ferro)\b/g],
      ['ca', /\b(calcio)\b/g],
      ['mg', /\b(magnesio)\b/g],
      ['k', /\b(potassio)\b/g],
      ['zn', /\b(zinco)\b/g],
      ['na', /\b(sodio)\b/g],
      ['kcal', /\b(calorias?|energia)\b/g]
    ];
    const found = [];
    for (const [key, re] of defs) {
      re.lastIndex = 0;
      const m = re.exec(q);
      if (m) found.push({ key, at: m.index });
    }
    return found.sort((a, b) => a.at - b.at).map(x => x.key).filter((v, i, a) => a.indexOf(v) === i);
  }

  const NUT_REF = { p: 25, fib: 6, fe: 3, ca: 250, mg: 70, k: 500, zn: 3, vc: 45, va: 350 };
  const NUT_UNIT = { p: 'g', fib: 'g', fe: 'mg', ca: 'mg', mg: 'mg', k: 'mg', zn: 'mg', vc: 'mg', va: 'mcg' };

  function suggestionsReply(q, keys) {
    const date = today(), t = E.dayTotals(S, date), g = S.goals;
    const fromGaps = !keys.length;
    if (fromGaps) {
      const gaps = [];
      if (g.p > 0 && t.p < g.p * 0.75) gaps.push({ key: 'p', pct: (t.p / g.p) * 100 });
      if (t.fib < Math.max(20, g.fib) * 0.7) gaps.push({ key: 'fib', pct: (t.fib / Math.max(20, g.fib)) * 100 });
      MICROS.filter(m => !m.limit && m.key !== 'fib').forEach(m => { const pct = (t[m.key] / m.goal) * 100; if (pct < 65) gaps.push({ key: m.key, pct }); });
      gaps.sort((a, b) => a.pct - b.pct);
      gaps.slice(0, 2).forEach(x => keys.push(x.key));
      if (!keys.length) keys.push('p', 'fib');
    }
    const lowCal = /\b(leve|leves|poucas calorias|pouco caloric\w*|baixa caloria|low|snack|light|pouco pesad\w*)\b/.test(q);
    const doce = /\b(doce|doces|sobremesa|guloseima|besteira)\b/.test(q);
    const wantLanche = /\b(lanche|snack|belisc\w*)\b/.test(q);

    let pool = FOODS.filter(f => {
      if (f.cat === 'Temperos e molhos') return false;
      if (f.per.kcal < 8) return false;
      if (doce) return f.cat === 'Doces e lanches';
      if (f.cat === 'Doces e lanches') return false;
      if (lowCal && f.per.kcal > 140) return false;
      if (f.per.kcal > 430) return false;
      if (keys.includes('na')) return f.per.na <= 160 && f.per.p >= 3;
      return true;
    });
    if (wantLanche && !doce) pool = pool.filter(f => ['Frutas', 'Laticínios', 'Proteínas', 'Grãos e carboidratos', 'Gorduras'].includes(f.cat));
    if (!pool.length) pool = FOODS.filter(f => f.cat !== 'Temperos e molhos' && f.per.kcal <= 430);

    const score = f => {
      if (keys.includes('na')) return (f.per.p / 10) - (f.per.na / 100);
      const parts = keys.map(k => k === 'kcal' ? f.per.kcal / 150 : (f.per[k] || 0) / NUT_REF[k]);
      return parts.reduce((s, v) => s + v, 0) + (parts.length > 1 ? 2 * Math.min(...parts) : 0);
    };
    const ranked = pool.map(f => ({ f, s: score(f) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
    const picks = [];
    const cats = {};
    for (const x of ranked) {
      if (picks.length >= 3) break;
      if (picks.some(p => p.f.id === x.f.id)) continue;
      if ((cats[x.f.cat] || 0) >= 2) continue;
      picks.push(x); cats[x.f.cat] = (cats[x.f.cat] || 0) + 1;
    }

    const introParts = keys.map(k => k === 'kcal'
      ? `energia (${fmtKcal(t.kcal)} de ${fmtKcal(g.kcal)} kcal hoje)`
      : k === 'p' ? `proteína (${fmt1(t.p)} de ${fmtNum(g.p)} g hoje)`
      : k === 'fib' ? `fibras (${fmt1(t.fib)} de ${Math.max(20, g.fib)} g hoje)`
      : `${MICRO_MAP[k].label} (${fmtNum(Math.round((t[k] / MICRO_MAP[k].goal) * 100))}% da referência hoje)`);
    const intro = `<strong>${doce ? 'Opções doces' : lowCal ? 'Opções leves' : 'Sugestões'} com ${keys.map(k => k === 'p' ? 'proteína' : k === 'fib' ? 'fibras' : k === 'kcal' ? 'energia' : MICRO_MAP[k].label).join(' e ')}</strong><p style="margin-top:4px;font-size:11px;color:var(--muted);font-weight:600">${fromGaps ? 'Pelo seu dia, esses são os pontos que mais pedem atenção: ' : 'Referência do seu dia: '}${esc(introParts.join('; '))}.${lowCal ? ' Filtrei opções com até 140 kcal/100 g.' : doce ? ' Filtrei doces e lanches — vale apreciar com calma e doar a porção.' : ''}</p>`;

    if (!picks.length) return { html: intro + '<p style="margin-top:6px">Não achei bons candidatos com esses filtros. Tente pedir sem “leve” ou pergunte por outro nutriente.</p>' };

    const blocks = picks.map(({ f }) => {
      const dp = defaultPortion(f);
      const grams = E.gramsForItem({ foodId: f.id, qty: dp.qty, unit: dp.unit });
      const k = grams / 100;
      const kcal = k * f.per.kcal;
      const contrib = keys.map(key => {
        if (key === 'kcal') return `${fmtKcal(kcal)} kcal`;
        const val = k * (f.per[key] || 0);
        const pct = Math.round((val / (key === 'p' ? g.p : key === 'fib' ? Math.max(20, g.fib) : MICRO_MAP[key].goal)) * 100);
        return `${MICRO_MAP[key] ? MICRO_MAP[key].label : E.NUTRIENT_LABELS[key]} ${key === 'p' || key === 'fib' ? fmt1(val) + ' g' : fmtMg(val, NUT_UNIT[key])} (${pct}% da meta)`;
      }).join(' · ');
      return `<div class="suggest-food"><span class="sf-emoji">${N.icon(f.cat === 'Frutas' || f.cat === 'Vegetais' ? 'leaf' : f.cat === 'Proteínas' ? 'flame' : f.cat === 'Laticínios' ? 'drop' : 'seed')}</span><span class="sf-copy"><strong>${esc(f.name)}</strong><span>${esc(portionText(dp.qty, dp.unit))} · ${fmtGrams(grams)} g · ${esc(contrib)}</span></span><span class="sf-kcal">${fmtKcal(kcal)} kcal</span></div>`;
    }).join('');

    const actions = picks.map(({ f }) => {
      const dp = defaultPortion(f);
      const short = f.name.length > 22 ? f.name.slice(0, 20) + '…' : f.name;
      return { label: `Adicionar ${short}`, cmd: `add|${date}|${encItems([{ foodId: f.id, qty: dp.qty, unit: dp.unit }])}`, icon: 'plus' };
    });

    return {
      html: intro + blocks + (doce ? `<p style="margin:5px 0 0;font-size:10.5px;color:var(--muted)">Valores aproximados. Doces e ultraprocessados não são “proibidos”: o que importa é a frequência e a porção.</p>` : ''),
      actions
    };
  }

  // -------------------------------------------------------------------------
  // 6. Corpo: composição estimada, gasto, metas e fotos
  // -------------------------------------------------------------------------
  function bodyOpenAction(label = 'Abrir Corpo') {
    return { label, cmd: 'openbody', icon: 'body' };
  }

  function bodyPhotoNote(asksPhotos) {
    const ai = S.settings.ai || {};
    const cloudOn = !!(ai.enabled && ai.apiKey);
    if (!asksPhotos) return '';
    return `<div class="note-warn">${N.icon('camera')}<span>${cloudOn
      ? 'Sobre as fotos: só consigo analisar uma imagem quando ela vem anexada nesta conversa (botão de câmera). As fotos guardadas na aba Corpo não são enviadas sozinhas. Mesmo assim, a estimativa por fita métrica continua sendo mais confiável que a leitura visual.'
      : 'Sobre as fotos: no modo local eu não analiso imagens. A estimativa abaixo usa suas medidas e seu perfil. Para leitura visual, ative a IA na nuvem em Ajustes e anexe a foto pela câmera.'}</span></div>`;
  }

  function bodyOnboarding() {
    return {
      html: `<strong>Ainda não tenho seus dados corporais.</strong> Para estimar seu percentual de gordura, calcular seu gasto diário e sugerir calorias para o seu objetivo, preencha peso, altura, sexo e medidas (cintura, pescoço${S.body && S.body.profile && S.body.profile.sex === 'f' ? ' e quadril' : ''}) na aba <em>Corpo</em>. Você também pode guardar fotos de frente, lado e costas — elas ficam só neste aparelho e não são enviadas automaticamente.`,
      actions: [bodyOpenAction('Fazer meu primeiro check-in'), { label: 'Completar perfil', cmd: 'openprofile', icon: 'sliders' }]
    };
  }

  function bodyBfReply(a, asksPhotos) {
    if (!a.bf) {
      const miss = a.missBf.length ? a.missBf : ['peso', 'altura e medidas'];
      return {
        html: `<strong>Ainda não consigo estimar seu percentual de gordura.</strong> Faltam: <em>${esc(miss.join(', '))}</em>.<p style="margin-top:6px">A estimativa por fita métrica usa a fórmula US Navy: cintura e pescoço (homens) ou cintura, quadril e pescoço (mulheres), além de altura e sexo. Sem isso, dá para usar IMC, idade e sexo como reserva — mas é menos precisa.</p>${bodyPhotoNote(asksPhotos)}`,
        actions: [bodyOpenAction('Completar medidas')]
      };
    }
    const value = Math.round(a.bf.value);
    const parts = [
      statLine('Estimativa por medidas', `≈ ${value}% · faixa ${a.bf.min}–${a.bf.max}%`, 'good'),
      statLine('Método', a.bf.method === 'navy' ? 'fórmula US Navy (fita métrica)' : 'IMC, idade e sexo (menos precisa)')
    ];
    if (a.deur != null && a.bf.method === 'navy') parts.push(statLine('Conferência por IMC/idade', `≈ ${Math.round(a.deur)}%`));
    if (a.bmi) parts.push(statLine('IMC', `${fmtNum(a.bmi, 1)} · ${a.bmiInfo ? a.bmiInfo.label : ''}`));
    if (a.fatMass && a.leanMass) parts.push(statLine('Massa gorda / magra (estimadas)', `${fmtNum(a.fatMass, 1)} kg / ${fmtNum(a.leanMass, 1)} kg`));
    if (a.whtr) parts.push(statLine('Cintura / altura', `${fmtNum(a.whtr, 2)} · ${a.whtrInfo ? a.whtrInfo.label : ''}`));
    const caveat = '<p style="margin-top:6px;font-size:11px;color:var(--muted)">Fórmulas de fita têm erro típico de ±3–4 pontos percentuais. Não é diagnóstico; para precisão, procure avaliação profissional (bioimpedância, dobras ou DEXA).</p>';
    return {
      html: `<strong>Estimativa de gordura corporal</strong>${parts.join('')}${caveat}${bodyPhotoNote(asksPhotos)}`,
      actions: [bodyOpenAction(), { label: 'Calorias para reduzir gordura', cmd: 'ask|Quantas calorias para reduzir gordura?', icon: 'flame' }]
    };
  }

  function bodyPlanReply(a) {
    if (!a.plan) {
      const miss = a.missPlan.length ? a.missPlan : ['peso e perfil'];
      return {
        html: `<strong>Ainda não consigo calcular sua meta de calorias.</strong> Faltam: <em>${esc(miss.join(', '))}</em>.<p style="margin-top:6px">Com peso, altura, sexo, idade e rotina de atividade eu estimo a taxa metabólica e o gasto diário; aí calculo um déficit seguro para reduzir gordura.</p>`,
        actions: [bodyOpenAction('Completar dados')]
      };
    }
    const p = a.plan;
    const B = window.NUTRE_BODY;
    const g = B.goalOf(p.goal);
    const pace = p.goal === 'cut'
      ? `Déficit de ~${fmtKcal(Math.abs(p.delta))} kcal/dia, ritmo aproximado de ${fmtNum(p.kgWeek, 2)} kg/semana.`
      : p.goal === 'gain' ? `Superávit de ~${fmtKcal(p.delta)} kcal/dia, ritmo aproximado de ${fmtNum(p.kgWeek, 2)} kg/semana.`
      : 'Manutenção do peso atual.';
    const rows = [
      statLine('Gasto diário estimado (TDEE)', `${fmtKcal(a.tdee)} kcal`),
      statLine('Metabolismo basal estimado (TMB)', `${fmtKcal(a.bmr)} kcal`),
      statLine('Meta sugerida', `${fmtKcal(p.kcal)} kcal/dia`, 'good'),
      statLine('Proteína · Carboidratos · Gordura', `${fmtNum(p.protein)} g · ${fmtNum(p.carbs)} g · ${fmtNum(p.fat)} g`),
      statLine('Fibras', `${fmtNum(p.fiber)} g`)
    ];
    let timeline = '';
    if (a.timeline) {
      timeline = `<p style="margin-top:6px">Para chegar a <strong>${fmtNum(a.timeline.targetBf)}% de gordura</strong> (≈ ${fmtNum(a.timeline.targetWeight, 1)} kg), cerca de <strong>${Math.max(1, Math.round(a.timeline.weeks))} semanas</strong> nesse ritmo.</p>`;
    }
    const warns = a.warnings.slice(0, 2).map(w => `<div class="note-warn">${N.icon('info')}<span>${esc(w)}</span></div>`).join('');
    const apply = `applygoal|${p.kcal}|${p.protein}|${p.carbs}|${p.fat}|${p.fiber}|${g.label}`;
    return {
      html: `<strong>Calorias para ${esc(g.verb)}</strong>${rows.join('')}<p style="margin-top:6px">${esc(pace)}</p>${timeline}${warns}${bodyPhotoNote(false)}<p style="margin-top:6px;font-size:11px;color:var(--muted)">Contas aproximadas: 1 kg de gordura ≈ 7.700 kcal; déficit limitado a 25% do gasto e piso de ${fmtKcal(p.floor)} kcal/dia. Não é prescrição — se tiver condição de saúde, procure um profissional.</p>`,
      actions: [
        { label: 'Aplicar como meta', cmd: apply, icon: 'check' },
        bodyOpenAction('Ver plano completo')
      ]
    };
  }

  function bodyWeightReply(a) {
    if (!a.entries.length || !a.weight) {
      return {
        html: `<strong>Ainda não há peso registrado.</strong> Faça um check-in na aba <em>Corpo</em> com peso e medidas. Com dois ou mais check-ins eu mostro a tendência e o ritmo de mudança.`,
        actions: [bodyOpenAction('Registrar peso')]
      };
    }
    const rows = [statLine('Peso mais recente', `${fmtNum(a.weight, 1)} kg` + (a.weightInfo ? ` · ${N.E.shortDate(N.E.parseDateKey(a.weightInfo.date))}` : ''))];
    if (a.bmi) rows.push(statLine('IMC', `${fmtNum(a.bmi, 1)} · ${a.bmiInfo ? a.bmiInfo.label : ''}`));
    if (a.bf) rows.push(statLine('% de gordura estimado', `${Math.round(a.bf.value)}% (faixa ${a.bf.min}–${a.bf.max}%)`));
    if (a.trend && a.trend.points > 1) {
      const d = a.trend.delta;
      rows.push(statLine('Variação desde o 1º check-in', `${d > 0 ? '+' : d < 0 ? '−' : ''}${fmtNum(Math.abs(d), 1)} kg em ${a.trend.days} dias`));
      rows.push(statLine('Check-ins', `${a.trend.points} registros`));
    }
    return {
      html: `<strong>Como está seu peso</strong>${rows.join('')}<p style="margin-top:6px;font-size:11px;color:var(--muted)">Peso varia com hidratação, sal e horário; olhe a tendência de 2–4 semanas, não um dia isolado.</p>`,
      actions: [bodyOpenAction(), { label: 'Calorias para meu objetivo', cmd: 'ask|Quantas calorias para reduzir gordura?', icon: 'flame' }]
    };
  }

  function bodyMissingReply(a, asksPhotos) {
    const miss = [];
    const add = list => list.forEach(x => { if (!miss.includes(x)) miss.push(x); });
    add(a.missBf); add(a.missPlan);
    if (!miss.length) {
      const bfTxt = a.bf ? `≈ ${Math.round(a.bf.value)}% (faixa ${a.bf.min}–${a.bf.max}%)` : '—';
      const planTxt = a.plan ? `${fmtKcal(a.plan.kcal)} kcal/dia` : '—';
      return {
        html: `<strong>Não falta nada para as estimativas!</strong> Já consigo estimar seu percentual de gordura (${bfTxt}) e sua meta sugerida (${planTxt}) com os dados atuais. O que ajuda a deixar mais confiável é atualizar peso e medidas a cada 2–4 semanas, sempre do mesmo jeito.${bodyPhotoNote(asksPhotos)}`,
        actions: [bodyOpenAction(), { label: 'Calorias para meu objetivo', cmd: 'ask|Quantas calorias para reduzir gordura?', icon: 'flame' }]
      };
    }
    return {
      html: `<strong>O que falta para completar sua estimativa</strong><ul><li>Para o percentual de gordura: ${esc(a.missBf.join(', ') || 'nada — já consigo estimar')}.</li><li>Para a meta de calorias: ${esc(a.missPlan.join(', ') || 'nada — já consigo calcular')}.</li></ul><p style="margin-top:6px">A medição de cintura deve ser na altura do umbigo (ou na menor circunferência), sem prender a fita; pescoço na base, sem apertar. Meça em jejum, sempre no mesmo horário, para comparar melhor.</p>${bodyPhotoNote(true)}`,
      actions: [bodyOpenAction('Completar dados')]
    };
  }

  function bodyApplyReply(a) {
    if (!a.plan) return bodyPlanReply(a);
    const p = a.plan;
    const B = window.NUTRE_BODY;
    const label = B.goalOf(p.goal).label;
    S.goals = { kcal: p.kcal, p: p.protein, c: p.carbs, f: p.fat, fib: p.fiber };
    return {
      html: `<strong>Metas aplicadas!</strong> Sua meta diária agora é <em>${fmtKcal(p.kcal)} kcal</em>, com ${fmtNum(p.protein)} g de proteína, ${fmtNum(p.carbs)} g de carboidratos, ${fmtNum(p.fat)} g de gordura e ${fmtNum(p.fiber)} g de fibras (${esc(label)}).<p style="margin-top:6px">O diário e os resumos já usam esses valores. Você pode ajustar em Ajustes a qualquer momento.</p>`,
      actions: [bodyOpenAction('Ver aba Corpo'), { label: 'Resumo de hoje', cmd: 'ask|Resumo de hoje', icon: 'chart' }]
    };
  }

  function bodyReply(q) {
    const B = window.NUTRE_BODY;
    if (!B || !S.body) return null;
    // Perguntas explicativas/abertas ("como reduzir...", "o que é massa magra?") não são consultas de dados.
    if (/^(o que (e|sao|significa)|qual (a )?diferenca|me explica|explique|como funciona)\b/.test(q)
      && !/\b(meu|minha|meus|minhas)\b/.test(q)) return null;
    if (/^(como|de que forma|o que (eu )?(posso|devo) fazer)\b/.test(q)
      && /\b(reduzir|diminuir|perder|ganhar|manter|melhorar|controlar|escolher|emagrecer)\b/.test(q)) return null;
    const a = B.analyze(S.body);
    const asksPhotos = /\b(foto|fotos|imagem|imagens|aparencia|aparento|visual)\b/.test(q);
    const bfIntent = /\b(percentual|porcentagem)\b[^.]*\b(gordura|corporal)\b|\bgordura corporal\b|\bpercentual corporal\b|\bmassa magra\b|\bmassa gorda\b|\bcomposicao corporal\b/.test(q);
    const calorieIntent = /\b(quant[ao]s? calorias?|calorias? diarias?|deficit|superavit|kcal diarias?)\b/.test(q);
    const planIntent = (calorieIntent && /\b(gordura|emagrec|perder|reduzir|diminuir|ganhar massa|objetivo|minha meta|meu corpo)\b/.test(q))
      || /\bdeficit calorico\b|\bcalorias? para (reduzir|perder|emagrec|diminuir|ganhar)\b/.test(q);
    const weightIntent = /\b(meu peso|peso corporal|quanto (eu )?peso|evolucao do peso|historico de peso|balanca|meu imc|indice de massa corporal)\b/.test(q);
    const metaIntent = /\b(tmb|tdee|metabolismo basal|gasto diario|gasto calorico|calorias diarias|taxa metabolica)\b/.test(q);
    const measureIntent = /\b(medidas corporais|minhas medidas|medidas do corpo|cintura|quadril|pescoco|circunferencia)\b/.test(q);
    const missingIntent = /\b(o que falta|faltam|preciso (informar|de)|para calcular|calcular meu)\b/.test(q) && (bfIntent || planIntent || weightIntent || metaIntent || measureIntent);
    const applyIntent = /\b(aplica\w*|aplicar|adot\w*|usar|colocar|definir)\b/.test(q) && /\b(meta|objetivo|calorias|kcal)\b/.test(q) && /\b(sugerid|corporal|corpo|gordura|calorias|kcal|plano)\b/.test(q);
    const foodMention = findAllFoods(q).length > 0;

    const relevant = bfIntent || planIntent || weightIntent || metaIntent || measureIntent || applyIntent;
    if (!relevant) return null;
    if (foodMention && !bfIntent && !weightIntent && !metaIntent) return null;

    if (missingIntent) return bodyMissingReply(a, asksPhotos);
    if (applyIntent) return bodyApplyReply(a);
    if (planIntent && (calorieIntent || !bfIntent)) return bodyPlanReply(a);
    if (bfIntent || (asksPhotos && measureIntent)) return bodyBfReply(a, asksPhotos);
    if (planIntent || metaIntent) return bodyPlanReply(a);
    if (weightIntent) return bodyWeightReply(a);
    if (measureIntent) return bodyBfReply(a, asksPhotos);
    if (!a.entries.length && !a.height) return bodyOnboarding();
    return bodyPlanReply(a);
  }

  // -------------------------------------------------------------------------
  // Roteamento com IA na nuvem: comandos e consultas de dados ficam locais;
  // perguntas abertas, pedidos de opinião e conselhos vão para a IA.
  // -------------------------------------------------------------------------
  function prefersCloud(q, raw) {
    const t = String(q || '').trim();
    if (!t) return false;
    const rawStr = String(raw || '');
    const words = t.split(/\s+/).filter(Boolean);
    const hasQ = /\?\s*$/.test(rawStr);

    // Cumprimentos e pedidos de ajuda curtos continuam locais.
    if (words.length <= 6) {
      if (/^(oi+|ola|hey|eai|e ai|opa|salve|bom dia|boa tarde|boa noite|tudo bem|tudo bom|boa|hello|hi)(?:[ ,]+(tudo bem|tudo bom|por favor|nutri))*$/.test(t)) return false;
      if (/^(ajuda|help|socorro|comandos|menu|o que voce (faz|pode fazer)|como (voce )?funciona|quais (sao )?suas funcoes|pode me ajudar|preciso de ajuda|me ajuda)$/.test(t)) return false;
    }

    // Comandos explícitos do app têm prioridade mesmo digitados com "?".
    const imperative = /^(?:(?:oi|ola|nutri|por favor|pode|quero|vou|preciso|gostaria de|me|eu|hoje)[, ]+)*(desfaz|desfazer|desfaca|undo|volta atras|anula|anular|cancela|cancelar|adicionar|adiciona|add|incluir|inclui|comi|tomei|bebi|jantei|almochei|lanchei|registrar|registra|anotar|anota|anote|coloquei|colocar|coloca|bota|bote|poe|manda|mandar|comer|tomar|beber|jantar|almocar|lanchar|remover|remove|tirar|tira|apagar|apaga|excluir|exclui|retirar|retira)\b/;
    if (imperative.test(t)) {
      if (!hasQ && !/^(posso|devo|qual|quais|como|o que|quanto|quantas|por que|porque|sera|seria|vale|e possivel|eh possivel)\b/.test(t)) return false;
      if (hasQ && /^(?:(?:por favor|pode)[, ]+)?(adiciona|adicionar|remove|remover|tira|tirar|desfaz|desfazer)\b/.test(t)) return false;
    }
    if (/^e se\b/.test(t)) return false;
    if (/^(troca|trocar|substitui|substituir)\b.*\b(por|no lugar de)\b/.test(t) && !hasQ) return false;

    // Consultas diretas de resumos, metas e diário.
    if (/^(resumo|resumos)\b/.test(t) || /\bresumo (de hoje|da semana|do mes|semanal|mensal)\b/.test(t)) return false;
    if (/^(diario de hoje|o que eu comi|quanto eu comi|total de hoje|calorias de hoje|meu dia)\b/.test(t)) return false;
    if (/^(como (esta|estou|foi|andou))\b.*\b(hoje|semana|mes|meu dia|minha semana)\b/.test(t)) return false;
    if (/^(o que falta|quanto falta)\b.*\b(meta|bater|hoje)\b/.test(t)) return false;
    if (/^(densidade|meu catalogo|catalogo|repete|repetir)\b/.test(t)) return false;
    if (/^(ajusta|ajustar|deixa|deixar|muda|mudar|mude|altera|alterar|dobra|dobrar|aumenta|aumentar|diminui|diminuir|reduz|reduzir|meia|metade)\b/.test(t) && !hasQ) return false;

    // Consultas diretas aos dados do corpo/metas.
    const dataWords = /\b(meu|minha|minhas|meus)\b/.test(t) && /\b(percentual|porcentagem|gordura|peso|imc|tmb|tdee|gasto diario|calorias diarias|metabolismo|medidas|meta|plano)\b/.test(t);
    const directStart = /^(qual|quanto|quantas|como (esta|estao)|o que falta|me (diz|diga|mostra)|calcula|estimar|estima)\b/.test(t);
    const adviceVerb = /\b(reduzir|diminuir|perder|ganhar|melhorar|controlar|manter|escolher|dieta|treino|exercicio|alimentacao)\b/.test(t);
    if (directStart && dataWords && !adviceVerb) return false;
    if (/^quant[ao]s? calorias\b/.test(t) && /\b(meu objetivo|minha meta|para (reduzir|diminuir|perder|emagrecer)|minha porcentagem|meu percentual)\b/.test(t)) return false;
    if (/^o que falta\b.*\b(calcular|percentual|gordura|meu plano|minha meta)\b/.test(t)) return false;
    if (/^(aplica|aplicar|usa|usar|adota|adotar|definir)\b.*\b(meta|sugerida|sugestao|plano)\b/.test(t)) return false;

    // Info de alimento e sugestões explícitas.
    if (/^quant[oa]s? de\b.*\b(proteina|proteicas?|carboidrato|gordura|fibras?|calorias?|vitaminas?|ferro|calcio|magnesio|potassio|zinco|sodio)\b.*\b(tem|no|na|em|do|da|desse|dessa)\b/.test(t)) return false;
    if (/^(tabela nutricional|informacoes? nutricionais|detalhes? (do|da|de)|info\w* (do|da|de))\b/.test(t)) return false;
    if (/^(sugest\w*|ideias? (para|de)|me (da|diz|fala|indica|manda|sugere)|o que (eu )?posso (comer|adicionar|incluir)|o que comer|opcoes de|alternativas? (para|de))\b/.test(t)) return false;

    // Perguntas abertas, pedidos de opinião e frases longas de conselho.
    const openQuestion = /^(e possivel|eh possivel|sera|seria|posso|devo|como|por que|porque|qual|quais|o que|quanto tempo|vale a pena|tem como|me explica|me ajuda|me ajude|o que voce acha|o que vc acha|voce acha|recomenda|sugere|explica|fala sobre|me fala)\b/.test(t);
    if (openQuestion || hasQ) return true;
    if (words.length >= 8) return true;
    return false;
  }

  // -------------------------------------------------------------------------
  // Despacho principal
  // -------------------------------------------------------------------------
  function localReply(q, raw) {
    if (!q) return null;
    const soft = softNorm(raw);
    const rawStr = String(raw || '');
    const imperativeQ = /^(?:(?:por favor|pode|quero|vou|preciso)[, ]+)?(?:me[, ]+)?(adiciona|adicionar|remove|remover|tira|tirar|desfaz|desfazer|ajusta|ajustar|deixa|deixar|muda|mudar|dobra|dobrar|aumenta|aumentar|diminui|diminuir|reduz|reduzir|troca|trocar|substitui|substituir)\b/.test(q);
    const ask = !imperativeQ && (/\?\s*$/.test(rawStr) || /^(posso|devo|sera|seria|vale|como|qual|quais|o que|tem como|e possivel|eh possivel|por que|porque)\b/.test(q));

    // Saudação / ajuda (apenas mensagens curtas e claras)
    const greet = /^(oi+|ola|hey|eai|e ai|opa|salve|bom dia|boa tarde|boa noite|tudo bem|tudo bom|boa|hello|hi)(?:[ ,]+(tudo bem|tudo bom|por favor|nutri))*$/;
    const helpExact = /^(ajuda|help|socorro|comandos|menu|o que voce (faz|pode fazer)|como (voce )?funciona|quais (sao )?suas funcoes|pode me ajudar|preciso de ajuda|me ajuda)$/;
    if (greet.test(q) || helpExact.test(q)) return helpReply();

    // Desfazer (somente comando explícito)
    if (!ask && /^(?:(?:por favor|pode)[, ]+)?(desfaz|desfazer|desfaca|undo|volta atras|anula|anular|cancela|cancelar)\b/.test(q) && !/\b(refeicao|alimento|banana|arroz)\b/.test(q)) return undoReply();

    // Corpo: composição, peso, gasto e metas
    const body = bodyReply(q);
    if (body) return body;

    // Simulação
    const sim = parseSim(q);
    if (sim) return simReply(sim);

    // Resumos de período / dia
    if (/\b(resumo|resumos|balanco|fechamento)\b/.test(q) || /\bcomo (esta|estou|foi|ta|andou)\b/.test(q) || q === 'semana' || q === 'mes') {
      if (/\b(semana|semanal)\b/.test(q)) return periodReply('week', /passad/.test(q) ? -1 : 0);
      if (/\b(mes|mensal)\b/.test(q)) return periodReply('month', /passad/.test(q) ? -1 : 0);
      return daySummaryReply();
    }
    if (/\b(o que (eu )?(ja )?comi|quanto (eu )?(ja )?comi|total (de |do )?hoje|calorias (de |do )?hoje|meu dia|diario de hoje)\b/.test(q)) return daySummaryReply();

    // O que falta para a meta
    if (/\b(falta\w*|resta\w*|restam|quanto (?:ainda )?posso|limite|saldo|bater a meta|fechar a meta|ainda posso)\b/.test(q) && !/\b(suger\w*|sugest\w*|ideia\w*)\b/.test(q)) return remainingReply();

    // Densidade
    if (/\b(densidade|denso|densa|densos|densas|muito caloric\w*|pouco caloric\w*|volume|saciedade)\b/.test(q)) return densityReply();

    // Catálogo
    if (/\b(catalogo|favorit\w*|repet\w*|mesma refeicao|refeicoes salvas|salvas? no catalogo)\b/.test(q)) return catalogReply();

    // Troca (executa no diário quando não é simulação nem pergunta)
    if (!ask && /\b(troca\w*|substitui\w*)\b/.test(soft) && (/\bpor\b/.test(soft) || /\bno lugar de\b/.test(soft)) && !/\bquantidade\b/.test(q)) {
      const sw = parseSwap(q, soft);
      if (sw) return swapLiveReply(sw);
    }

    // Ajustes e lançamentos só em comandos afirmativos (perguntas não alteram o diário)
    if (!ask) {
      let r = handleScaleKcal(q);
      if (r) return r;
      r = handlePercent(soft, q);
      if (r) return r;
      r = handleMultiplier(q);
      if (r) return r;
      r = handleSetQty(q);
      if (r) return r;

      // Adicionar / remover
      r = handleAdd(q);
      if (r) return r;
      r = handleRemove(q);
      if (r) return r;
    }

    // Informação de alimento (evita confundir "massa muscular", dietas e conselhos com comida)
    const foods = findAllFoods(q);
    const advice = /\b(dieta|dietas|emagrec\w*|perder gordura|ganhar (?:massa|peso)|ganho de massa|manter (?:a )?massa|massa muscular|massa magra|massa gorda|massa corporal|objetivo|treino|academia|exercicio\w*|me ajuda|me ajude|me explica|explica\w*|recomenda\w*|o que voce acha|o que vc acha|voce acha|faz mal|e saudavel|eh saudavel|vale a pena|melhor|escolh\w*|diferenca|significa)\b/.test(q);
    const foodBlocked = advice || /\b(posso|devo|sera|seria|como|por que|porque|quanto tempo)\b/.test(q);
    const foodQuery = /\b(quanto|quantas|qual|quais|tem|tabela|info\w*|macros?|caloria\w*|proteina\w*|carboidrato\w*|gordura\w*|fibra\w*|detalhe\w*|nutrientes?|engorda)\b/.test(q);
    if (foods.length === 1 && !foodBlocked && foodQuery) return foodInfoReply(foods[0].foodId, detectNutrients(q));
    if (foods.length === 1 && !foodBlocked && q.split(' ').length <= 2 && !/\bmassa\b/.test(q)) return foodInfoReply(foods[0].foodId, detectNutrients(q));

    // Sugestões (orientações explícitas ou consulta curta de nutriente)
    const keys = detectNutrients(q);
    const sugTrigger = /\b(suger\w*|sugest\w*|sugere|ideia\w*|o que (?:eu )?posso (?:comer|adicionar|incluir|jantar|almocar|lanchar)|me (?:da|diz|fala|indica|manda|sugere)\w*|preciso de|preciso comer|fonte\w* de|rico\w* em|ricas? em|opcoes|alternativa\w*|comer o que|o que comer|para o (jantar|almoco|cafe|lanche))\b/.test(q);
    const nutrientAsk = keys.length && !advice && !/\b(posso|devo|sera|seria|como|por que|porque|preciso|quanto tempo)\b/.test(q) && q.split(' ').length <= 5;
    if (!advice && (sugTrigger || nutrientAsk)) return suggestionsReply(q, keys);

    return null;
  }

  N.localReply = localReply;
  N.prefersCloud = prefersCloud;
  N.intents = { findAllFoods, defaultPortion, portionText, encItems, itemsPhrase, suggestionsReply, daySummaryReply };
})();

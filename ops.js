/* ==========================================================================
   Nutre. Na medida certa! — operações do diário (com pilha de desfazer)
   Usado pela interface (actions.js) e pela assistente (assistant.js).
   ========================================================================== */
(() => {
  'use strict';
  const N = window.NUTRE;
  if (!N) return;
  const E = N.E, S = N.state, FOOD_MAP = E.FOOD_MAP;

  const undoStack = [];

  function nowTime(d = new Date()) { return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }

  function pushUndo(label) {
    undoStack.push({ label: label || 'Alteração', meals: JSON.parse(JSON.stringify(S.meals)) });
    if (undoStack.length > 25) undoStack.shift();
  }

  function cleanItems(items) {
    return (items || []).filter(it => it && FOOD_MAP[it.foodId] && Number(it.qty) > 0).map(it => ({
      foodId: it.foodId, qty: E.round(Math.min(100000, Number(it.qty)), 3), unit: String(it.unit || 'g')
    }));
  }

  function addItems(date, items, opts = {}) {
    const clean = cleanItems(items);
    if (!clean.length) return null;
    pushUndo(opts.undoLabel || 'Adicionar alimentos');
    const list = S.meals[date] || (S.meals[date] = []);
    let meal = null;
    if (opts.mealId) meal = list.find(m => m.id === opts.mealId) || null;
    if (!meal && opts.mergeSlot) {
      const slot = opts.slot || E.defaultSlotKey(new Date().getHours());
      meal = list.find(m => E.slotKeyFromName(m.name) === slot) || null;
      if (!meal) {
        meal = { id: N.uid('m'), name: opts.name || E.SLOT_NAMES[slot] || 'Refeição', time: nowTime(), createdAt: Date.now(), photoId: null, items: [] };
        list.push(meal);
      }
    }
    if (!meal) {
      const slot = opts.slot || E.defaultSlotKey(new Date().getHours());
      meal = {
        id: N.uid('m'), name: opts.name || E.SLOT_NAMES[slot] || 'Refeição', time: opts.time || nowTime(),
        createdAt: Date.now(), photoId: null, items: []
      };
      list.push(meal);
    }
    clean.forEach(it => meal.items.push(it));
    N.saveState();
    return meal;
  }

  function replaceMeal(date, mealId, next) {
    const list = S.meals[date] || [];
    const i = list.findIndex(m => m.id === mealId);
    if (i < 0) return null;
    pushUndo('Editar refeição');
    if (next.items && next.items.length) list[i] = Object.assign({}, list[i], next, { items: cleanItems(next.items) });
    else list.splice(i, 1);
    if (!list.length) delete S.meals[date];
    N.saveState();
    return list[i] || null;
  }

  function deleteMeal(date, mealId) {
    const list = S.meals[date] || [];
    const i = list.findIndex(m => m.id === mealId);
    if (i < 0) return null;
    pushUndo('Excluir refeição');
    const [removed] = list.splice(i, 1);
    if (!list.length) delete S.meals[date];
    N.saveState();
    return removed;
  }

  function findItem(date, foodId, mealId) {
    const list = (S.meals[date] || []).slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    for (const meal of list) {
      if (mealId && meal.id !== mealId) continue;
      const idx = meal.items.findIndex(it => it.foodId === foodId);
      if (idx >= 0) return { meal, item: meal.items[idx], index: idx, date };
    }
    return null;
  }

  function removeItem(date, foodId, opts = {}) {
    const found = findItem(date, foodId, opts.mealId);
    if (!found) return null;
    pushUndo(opts.undoLabel || 'Remover alimento');
    const { meal, index } = found;
    const [removed] = meal.items.splice(index, 1);
    const list = S.meals[date] || [];
    if (!meal.items.length) {
      const mi = list.findIndex(m => m.id === meal.id);
      if (mi >= 0) list.splice(mi, 1);
    }
    if (!list.length) delete S.meals[date];
    N.saveState();
    return { removed, meal };
  }

  function setItem(date, foodId, qty, unit, opts = {}) {
    const found = findItem(date, foodId, opts.mealId);
    if (!found) return null;
    const q = E.round(Number(qty), 3);
    if (!(q > 0)) return null;
    pushUndo(opts.undoLabel || 'Ajustar porção');
    const before = { qty: found.item.qty, unit: found.item.unit };
    found.item.qty = Math.min(100000, q);
    if (unit) found.item.unit = unit;
    N.saveState();
    return { meal: found.meal, item: found.item, before };
  }

  function scaleItems(date, factor, mealId, label) {
    if (!(factor > 0) || !Number.isFinite(factor)) return null;
    const list = S.meals[date] || [];
    const targets = mealId ? list.filter(m => m.id === mealId) : list;
    if (!targets.length) return null;
    const before = mealId ? E.mealTotals(targets[0]) : E.dayTotals(S, date);
    if (!(before.kcal > 0)) return null;
    pushUndo(label || 'Ajustar porções');
    targets.forEach(meal => meal.items.forEach(it => {
      it.qty = E.roundPortion(it.qty * factor, it.unit, 0.25);
    }));
    N.saveState();
    const after = mealId ? E.mealTotals(targets[0]) : E.dayTotals(S, date);
    return { before, after, factor };
  }

  function swapItem(date, fromId, toId, qty, unit, opts = {}) {
    if (!FOOD_MAP[toId]) return null;
    const found = findItem(date, fromId, opts.mealId);
    if (!found) return null;
    pushUndo(opts.undoLabel || 'Trocar alimento');
    const before = { qty: found.item.qty, unit: found.item.unit, foodId: found.item.foodId };
    found.item.foodId = toId;
    if (qty != null && Number(qty) > 0) found.item.qty = Math.min(100000, E.round(Number(qty), 3));
    if (unit) found.item.unit = unit;
    N.saveState();
    return { meal: found.meal, item: found.item, before };
  }

  function removeLastMeal(date) {
    const list = S.meals[date] || [];
    if (!list.length) return null;
    const last = list.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];
    return deleteMeal(date, last.id);
  }

  function undo() {
    const snap = undoStack.pop();
    if (!snap) return null;
    S.meals = snap.meals;
    N.saveState();
    return snap.label;
  }

  function resetUndo() { undoStack.length = 0; }

  function addCatalogMeal(date, cat, opts = {}) {
    if (!cat) return null;
    const slot = opts.slot || E.defaultSlotKey(new Date().getHours());
    pushUndo(opts.undoLabel || 'Registrar refeição do catálogo');
    const list = S.meals[date] || (S.meals[date] = []);
    const meal = {
      id: N.uid('m'), name: cat.name, time: nowTime(), createdAt: Date.now(),
      photoId: cat.photoId || null, items: cleanItems(cat.items)
    };
    if (!meal.items.length) { undoStack.pop(); return null; }
    list.push(meal);
    N.saveState();
    return meal;
  }

  N.ops = {
    pushUndo, cleanItems, addItems, replaceMeal, deleteMeal, findItem, removeItem, setItem,
    scaleItems, swapItem, removeLastMeal, undo, resetUndo, addCatalogMeal, nowTime,
    get canUndo() { return undoStack.length > 0; }
  };
})();

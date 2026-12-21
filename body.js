/* ==========================================================================
   Nutre. Na medida certa! — corpo: medidas, composição e metas calóricas
   Cálculos locais e aproximados (Navy, Deurenberg, Katch-McArdle, Mifflin).
   Não são diagnóstico nem prescrição. Depende de engine-core.js para datas.
   ========================================================================== */
(() => {
  'use strict';

  const ACTIVITY = [
    { id: 'sed', label: 'Sedentário', desc: 'trabalho sentado, pouco ou nenhum exercício', factor: 1.2 },
    { id: 'leve', label: 'Leve', desc: 'exercício leve 1–3 dias/semana', factor: 1.375 },
    { id: 'mod', label: 'Moderado', desc: 'exercício moderado 3–5 dias/semana', factor: 1.55 },
    { id: 'int', label: 'Intenso', desc: 'exercício intenso 6–7 dias/semana', factor: 1.725 },
    { id: 'atleta', label: 'Muito intenso', desc: 'treino diário pesado ou trabalho físico', factor: 1.9 }
  ];
  const GOALS = [
    { id: 'cut', label: 'Reduzir gordura', short: 'reduzir gordura', verb: 'reduzir gordura' },
    { id: 'maintain', label: 'Manter peso', short: 'manter', verb: 'manter o peso' },
    { id: 'gain', label: 'Ganhar massa', short: 'ganhar massa', verb: 'ganhar massa' }
  ];
  const RATES = [
    { v: 0.25, label: 'Leve · 0,25 kg/semana' },
    { v: 0.5, label: 'Moderado · 0,5 kg/semana' },
    { v: 0.75, label: 'Firme · 0,75 kg/semana' }
  ];
  const VIEWS = [['front', 'Frente'], ['side', 'Lado'], ['back', 'Costas']];
  const M_KEYS = ['waist', 'hip', 'neck', 'chest', 'arm', 'thigh', 'calf'];

  const pos = v => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const activityOf = id => ACTIVITY.find(a => a.id === id) || ACTIVITY[1];
  const goalOf = id => GOALS.find(g => g.id === id) || GOALS[0];
  const round1 = v => Math.round(v * 10) / 10;

  function parseDate(key) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ''));
    return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : Date.now();
  }
  function dateKey(ms) {
    const d = new Date(ms);
    const p = n => String(n).padStart(2, '0');
    return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
  }
  function addDays(key, days) { return dateKey(parseDate(key) + Math.round(days) * 86400000); }
  function daysBetween(a, b) { return Math.max(0, Math.round((parseDate(b) - parseDate(a)) / 86400000)); }
  function effectiveToday() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function sortedEntries(body) {
    const list = (body && Array.isArray(body.entries)) ? body.entries.slice() : [];
    return list.sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')) || (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0));
  }

  // Último valor informado de um campo (peso ou medida), mesmo que o check-in mais recente não o repita.
  function latestBy(entries, key) {
    for (let i = entries.length - 1; i >= 0; i--) {
      const v = pos(entries[i][key]);
      if (v > 0) return { value: v, date: entries[i].date, entryId: entries[i].id };
    }
    return null;
  }

  function bmiClass(bmi) {
    if (!(bmi > 0)) return null;
    if (bmi < 18.5) return { label: 'abaixo do peso', tone: 'warn', text: 'IMC abaixo de 18,5' };
    if (bmi < 25) return { label: 'faixa saudável', tone: 'good', text: 'IMC entre 18,5 e 24,9' };
    if (bmi < 30) return { label: 'sobrepeso', tone: 'warn', text: 'IMC entre 25 e 29,9' };
    if (bmi < 35) return { label: 'obesidade grau I', tone: 'warn', text: 'IMC entre 30 e 34,9' };
    if (bmi < 40) return { label: 'obesidade grau II', tone: 'warn', text: 'IMC entre 35 e 39,9' };
    return { label: 'obesidade grau III', tone: 'warn', text: 'IMC a partir de 40' };
  }

  function whtrLabel(v) {
    if (!(v > 0)) return null;
    if (v < 0.5) return { label: 'adequada', tone: 'good' };
    if (v < 0.6) return { label: 'atenção', tone: 'warn' };
    return { label: 'elevada', tone: 'warn' };
  }

  // Fórmula US Navy (fita métrica, cm). Homens: cintura e pescoço. Mulheres: + quadril.
  function navyBf(sex, height, waist, neck, hip) {
    if (!(height > 0 && waist > 0 && neck > 0)) return null;
    let raw;
    try {
      if (sex === 'm') {
        const d = waist - neck;
        if (!(d > 0)) return null;
        raw = 495 / (1.0324 - 0.19077 * Math.log10(d) + 0.15456 * Math.log10(height)) - 450;
      } else if (sex === 'f') {
        if (!(hip > 0)) return null;
        const d = waist + hip - neck;
        if (!(d > 0)) return null;
        raw = 495 / (1.29579 - 0.35004 * Math.log10(d) + 0.221 * Math.log10(height)) - 450;
      } else return null;
    } catch (err) { return null; }
    if (!Number.isFinite(raw) || raw <= 2 || raw >= 70) return null;
    return clamp(raw, 2, 68);
  }

  // Deurenberg (IMC, idade e sexo): menos precisa, usada como conferência ou reserva.
  function deurenbergBf(bmi, age, sex) {
    if (!(bmi > 0 && age > 0) || (sex !== 'm' && sex !== 'f')) return null;
    const raw = 1.2 * bmi + 0.23 * age - 10.8 * (sex === 'm' ? 1 : 0) - 5.4;
    if (!Number.isFinite(raw) || raw <= 2 || raw >= 70) return null;
    return clamp(raw, 2, 68);
  }

  /**
   * analyze(body, opts) → leitura completa do corpo + plano calórico aproximado.
   * opts: { goal: 'cut'|'maintain'|'gain' (sobrepõe o perfil), today: 'YYYY-MM-DD' }
   */
  function analyze(body, opts = {}) {
    const b = body || {};
    const profile = b.profile || {};
    const entries = sortedEntries(b);
    const latest = entries[entries.length - 1] || null;

    const sex = profile.sex === 'm' || profile.sex === 'f' ? profile.sex : '';
    const height = pos(profile.height); // cm
    const age = pos(profile.age);
    const activity = activityOf(profile.activity);
    const profileGoal = GOALS.some(g => g.id === profile.goal) ? profile.goal : 'cut';
    const goal = GOALS.some(g => g.id === opts.goal) ? opts.goal : profileGoal;
    const goalOverridden = goal !== profileGoal;
    const goalBf = pos(profile.goalBf);
    const rate = RATES.some(r => r.v === pos(profile.rate)) ? pos(profile.rate) : 0.5;
    const today = opts.today || effectiveToday();

    const weightInfo = latestBy(entries, 'weight');
    const weight = weightInfo ? weightInfo.value : 0;
    const m = {};
    M_KEYS.forEach(k => { m[k] = latestBy(entries, k); });

    // IMC
    const bmi = weight > 0 && height > 0 ? weight / ((height / 100) * (height / 100)) : 0;
    const bmiInfo = bmi > 0 ? bmiClass(bmi) : null;

    // Relação cintura/altura
    const whtr = m.waist && height > 0 ? m.waist.value / height : 0;
    const whtrInfo = whtr > 0 ? whtrLabel(whtr) : null;

    // Percentual de gordura corporal (estimativas por fórmula)
    const navy = navyBf(sex, height, m.waist ? m.waist.value : 0, m.neck ? m.neck.value : 0, m.hip ? m.hip.value : 0);
    const deur = deurenbergBf(bmi, age, sex);
    let bf = null;
    if (navy != null) {
      const half = deur != null ? Math.max(3, Math.min(9, Math.abs(navy - deur))) : 3;
      bf = {
        value: navy, min: Math.max(2, Math.round(navy - half)), max: Math.min(70, Math.round(navy + half)),
        method: 'navy', methodLabel: 'fórmula US Navy (fita métrica)', half
      };
    } else if (deur != null) {
      bf = { value: deur, min: Math.max(2, Math.round(deur - 5)), max: Math.min(70, Math.round(deur + 5)), method: 'deur', methodLabel: 'estimativa por IMC, idade e sexo (menos precisa)', half: 5 };
    }

    const fatMass = bf && weight > 0 ? weight * bf.value / 100 : 0;
    const leanMass = bf && weight > 0 ? weight - fatMass : 0;

    // Metabolismo basal e gasto diário
    let bmr = 0, bmrMethod = '';
    if (bf && weight > 0) { bmr = 370 + 21.6 * leanMass; bmrMethod = 'katch'; }
    else if (age > 0 && sex && height > 0 && weight > 0) { bmr = 10 * weight + 6.25 * height - 5 * age + (sex === 'm' ? 5 : -161); bmrMethod = 'mifflin'; }
    const tdee = bmr > 0 ? bmr * activity.factor : 0;

    // O que falta para estimar o percentual de gordura
    const missBf = [];
    if (!sex) missBf.push('sexo');
    if (!height) missBf.push('altura');
    if (!m.neck) missBf.push('pescoço');
    if (!m.waist) missBf.push('cintura');
    if (sex === 'f' && !m.hip) missBf.push('quadril');
    if (!weight) missBf.push('peso');

    const missPlan = [];
    if (!weight) missPlan.push('peso');
    if (!height) missPlan.push('altura');
    if (!sex) missPlan.push('sexo');
    if (!tdee) {
      if (!bf) {
        if (!m.neck) missPlan.push('pescoço');
        if (!m.waist) missPlan.push('cintura');
        if (sex === 'f' && !m.hip) missPlan.push('quadril');
      }
      if (!age) missPlan.push('idade (ou as medidas para a fórmula Navy)');
    }

    // Plano calórico aproximado
    let plan = null;
    let timeline = null;
    let bfNote = '';
    const warnings = [];
    if (tdee > 0) {
      const floor = sex === 'm' ? 1500 : 1200;
      let target = tdee;
      let capped = false;
      let capNote = '';
      if (goal === 'cut') {
        let deficit = rate * 1100; // 1 kg de gordura ≈ 7.700 kcal → ritmo kg/semana × 1.100 kcal/dia
        if (tdee - floor < 50) {
          deficit = 0; capped = true;
          capNote = `Seu gasto estimado (${Math.round(tdee)} kcal) já está próximo do piso de segurança (${floor} kcal); não dá para sugerir déficit sem acompanhamento profissional.`;
        } else {
          const maxDef = Math.min(tdee * 0.25, tdee - floor);
          if (deficit > maxDef) {
            capped = true;
            capNote = `Para manter o déficit dentro de 25% do gasto e acima do piso de ${floor} kcal, o ritmo máximo seguro por aqui fica em ~${round1(maxDef * 7 / 7700)} kg/semana.`;
            deficit = maxDef;
          }
        }
        target = tdee - deficit;
      } else if (goal === 'gain') {
        let surplus = rate * 1100;
        if (surplus > 550) {
          surplus = 550; capped = true;
          capNote = 'Para ganhar massa com menos gordura, limitei o superávit a ~550 kcal/dia (cerca de 0,5 kg/semana).';
        }
        target = tdee + surplus;
      } else {
        target = tdee;
      }
      target = Math.max(floor, Math.round(target / 10) * 10);
      if (goal === 'cut' && target > tdee - 1) target = Math.round(tdee / 10) * 10;
      const delta = target - tdee;
      const kgWeek = Math.abs(delta) * 7 / 7700;

      // Macros: proteína por kg, gordura mínima e carboidratos com o restante
      const proteinPerKg = goal === 'cut' ? 1.8 : goal === 'gain' ? 1.8 : 1.5;
      let protein = Math.round(weight * proteinPerKg);
      let fat = Math.round(Math.max(weight * 0.7, 45));
      let guard = 0;
      while (protein * 4 + fat * 9 > target * 0.92 && guard < 6) {
        if (fat > Math.max(weight * 0.5, 35)) fat = Math.round(Math.max(weight * 0.5, 35));
        else if (protein > Math.max(weight * 1.2, 60)) protein = Math.round(Math.max(weight * 1.2, 60));
        else fat = Math.max(25, fat - 5);
        guard++;
      }
      const carbs = Math.max(0, Math.round((target - protein * 4 - fat * 9) / 4));
      const fiber = Math.max(25, Math.round(target / 1000 * 14));

      plan = {
        goal, kcal: target, delta, kgWeek, protein, carbs, fat, fiber,
        proteinPerKg, floor, capped, capNote, tdee: Math.round(tdee), bmr: Math.round(bmr)
      };

      if (goal === 'cut' && goalBf > 0 && bf) {
        if (goalBf >= bf.value) {
          bfNote = 'igual';
        } else {
          const fatKg = weight * (bf.value - goalBf) / 100;
          const weeks = kgWeek > 0 ? fatKg / kgWeek : 0;
          timeline = {
            targetBf: goalBf, fatKg, kgWeek, weeks,
            days: Math.round(weeks * 7),
            date: addDays(today, Math.round(weeks * 7)),
            targetWeight: weight - fatKg,
            unsafe: (sex === 'm' && goalBf < 6) || (sex === 'f' && goalBf < 14)
          };
          if (timeline.unsafe) warnings.push(`Meta de ${goalBf}% de gordura está abaixo da faixa essencial (≈6% em homens e ≈14% em mulheres). Não é um objetivo saudável sem acompanhamento profissional.`);
          if (weeks > 104) warnings.push('Esse objetivo levaria mais de 2 anos no ritmo escolhido. Vale conversar com um profissional sobre metas intermediárias.');
        }
      }
      if (capNote) warnings.unshift(capNote);
      if (goal === 'cut' && carbs < 70) warnings.push('Sobrou pouco carboidrato no plano. Se sentir fome ou tontura, procure orientação profissional antes de seguir metas muito restritas.');
      if (goalBf > 0 && goalBf >= bf?.value && goal === 'cut') bfNote = 'igual';
    }

    // Tendência de peso
    const ws = entries.filter(e => pos(e.weight) > 0).map(e => ({ date: e.date, weight: pos(e.weight) }));
    let trend = null;
    if (ws.length) {
      const first = ws[0], last = ws[ws.length - 1];
      trend = {
        first, last, points: ws.length,
        delta: last.weight - first.weight,
        days: daysBetween(first.date, last.date)
      };
    }

    // Fotos
    let photoCount = 0, lastPhotoEntry = null;
    entries.forEach(e => {
      const n = (e.photos || []).filter(p => p && p.photoId).length;
      photoCount += n;
      if (n) lastPhotoEntry = e;
    });

    return {
      entries, latest, sex, age, height, activity, profileGoal, goal, goalOverridden, goalBf, rate, today,
      weight, weightInfo, m, bmi, bmiInfo, whtr, whtrInfo,
      navy, deur, bf, fatMass, leanMass,
      bmr, bmrMethod, tdee, plan, timeline, bfNote, warnings,
      missBf, missPlan, trend, photoCount, lastPhotoEntry
    };
  }

  window.NUTRE_BODY = {
    ACTIVITY, GOALS, RATES, VIEWS, M_KEYS,
    analyze, navyBf, deurenbergBf, activityOf, goalOf,
    parseDate, dateKey, addDays, daysBetween, latestBy
  };
})();

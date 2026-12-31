// Menús de la semana, plato y elegir plato.
import { app, screens, actions, inputs, html, icons, norm, cap, num, plural, ago, addDays, monday, dayLabel,
  dayMonth, weekday, me, byId, personName, entryOf, format, api, send, refresh, toast, render, nav, go, sheet } from './core.js';

const MEALS = ['comida', 'cena'];
const SPECIAL = { fuera: 'Fuera de casa', sobras: 'Sobras' };
const slotAt = (day, meal) => app.data.slots.find((s) => s.day === day && s.meal === meal);
const productsOf = (plate) => plate.ingredients.map((i) => byId(app.data.products, i.product_id)).filter(Boolean);
const names = (list) => list.map((p) => p.name.toLowerCase()).join(', ');
const slotQuery = (day, meal) => `dia=${day}&comida=${meal}`;

function plateStatus(plate, past) {
  const products = productsOf(plate);
  const falta = products.filter((p) => p.state === 'falta');
  const lista = products.filter((p) => p.state === 'lista');
  if (!products.length) return { text: 'Sin ingredientes', cls: '', mark: 'transparent' };
  if (past) return { text: 'Hecho', cls: '', mark: 'var(--lime)' };
  if (falta.length) return { text: `Falta: ${names(falta)}`, cls: 'amber', mark: 'var(--amber)' };
  if (lista.length) return { text: `En la lista: ${names(lista)}`, cls: 'blue', mark: 'var(--blue)' };
  return { text: 'Tienes todo', cls: '', mark: 'var(--lime)' };
}

// ---------- Menús ----------
const currentWeek = () => monday(app.route.params.get('semana') || app.data.today);

function firstEmpty(week) {
  for (let i = 0; i < 7; i++) {
    const day = addDays(week, i);
    if (day < app.data.today) continue;
    const meal = MEALS.find((m) => !slotAt(day, m));
    if (meal) return slotQuery(day, meal);
  }
  return null;
}

screens.menus = () => {
  const today = app.data.today;
  const week = currentWeek();
  const days = [...Array(7)].map((_, i) => addDays(week, i));
  const upcoming = app.data.slots.filter((s) => s.plate_id && s.day >= today && days.includes(s.day));
  const needed = upcoming.flatMap((s) => productsOf(byId(app.data.plates, s.plate_id)));
  const missing = [...new Set(needed.filter((p) => p.state === 'falta'))];
  const title = missing.length ? `Faltan ${plural(missing.length, 'ingrediente', 'ingredientes')}`
    : needed.some((x) => x.state === 'lista') ? 'Lo que falta ya está en la lista'
    : upcoming.length ? 'Tienes todo lo previsto' : 'Nada planificado';
  const detail = upcoming.length
    ? `${plural(upcoming.length, 'plato', 'platos')}${missing.length ? ` · ${names(missing)}` : ''}` : 'Elige un plato en cualquier hueco';
  const empty = firstEmpty(week);
  return html`
  <header style="padding:24px 20px 12px" class="between">
    <h1>Menús</h1>
    <div class="row" style="gap:0;border:1px solid var(--line)">
      <a class="icon-btn" href="#/menus?semana=${addDays(week, -7)}" aria-label="Semana anterior" style="width:40px;height:40px">${icons.prev}</a>
      <span class="mono" style="padding:0 4px;font-size:12px;white-space:nowrap">${dayMonth(week)} – ${dayMonth(addDays(week, 6))}</span>
      <a class="icon-btn" href="#/menus?semana=${addDays(week, 7)}" aria-label="Semana siguiente" style="width:40px;height:40px">${icons.next}</a>
    </div>
  </header>
  <div class="box row" style="margin:0 20px 4px;padding:12px 12px 12px 14px">
    <span class="col grow"><span style="font-weight:500;font-size:15px">${title}</span><span class="tiny mono">${detail}</span></span>
    ${missing.length ? html`<button class="btn" data-act="buyMissing" style="min-height:44px;padding:0 12px;font-size:14px">Comprar lo que falta</button>` : ''}
  </div>
  <div class="chips" style="flex-shrink:0;padding:8px 20px 4px">
    <button class="chip" data-act="repeat">Repetir semana anterior</button>
    ${empty ? html`<a class="chip" href="#/elegir?${empty}">Rellenar huecos con lo que puedes hacer</a>` : ''}
  </div>
  <main class="pad">
    ${days.map((day) => html`<section style="padding:12px 0 4px;opacity:${day < today ? .55 : 1}">
      <div class="row" style="gap:8px;margin-bottom:6px"><h2 class="label" style="${day === today ? 'color:var(--ink)' : ''}">${dayLabel(day)}</h2>
        ${day === today ? html`<span class="mono" style="font-size:10px;padding:2px 6px;background:var(--lime);text-transform:uppercase">hoy</span>` : ''}</div>
      <div style="border:1px solid ${day === today ? 'var(--blue)' : 'var(--line)'}">
        ${MEALS.map((meal) => {
          const s = slotAt(day, meal);
          const plate = s?.plate_id && byId(app.data.plates, s.plate_id);
          const status = plate && plateStatus(plate, day < today);
          const q = slotQuery(day, meal);
          return html`<div class="slot"><span class="meal mono">${cap(meal)}</span>
            ${plate ? html`<a class="row grow" href="#/plato/${plate.id}?${q}" style="gap:10px;min-height:60px;padding:8px 10px 8px 12px;color:var(--ink)">
                <span class="col grow"><span style="font-weight:500">${plate.name}</span><span class="tiny ${status.cls}">${status.text}</span></span>
                <span class="square" style="background:${status.mark}"></span></a>`
            : s ? html`<a class="row grow" href="#/elegir?${q}" style="min-height:48px;padding:0 12px;color:var(--ink)">${SPECIAL[s.special]}</a>`
            : html`<a class="between grow" href="#/elegir?${q}" style="min-height:48px;padding:0 12px;font-size:14px;color:var(--mute)">Sin planificar<span class="blue" style="font-weight:500">Elegir plato</span></a>`}
          </div>`;
        })}
      </div></section>`)}
    <div class="tiny" style="display:flex;flex-wrap:wrap;gap:8px 16px;margin-top:16px;color:var(--ink2)">
      ${[['var(--lime)', 'Todo en casa'], ['var(--blue)', 'Lo que falta ya está en la lista'], ['var(--amber)', 'Falta comprar']].map(([c, t]) =>
        html`<span class="row" style="gap:6px"><span class="square" style="background:${c}"></span>${t}</span>`)}
    </div>
  </main>
  ${nav('menus')}`;
};
actions.buyMissing = async () => {
  const { added } = await send('POST', `/api/week/${currentWeek()}/buy-missing`, { person_id: me().id });
  toast(plural(added, 'ingrediente añadido a la lista', 'ingredientes añadidos a la lista'));
};
actions.repeat = async () => {
  const { filled } = await send('POST', `/api/week/${currentWeek()}/repeat`);
  toast(filled ? 'Huecos vacíos rellenados con los platos de la semana anterior' : 'No hay nada de la semana anterior para rellenar');
};

// ---------- Plato ----------
const currentPlate = () => byId(app.data.plates, app.route.params.get('id'));
const context = () => ({ day: app.route.params.get('dia'), meal: app.route.params.get('comida') });
const UNITS = ['ud', 'g', 'kg', 'ml', 'L', 'cda', 'cdta'];
const amountText = (ing, servings) => {
  if (!ing.per_serving) return '';
  const v = Math.round(ing.per_serving * servings * 100) / 100;
  return ing.unit === 'ud' ? plural(v, 'unidad', 'unidades').replace(String(v), num(v)) : `${num(v)} ${ing.unit}`;
};

screens.plato = () => {
  const plate = currentPlate();
  if (!plate) return html`<main class="pad"><p>Ese plato ya no existe.</p><a class="link" href="#/menus">Ir a los menús</a></main>`;
  const { day, meal } = context();
  const products = productsOf(plate);
  const falta = products.filter((p) => p.state === 'falta');
  const lista = products.filter((p) => p.state === 'lista');
  const [title, text, bg, border] = !products.length
    ? ['Sin ingredientes', 'Añade los productos que necesita este plato.', 'var(--soft)', 'var(--line)']
    : falta.length ? [`Faltan ${falta.length} para poder hacerlo`, `${cap(names(falta))}.${lista.length ? ` En la lista: ${names(lista)}.` : ''}`, 'var(--amber-bg)', '#E8C77A']
    : lista.length ? ['Lo que falta ya está en la lista', `Cuando se compre ${names(lista)}, tendrás todo.`, 'var(--blue-bg)', '#C9CEFF']
    : ['Tienes todo para hacerlo', 'Todos los ingredientes están en casa.', '#F1FAD6', 'var(--lime)'];
  return html`
  <header class="bar" style="padding-left:8px">
    <a class="link" href="#/menus${day ? `?semana=${day}` : ''}">${icons.back}Menús</a>
    <div class="row" style="gap:2px">
      ${day ? html`<button class="link" data-act="moveSheet">Mover de día</button>
        <a class="link" href="#/elegir?${slotQuery(day, meal)}">Cambiar plato</a>` : ''}
    </div>
  </header>
  <main class="pad">
    ${day ? html`<span class="label">${dayLabel(day)} · ${meal}</span>` : ''}
    <div class="between"><h1 style="margin-top:6px;font-size:32px">${plate.name}</h1><button class="link" data-act="plateSheet">Editar</button></div>
    <div class="between" style="margin-top:16px;padding:10px 0;border-block:1px solid var(--line2)">
      <span>Raciones</span>
      <div class="stepper"><button data-act="servings" data-n="${plate.servings - 1}" aria-label="Menos raciones" ${plate.servings <= 1 ? 'disabled' : ''}>−</button>
        <span class="mono">${plate.servings}</span>
        <button data-act="servings" data-n="${plate.servings + 1}" aria-label="Más raciones" ${plate.servings >= 12 ? 'disabled' : ''}>+</button></div>
    </div>
    <div style="margin-top:16px;padding:12px 14px;background:${bg};border:1px solid ${border}">
      <p style="font-weight:500;font-size:15px">${title}</p><p class="small" style="color:var(--ink2)">${text}</p></div>
    <section style="margin-top:20px">
      <div class="section-head"><h2 class="label">Ingredientes</h2><span class="label">${products.length}</span></div>
      ${plate.ingredients.map((ing) => {
        const p = byId(app.data.products, ing.product_id);
        if (!p) return '';
        const amount = amountText(ing, plate.servings);
        const e = entryOf(p.id);
        const note = p.state === 'lista' ? (personName(e?.person_id) ? `añadido por ${personName(e.person_id)}` : 'en la lista')
          : p.state === 'casa' && p.ago !== null ? `comprado ${ago(p.ago)}` : format(p) || 'Solo nombre';
        const label = { falta: 'Falta · comprar', lista: 'En la lista', casa: 'En casa' }[p.state];
        return html`<div class="row" style="gap:10px;min-height:60px;border-bottom:1px solid var(--line2)">
          <button class="col grow" data-act="ingredientSheet" data-id="${p.id}" style="text-align:left;padding:6px 0">
            <span style="font-weight:500">${p.name}</span>
            <span class="tiny">${amount ? html`<span class="mono">${amount}</span> · ` : ''}${note}</span></button>
          <button class="state ${p.state}" data-act="cycle" data-id="${p.id}" aria-label="${p.name}: ${label}. Cambiar estado">${p.state === 'falta' ? '' : icons.check}${label}</button>
        </div>`;
      })}
      <a class="link" href="#/anadir?plato=${plate.id}" style="padding:0">Añadir ingrediente</a>
      <p class="tiny">Los ingredientes son los mismos productos de la lista de la compra. Toca el estado para cambiarlo (falta → en la lista → en casa) y el nombre para poner la cantidad o quitarlo.</p>
    </section>
  </main>
  <div class="footer">${falta.length
    ? html`<button class="btn" data-act="buyPlate" style="width:100%">Poner en la lista lo que falta (${falta.length})</button>`
    : html`<a class="btn lime" href="#/">Ver la lista de la compra</a>`}</div>`;
};
actions.servings = ({ n }) => send('PATCH', `/api/plates/${currentPlate().id}`, { servings: Number(n) });
actions.cycle = ({ id }) => {
  const next = { falta: 'lista', lista: 'casa', casa: 'falta' }[byId(app.data.products, id).state];
  return send('POST', `/api/ingredients/${id}/state`, { state: next, person_id: me().id });
};
actions.buyPlate = async () => {
  for (const p of productsOf(currentPlate()).filter((x) => x.state === 'falta')) {
    await api('POST', `/api/ingredients/${p.id}/state`, { state: 'lista', person_id: me().id });
  }
  await refresh();
};

actions.ingredientSheet = ({ id }) => {
  const plate = currentPlate();
  const ing = plate.ingredients.find((i) => i.product_id === Number(id));
  const p = byId(app.data.products, id);
  app.ui.amount = ing.per_serving ? num(ing.per_serving * plate.servings) : '';
  app.ui.unit = ing.unit || 'ud';
  app.sheet = () => sheet(p.name, html`
    <form class="col" data-submit="saveIngredient" data-id="${p.id}" style="gap:14px">
      <div class="field"><label for="i-amount">Cantidad para ${plural(plate.servings, 'ración', 'raciones')}</label>
        <div class="row" style="gap:8px">
          <input id="i-amount" class="input grow" inputmode="decimal" placeholder="Sin cantidad" data-input="amount" value="${app.ui.amount}">
          <label class="sr" for="i-unit">Unidad</label>
          <select id="i-unit" class="input" style="width:100px" data-input="unit">${UNITS.map((u) => html`<option ${app.ui.unit === u ? 'selected' : ''}>${u}</option>`)}</select>
        </div></div>
      <button class="btn">Guardar</button>
    </form>
    <a class="btn line" href="#/ficha/${p.id}">Ver ficha del producto</a>
    <button class="btn ghost" data-act="removeIngredient" data-id="${p.id}">Quitar del plato</button>`);
  render();
};
inputs.amount = (v) => { app.ui.amount = v; };
inputs.unit = (v) => { app.ui.unit = v; };
actions.saveIngredient = async ({ id }) => {
  const raw = app.ui.amount.trim().replace(',', '.');
  if (raw && !(Number(raw) > 0)) throw new Error('La cantidad tiene que ser un número');
  app.sheet = null;
  await send('PUT', `/api/plates/${currentPlate().id}/ingredients/${id}`, { amount: raw ? Number(raw) : null, unit: app.ui.unit });
};
actions.removeIngredient = ({ id }) => {
  app.sheet = null;
  return send('DELETE', `/api/plates/${currentPlate().id}/ingredients/${id}`);
};

actions.plateSheet = () => {
  const plate = currentPlate();
  app.ui.plateName = plate.name;
  app.sheet = () => sheet('Editar plato', html`
    <form class="col" data-submit="renamePlate" style="gap:14px">
      <div class="field"><label for="p-name">Nombre</label><input id="p-name" class="input" maxlength="80" data-input="plateName" value="${app.ui.plateName}"></div>
      <button class="btn">Guardar</button>
    </form>
    <button class="btn ghost" data-act="deletePlate">Borrar el plato</button>`);
  render();
};
inputs.plateName = (v) => { app.ui.plateName = v; };
actions.renamePlate = async () => {
  await api('PATCH', `/api/plates/${currentPlate().id}`, { name: app.ui.plateName });
  app.sheet = null;
  await refresh();
};
actions.deletePlate = async () => {
  const plate = currentPlate();
  if (!confirm(`¿Borrar «${plate.name}»? También se quitará de los menús.`)) return;
  app.sheet = null;
  await api('DELETE', `/api/plates/${plate.id}`);
  go('#/menus');
  await refresh();
};

actions.moveSheet = () => {
  const { day, meal } = context();
  app.sheet = () => sheet('Mover de día', html`
    <p class="small">Si el hueco está ocupado, se intercambian.</p>
    ${[...Array(14)].map((_, i) => addDays(app.data.today, i)).map((d) => html`<div class="row" style="gap:8px">
      <span class="mono" style="width:64px;font-size:12px">${dayLabel(d)}</span>
      ${MEALS.map((m) => {
        const s = slotAt(d, m);
        const what = !s ? 'libre' : s.plate_id ? byId(app.data.plates, s.plate_id)?.name : SPECIAL[s.special];
        return html`<button class="chip grow" data-act="move" data-day="${d}" data-meal="${m}" style="min-width:0;height:44px" ${d === day && m === meal ? 'disabled aria-pressed="true"' : ''}>
          <span style="overflow:hidden;text-overflow:ellipsis">${cap(m)}: ${what}</span></button>`;
      })}</div>`)}`);
  render();
};
actions.move = async ({ day: toDay, meal: toMeal }) => {
  const { day, meal } = context();
  const plate = currentPlate();
  app.sheet = null;
  await api('POST', '/api/slots/move', { from_day: day, from_meal: meal, to_day: toDay, to_meal: toMeal });
  go(`#/menus?semana=${toDay}`);
  await refresh();
  toast(`${plate.name}: movido al ${weekday(toDay)}`);
};

// ---------- Elegir plato ----------
screens.elegir = () => {
  const { day, meal } = context();
  const slot = slotAt(day, meal);
  const query = app.ui.query ?? '';
  const q = norm(query);
  const picked = app.ui.picked;
  const plates = app.data.plates.filter((p) => norm(p.name).includes(q)).sort((a, b) => b.uses - a.uses || a.name.localeCompare(b.name, 'es'));
  const missing = (p) => productsOf(p).filter((x) => x.state === 'falta');
  const groups = [['Puedes hacerlo ya', plates.filter((p) => !missing(p).length)],
    ['Hay que comprar algo', plates.filter((p) => missing(p).length)]].filter(([, items]) => items.length);
  const exact = app.data.plates.some((p) => norm(p.name) === q);
  const plate = typeof picked === 'number' && byId(app.data.plates, picked);
  const note = plate ? (missing(plate).length && day >= app.data.today ? `y añadir a la lista: ${names(missing(plate))}` : '')
    : 'sin ingredientes';
  return html`
  <header class="head" style="padding:16px 12px 4px 20px">
    <div><span class="label">${dayLabel(day)} · ${meal}</span><h1 style="margin-top:4px;font-size:30px">Elegir plato</h1></div>
    <a class="icon-btn" href="#/menus?semana=${day}" aria-label="Cerrar y volver a menús">${icons.close}</a>
  </header>
  <div style="padding:8px 20px 12px;border-bottom:1px solid var(--line)">
    <form class="search" data-submit="createPlate"><label for="q" class="sr">Buscar o crear plato</label>${icons.search}
      <input id="q" autocomplete="off" maxlength="80" placeholder="Busca o escribe un plato nuevo" data-input="query" value="${query}"></form>
    <div class="chips" style="margin-top:10px">
      ${Object.entries(SPECIAL).map(([id, label]) => html`<button class="chip" data-act="pickPlate" data-id="${id}" aria-pressed="${picked === id}">${label}</button>`)}
      ${slot ? html`<button class="chip red" data-act="clearSlot">Quitar del menú</button>` : ''}
    </div>
  </div>
  <main class="pad" style="padding-top:0">
    ${q && !exact ? html`<button class="box row" data-act="createPlate" style="width:100%;margin-top:16px;text-align:left">
      <span class="col grow"><span class="label">Plato nuevo</span><span class="name">${cap(query.trim())}</span>
        <span class="small">Se crea y a continuación eliges sus ingredientes entre tus productos.</span></span>
      <span class="btn" style="min-height:40px;padding:0 12px;font-size:14px">${icons.plus}Crear</span></button>` : ''}
    ${groups.map(([title, items]) => html`<section style="margin-top:18px">
      <div class="section-head"><h2 class="label">${title}</h2><span class="label">${items.length}</span></div>
      ${items.map((p) => {
        const status = plateStatus(p, false);
        const on = picked === p.id;
        return html`<button class="item" data-act="pickPlate" data-id="${p.id}" aria-pressed="${on}">
          <span class="square" style="background:${status.mark}"></span>
          <span class="col grow"><span style="font-weight:500">${p.name}</span><span class="tiny ${status.cls}">${status.text}</span></span>
          <span class="tiny mono">${p.ago === null ? '' : ago(p.ago)}</span>
          <span class="check ${on ? 'on' : 'off'}">${on ? icons.check : ''}</span></button>`;
      })}</section>`)}
    ${!plates.length && !q ? html`<p class="small" style="margin-top:16px">Todavía no hay platos. Escribe arriba el primero.</p>` : ''}
  </main>
  <div class="footer">${picked
    ? html`<button class="btn col" data-act="place" style="width:100%;gap:0">
        <span>Poner ${plate ? plate.name.toLowerCase() : `«${SPECIAL[picked]}»`}</span>
        ${note ? html`<span class="mono" style="font-size:11px;opacity:.85">${note}</span>` : ''}</button>`
    : html`<span class="btn grey">Elige un plato para el ${weekday(day)}</span>`}</div>`;
};
actions.pickPlate = ({ id }) => {
  const value = SPECIAL[id] ? id : Number(id);
  app.ui.picked = app.ui.picked === value ? null : value;
  render();
};
async function place(value) {
  const { day, meal } = context();
  const body = SPECIAL[value] ? { special: value } : { plate_id: value, add_missing: true, person_id: me().id };
  return api('PUT', `/api/slots/${day}/${meal}`, body);
}
actions.place = async () => {
  const { day } = context();
  const { added } = await place(app.ui.picked);
  go(`#/menus?semana=${day}`);
  await refresh();
  if (added) toast(plural(added, 'ingrediente añadido a la lista', 'ingredientes añadidos a la lista'));
};
actions.clearSlot = async () => {
  const { day, meal } = context();
  await api('DELETE', `/api/slots/${day}/${meal}`);
  go(`#/menus?semana=${day}`);
  await refresh();
};
actions.createPlate = async () => {
  const name = (app.ui.query ?? '').trim();
  if (!name) return;
  const { day, meal } = context();
  const { id } = await api('POST', '/api/plates', { name });
  await place(id);
  await refresh();
  // Sustituye a «Elegir plato» en el historial: atrás vuelve a los menús.
  location.replace(`#/plato/${id}?${slotQuery(day, meal)}`);
};

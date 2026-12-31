// Pantallas de la compra: quién eres, lista, añadir y ficha.
import { app, screens, actions, inputs, html, icons, norm, cap, num, plural, ago, me, byId, personName,
  entryOf, format, send, refresh, api, toast, render, nav, go } from './core.js';

// ---------- ¿Quién eres? ----------
screens.quien = () => {
  const ui = app.ui;
  const people = app.data.people.filter((p) => !p.deleted);
  const picked = people.find((p) => p.id === (ui.picked ?? me()?.id));
  return html`
  <div class="dots" style="border-bottom:1px solid var(--line);padding:48px 20px 24px">
    <h1 style="font-size:40px;line-height:44px">¿Quién eres?</h1>
    <p style="margin-top:10px;font-size:15px;line-height:21px;color:var(--ink2)">Sin contraseñas ni registro. Este dispositivo lo recordará para saber quién añade y quién compra cada cosa.</p>
  </div>
  <main class="pad" style="padding-top:20px">
    <div class="between"><h2 class="label">En esta lista</h2><span class="label">${people.length}</span></div>
    <div class="col" style="gap:8px;margin-top:6px">
      ${people.map((p) => {
        const count = app.data.list.filter((e) => e.person_id === p.id).length;
        return html`<button class="person" data-act="pick" data-id="${p.id}" aria-pressed="${p === picked}">
          <span class="avatar c${p.color % 6}">${p.name[0].toUpperCase()}</span>
          <span class="col grow"><span class="name">${p.name}</span>
            <span class="tiny mono">última vez ${ago(p.seen_ago)} · ${count} en la lista</span></span>
          <span class="check ${p === picked ? 'on' : 'off'}">${p === picked ? icons.check : ''}</span>
        </button>`;
      })}
      ${ui.form || !people.length ? html`
        <form class="col" data-submit="addPerson" style="gap:10px;padding:14px 12px;border:2px solid var(--blue);background:var(--blue-bg)">
          <label for="nuevo" style="font-size:14px;font-weight:500">¿Cómo te llamamos?</label>
          <div class="row" style="gap:8px">
            <input id="nuevo" name="name" class="input grow" autocomplete="off" maxlength="30" placeholder="Tu nombre o apodo" data-input="newName" value="${ui.newName ?? ''}">
            <button class="btn" style="min-height:48px">Añadir</button>
          </div>
        </form>` : html`
        <button class="person" data-act="personForm" style="border-style:dashed">
          <span class="avatar" style="border:1px solid var(--edge)">+</span><span style="color:var(--ink2)">Soy otra persona</span>
        </button>`}
    </div>
    <p class="small" style="margin-top:20px">¿El dispositivo es compartido? Se puede cambiar de persona en cualquier momento tocando tu nombre arriba en la lista.</p>
  </main>
  <div class="footer">${picked
    ? html`<button class="btn" data-act="enter" data-id="${picked.id}" style="width:100%">Entrar como ${picked.name}</button>`
    : html`<span class="btn grey">Elige quién eres</span>`}</div>`;
};
actions.pick = ({ id }) => { app.ui.picked = Number(id); render(); };
actions.personForm = () => { app.ui.form = true; render(); document.getElementById('nuevo').focus(); };
inputs.newName = (v) => { app.ui.newName = v; };
actions.addPerson = async () => {
  const name = (app.ui.newName ?? '').trim();
  if (!name) return;
  const { id } = await api('POST', '/api/people', { name });
  app.ui = { picked: id };
  await refresh();
};
actions.enter = async ({ id }) => {
  localStorage.setItem('persona', id);
  await send('POST', `/api/people/${id}/seen`);
  if (app.route.path === 'quien') go('#/'); else render();
};

// ---------- Lista ----------
export async function buy(pid) {
  const name = byId(app.data.products, pid).name;
  const { purchase_id: purchase } = await send('POST', `/api/list/${pid}/buy`, { person_id: me().id });
  if (purchase) toast(`${name} comprado`, () => send('POST', `/api/purchases/${purchase}/undo`));
}

function plateNote(e) {
  const plate = e.plate_id && byId(app.data.plates, e.plate_id);
  if (!plate) return '';
  const days = Math.round((new Date(e.plate_day) - new Date(app.data.today)) / 86400000);
  const when = days === 0 ? ' de hoy' : days === 1 ? ' de mañana'
    : days > 1 && days < 7 ? ` del ${new Date(e.plate_day).toLocaleDateString('es-ES', { weekday: 'long', timeZone: 'UTC' })}` : '';
  return `Para ${plate.name.toLowerCase()}${when}`;
}

screens[''] = () => {
  const { products, list } = app.data;
  const person = me();
  const open = localStorage.getItem('recientes') !== 'no';
  const recent = products.filter((p) => p.bought_at && !entryOf(p.id))
    .sort((a, b) => b.bought_at.localeCompare(a.bought_at)).slice(0, 12);
  return html`
  <header class="head">
    <h1>La compra</h1>
    <a href="#/quien" class="row" aria-label="Cambiar de persona, ahora ${person.name}" style="flex-shrink:0;gap:8px;height:44px;padding:0 14px 0 7px;border:1px solid var(--line);color:var(--ink);font-size:14px;font-weight:500">
      <span class="avatar c${person.color % 6}" style="width:30px;height:30px;font-size:13px">${person.name[0].toUpperCase()}</span>${person.name}</a>
  </header>
  <main style="display:flex;flex-direction:column">
    <section style="padding:10px 20px 20px">
      <div class="between"><h2 class="label" style="color:var(--ink)">Por comprar · ${list.length}</h2>
        <a class="link" href="#/anadir">${icons.plus}Nuevo</a></div>
      ${list.map((e) => {
        const p = byId(products, e.product_id);
        const by = personName(e.person_id);
        const note = plateNote(e);
        return html`<div class="row" style="gap:0;border-bottom:1px solid var(--line2)">
          <a href="#/ficha/${p.id}" class="icon-btn" aria-label="Ver ficha de ${p.name}" style="width:40px;margin-left:-8px;color:var(--mute)">${icons.info}</a>
          <button class="item" data-act="buy" data-id="${p.id}" style="border:0" aria-label="Marcar ${p.name} como comprado${e.qty > 1 ? `, ${e.qty} unidades` : ''}">
            <span class="col grow"><span class="name">${p.name}</span>
              <span class="small">${format(p) ? `${format(p)}${by ? ` · ${by}` : ''}` : by ? `Añadido por ${by}` : ''}</span>
              ${note ? html`<span class="mono blue" style="font-size:11px">${note}</span>` : ''}</span>
            ${e.qty > 1 ? html`<span class="badge">×${e.qty}</span>` : ''}
            <span class="check"></span>
          </button></div>`;
      })}
      ${list.length ? '' : html`<div class="empty"><p class="name">No falta nada</p>
        <p class="small" style="margin-top:6px">Toca un producto de abajo o añade con «Nuevo».</p></div>`}
    </section>
    <section class="dots" style="flex:1 0 auto;border-top:1px solid var(--line);padding:6px 20px 16px">
      <button class="between" data-act="toggleRecent" aria-expanded="${open}" style="width:100%;height:52px">
        <span class="label" style="color:var(--ink2)">Comprados recientemente</span>${open ? icons.up : icons.down}</button>
      ${open ? html`
        ${recent.length ? html`<div style="background:#fff;border:1px solid var(--line);padding:0 14px">
          ${recent.map((p) => html`<button class="item" data-act="again" data-id="${p.id}" style="min-height:48px;padding:4px 0" aria-label="Volver a poner ${p.name}">
            <span class="grow" style="color:var(--ink2)">${p.name}</span>
            <span class="tiny">${ago(p.ago)}</span>
            <span class="row blue" style="gap:6px;height:32px;padding:0 10px;border:1px solid var(--blue);font-size:13px;font-weight:500">${icons.again}Otra vez</span>
          </button>`)}</div>` : html`<p class="small">Lo que compréis aparecerá aquí.</p>`}
        <p class="small" style="margin-top:10px">¿No está? <a href="#/anadir">Buscar en todo el histórico</a></p>` : ''}
      <p style="margin-top:8px"><a class="link" href="#/admin" style="padding:0">Arreglar productos y personas</a></p>
    </section>
  </main>
  ${nav('compra')}`;
};
actions.buy = ({ id }) => buy(Number(id));
actions.again = async ({ id }) => {
  const name = byId(app.data.products, id).name;
  await send('PUT', `/api/list/${id}`, { person_id: me().id });
  toast(`${name} vuelve a la lista`, () => send('DELETE', `/api/list/${id}`));
};
actions.toggleRecent = () => {
  localStorage.setItem('recientes', localStorage.getItem('recientes') === 'no' ? 'si' : 'no');
  render();
};

// ---------- Añadir (a la lista o, con ?plato=, a un plato) ----------
const plateTarget = () => byId(app.data.plates, app.route.params.get('plato'));

screens.anadir = () => {
  const ui = app.ui;
  const plate = plateTarget();
  const query = ui.query ?? '';
  const q = norm(query);
  const sort = ui.sort ?? 'freq';
  const qty = ui.qty ?? 1;
  const has = (p) => plate ? plate.ingredients.some((i) => i.product_id === p.id) : !!entryOf(p.id);
  const results = app.data.products.filter((p) => norm(p.name).includes(q));
  const byName = (a, b) => a.name.localeCompare(b.name, 'es');
  results.sort((a, b) => (!q && sort === 'az') ? byName(a, b)
    : (!q && sort === 'recent') ? (a.ago ?? 1e9) - (b.ago ?? 1e9) || byName(a, b)
    : b.uses - a.uses || byName(a, b));
  const exact = app.data.products.some((p) => norm(p.name) === q);
  const count = plate ? plate.ingredients.length : app.data.list.length;
  return html`
  <header class="bar" style="padding-left:20px">
    <h1 style="font-size:30px">${plate ? 'Ingredientes' : 'Añadir'}</h1>
    <button class="icon-btn" data-act="${plate ? 'back' : 'home'}" aria-label="Cerrar">${icons.close}</button>
  </header>
  <div style="padding:0 20px 12px;border-bottom:1px solid var(--line)">
    ${plate ? html`<p class="small" style="margin-bottom:8px">Para ${plate.name}</p>` : ''}
    <form class="search" data-submit="submitSearch">
      <label for="q" class="sr">Buscar o crear producto</label>${icons.search}
      <input id="q" autocomplete="off" maxlength="80" enterkeyhint="done" placeholder="Busca o escribe uno nuevo" data-input="query" value="${query}">
      ${q ? html`<button type="button" class="icon-btn" data-act="clearQuery" aria-label="Borrar búsqueda">${icons.close}</button>` : ''}
    </form>
    ${q ? '' : html`<div class="chips" style="margin-top:10px">
      ${[['freq', 'Frecuentes'], ['recent', 'Recientes'], ['az', 'A–Z']].map(([id, label]) =>
        html`<button class="chip mono" data-act="sort" data-id="${id}" aria-pressed="${sort === id}">${label}</button>`)}</div>`}
  </div>
  <main class="pad" style="padding-top:0">
    ${q && !exact ? html`<section class="box" style="margin-top:16px">
      <span class="label">Producto nuevo</span>
      <p class="name" style="margin-top:4px;font-size:20px">${cap(query.trim())}</p>
      <p class="small">Se crea solo con el nombre. La ficha se puede completar después.</p>
      <div class="row" style="margin-top:10px">
        ${plate ? '' : html`<div class="stepper"><button data-act="qty" data-delta="-1" aria-label="Menos cantidad">−</button>
          <span class="mono">${qty}</span><button data-act="qty" data-delta="1" aria-label="Más cantidad">+</button></div>`}
        <button class="btn grow" data-act="create">${icons.plus}Crear y añadir</button>
      </div></section>` : ''}
    <section style="margin-top:16px">
      <div class="section-head"><h2 class="label">${q ? 'En el histórico' : 'Todos tus productos'}</h2><span class="label">${results.length}</span></div>
      ${results.map((p) => {
        const on = has(p);
        return html`<button class="item" data-act="toggleProduct" data-id="${p.id}" aria-pressed="${on}" aria-label="${on ? 'Quitar' : 'Poner'} ${p.name}">
          <span class="col grow"><span class="name" style="font-weight:${on ? 500 : 400}">${p.name}</span>
            <span class="small">${format(p) || 'Solo nombre'}${p.uses ? ` · ${plural(p.uses, 'vez', 'veces')}` : ''}</span></span>
          <span class="mono ${on ? 'blue' : ''}" style="font-size:11px">${on ? (plate ? 'en el plato' : 'en la lista') : p.ago === null ? '' : ago(p.ago)}</span>
          <span class="check ${on ? 'on' : 'thin'}">${on ? icons.check : icons.plus}</span>
        </button>`;
      })}
      ${results.length ? '' : html`<p class="small" style="margin-top:16px">${q ? 'Nada en el histórico con ese nombre. Créalo arriba.' : 'Escribe arriba el primer producto.'}</p>`}
    </section>
  </main>
  <div class="footer row">
    <span class="grow" style="font-size:14px;color:var(--ink2)">${plate ? plural(count, 'ingrediente', 'ingredientes') : `${count} en la lista`}</span>
    <button class="btn lime" style="padding:0 28px" data-act="${plate ? 'back' : 'home'}">Listo</button>
  </div>`;
};
inputs.query = (v) => { app.ui.query = v; render(); };
actions.home = () => go('#/');
actions.clearQuery = () => { app.ui.query = ''; render(); };
actions.sort = ({ id }) => { app.ui.sort = id; render(); };
actions.qty = ({ delta }) => { app.ui.qty = Math.min(99, Math.max(1, (app.ui.qty ?? 1) + Number(delta))); render(); };

async function addTo(pid, qty) {
  const plate = plateTarget();
  if (plate) await api('PUT', `/api/plates/${plate.id}/ingredients/${pid}`, {});
  else await api('PUT', `/api/list/${pid}`, { qty, person_id: me().id });
}
actions.create = async () => {
  const name = (app.ui.query ?? '').trim();
  if (!name) return;
  const qty = app.ui.qty ?? 1;
  app.ui.query = '';
  app.ui.qty = 1;
  const { id } = await api('POST', '/api/products', { name });
  await addTo(id, qty);
  await refresh();
};
actions.submitSearch = async () => {
  const q = norm(app.ui.query ?? '');
  if (!q) return;
  const exact = app.data.products.find((p) => norm(p.name) === q);
  if (!exact) return actions.create();
  app.ui.query = '';
  const plate = plateTarget();
  if (!(plate ? plate.ingredients.some((i) => i.product_id === exact.id) : entryOf(exact.id))) await addTo(exact.id);
  await refresh();
};
actions.toggleProduct = async ({ id }) => {
  const plate = plateTarget();
  const on = plate ? plate.ingredients.some((i) => i.product_id === Number(id)) : !!entryOf(id);
  if (on) await api('DELETE', plate ? `/api/plates/${plate.id}/ingredients/${id}` : `/api/list/${id}`);
  else await addTo(id);
  await refresh();
};

// ---------- Ficha ----------
const CATEGORIES = ['Frutería', 'Lácteos', 'Carnicería', 'Pescadería', 'Despensa', 'Bebidas', 'Congelados', 'Limpieza', 'Higiene'];

screens.ficha = () => {
  const p = byId(app.data.products, app.route.params.get('id'));
  if (!p) return html`<main class="pad"><p>Ese producto ya no existe.</p><a class="link" href="#/">Ir a la lista</a></main>`;
  // El borrador evita que la sincronización pise lo que se está escribiendo.
  const d = app.ui.draft ??= { name: p.name, brand: p.brand, category: p.category, amount: p.amount ? num(p.amount) : '', unit: p.unit || 'ud' };
  const e = entryOf(p.id);
  const stat = (value, label) => html`<div style="padding:12px;background:var(--soft)">
    <p style="font-size:18px;font-weight:500">${value}</p><p class="tiny">${label}</p></div>`;
  return html`
  <header class="bar" style="border-bottom:1px solid var(--line2)">
    <button class="link" data-act="back">${icons.back}Volver</button>
    <span style="font-weight:500">Ficha de producto</span>
    <button class="link" data-act="save">Guardar</button>
  </header>
  <main class="pad col" style="gap:20px;padding-top:16px">
    <div class="field"><label for="f-name">Nombre</label>
      <input id="f-name" class="input" style="height:52px;font-size:20px;font-weight:500" maxlength="80" data-input="draft" data-k="name" value="${d.name}"></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
      <div class="field"><label for="f-brand">Marca</label>
        <input id="f-brand" class="input" maxlength="60" placeholder="Cualquiera" data-input="draft" data-k="brand" value="${d.brand}"></div>
      <div class="field"><label for="f-cat">Categoría</label>
        <select id="f-cat" class="input" data-input="draft" data-k="category">
          <option value="">Sin categoría</option>
          ${CATEGORIES.map((c) => html`<option ${d.category === c ? 'selected' : ''}>${c}</option>`)}
        </select></div>
    </div>
    <div class="field"><label for="f-qty">Formato</label>
      <div class="row" style="gap:8px">
        <input id="f-qty" class="input" style="width:80px;text-align:center" inputmode="decimal" placeholder="—" data-input="draft" data-k="amount" value="${d.amount}">
        <div class="grow" role="group" aria-label="Unidad" style="display:flex;height:48px;padding:3px;background:var(--soft);gap:2px">
          ${['g', 'kg', 'ml', 'L', 'ud'].map((u) => html`<button class="grow" data-act="unit" data-id="${u}" aria-pressed="${d.unit === u}" style="font-size:14px;${d.unit === u ? 'background:#fff;font-weight:500;box-shadow:0 1px 3px rgba(23,24,26,.14)' : ''}">${u}</button>`)}
        </div></div></div>
    <section class="col" style="gap:10px">
      <h2 class="label">Histórico</h2>
      <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">
        ${stat(p.uses, p.uses === 1 ? 'vez comprado' : 'veces comprado')}
        ${stat(p.ago === null ? '—' : p.ago === 0 ? 'hoy' : plural(p.ago, 'día', 'días'), 'desde la última')}
        ${stat(p.every ? `~${plural(p.every, 'día', 'días')}` : '—', 'entre compras')}
      </div>
    </section>
    <div class="col" style="gap:8px">
      ${e ? html`<div class="between"><span>En la lista</span>
          <div class="stepper"><button data-act="listQty" data-qty="${e.qty - 1}" aria-label="Menos cantidad" ${e.qty <= 1 ? 'disabled' : ''}>−</button>
          <span class="mono">${e.qty}</span><button data-act="listQty" data-qty="${e.qty + 1}" aria-label="Más cantidad" ${e.qty >= 99 ? 'disabled' : ''}>+</button></div></div>
        <button class="btn line" data-act="unlist">Quitar de la lista</button>`
      : html`<button class="btn" data-act="listAdd">Añadir a la lista</button>`}
      <button class="btn ghost" data-act="removeProduct">Quitar del histórico</button>
    </div>
  </main>`;
};
inputs.draft = (v, { k }) => { app.ui.draft[k] = v; };
actions.unit = ({ id }) => { app.ui.draft.unit = id; render(); };

const productId = () => Number(app.route.params.get('id'));
actions.save = async () => {
  const d = app.ui.draft;
  const amount = String(d.amount).trim() ? Number(String(d.amount).replace(',', '.')) : null;
  if (amount !== null && !(amount > 0 && amount <= 100000)) throw new Error('La cantidad del formato tiene que ser un número');
  await api('PATCH', `/api/products/${productId()}`, { name: d.name, brand: d.brand, category: d.category, amount, unit: d.unit });
  app.ui = {};
  await refresh();
  toast('Ficha guardada');
  actions.back();
};
actions.listAdd = () => send('PUT', `/api/list/${productId()}`, { person_id: me().id });
actions.listQty = ({ qty }) => send('PUT', `/api/list/${productId()}`, { qty: Number(qty) });
actions.unlist = () => send('DELETE', `/api/list/${productId()}`);
actions.removeProduct = async () => {
  const id = productId();
  const p = byId(app.data.products, id);
  const used = app.data.plates.filter((pl) => pl.ingredients.some((i) => i.product_id === id)).map((pl) => pl.name);
  const warning = used.length ? `\n\nSe usa en: ${used.join(', ')}. También se quitará de ahí.` : '';
  if (!confirm(`¿Quitar «${p.name}» del histórico?${warning}`)) return;
  await api('DELETE', `/api/products/${id}`);
  actions.back();
  await refresh();
};

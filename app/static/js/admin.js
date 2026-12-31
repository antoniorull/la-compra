// Administración: productos mal guardados, duplicados y personas.
import { app, screens, actions, html, num, plural, byId, format, send, render } from './core.js';

function problem(p) {
  if (!p.amount) return p.brand ? 'Falta el formato' : 'Solo nombre: falta formato y marca';
  if (p.amount >= 1000 && (p.unit === 'g' || p.unit === 'ml')) {
    return `Formato «${num(p.amount)} ${p.unit}»: mejor «${num(p.amount / 1000)} ${p.unit === 'g' ? 'kg' : 'L'}»`;
  }
  return null;
}

screens.admin = () => {
  const filter = app.ui.filter ?? 'all';
  const { products, duplicates, people } = app.data;
  const issues = products.map((p) => ({ p, text: problem(p) })).filter((i) => i.text)
    .sort((a, b) => b.p.uses - a.p.uses);
  const nameOnly = issues.filter((i) => !i.p.amount);
  const shown = filter === 'name' ? nameOnly : issues;
  const info = (p) => `${format(p) || 'Solo nombre'} · ${plural(p.uses, 'compra', 'compras')}`;
  return html`
  <header class="bar" style="padding-left:20px"><h1 style="font-size:30px">Admin</h1><a class="link" href="#/">Volver a la lista</a></header>
  <p class="small" style="margin:0 20px;padding-bottom:12px;border-bottom:1px solid var(--line)">Arregla productos mal guardados o repetidos.</p>
  <main class="pad col" style="gap:22px;padding-top:16px">
    <div class="chips" style="flex-shrink:0">
      ${[['all', 'Todo'], ['name', `Solo nombre · ${nameOnly.length}`], ['dup', `Duplicados · ${duplicates.length}`]].map(([id, label]) =>
        html`<button class="chip mono" data-act="filter" data-id="${id}" aria-pressed="${filter === id}">${label}</button>`)}
    </div>
    ${filter !== 'name' && duplicates.length ? html`<section class="col" style="gap:8px">
      <h2 class="label">Posibles duplicados</h2>
      ${duplicates.map((d) => html`<div style="border:1px solid var(--line)">
        <div style="display:grid;grid-template-columns:1fr 1fr">
          ${[byId(products, d.keep), byId(products, d.drop)].map((p, i) => html`<div style="padding:12px;min-width:0;${i ? '' : 'border-right:1px solid var(--line)'}">
            <p style="font-weight:500;font-size:15px">${p.name}</p><p class="tiny">${info(p)}</p></div>`)}
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;border-top:1px solid var(--line)">
          <button data-act="distinct" data-keep="${d.keep}" data-drop="${d.drop}" style="height:46px;border-right:1px solid var(--line);font-size:14px">Son distintos</button>
          <button data-act="merge" data-keep="${d.keep}" data-drop="${d.drop}" style="height:46px;background:var(--blue);color:#fff;font-size:14px;font-weight:500">Fusionar en el primero</button>
        </div></div>`)}
      <p class="tiny">Al fusionar se suman las compras y el histórico pasa al primero.</p>
    </section>` : ''}
    ${filter === 'dup' ? (duplicates.length ? '' : html`<p class="small">No hay duplicados.</p>`) : html`<section>
      <div class="section-head"><h2 class="label">Productos con problemas</h2><span class="label">${shown.length}</span></div>
      ${shown.map(({ p, text }) => html`<div class="item" style="min-height:60px">
        <span class="col grow"><span style="font-weight:500">${p.name}</span><span class="tiny ${p.amount ? '' : 'amber'}">${text}</span></span>
        <a href="#/ficha/${p.id}" class="row" style="height:36px;padding:0 12px;border:1px solid var(--blue);font-size:13px;font-weight:500">Arreglar</a></div>`)}
      ${shown.length ? '' : html`<p class="small" style="margin-top:12px">Todo en orden.</p>`}
    </section>`}
    ${filter === 'all' ? html`<section>
      <div class="section-head"><h2 class="label">Personas</h2></div>
      ${people.filter((p) => !p.deleted).map((p) => html`<div class="item" style="min-height:56px">
        <span class="grow" style="font-weight:500">${p.name}</span>
        <button class="link" data-act="renamePerson" data-id="${p.id}">Renombrar</button>
        <button class="link red" data-act="deletePerson" data-id="${p.id}">Borrar</button></div>`)}
    </section>` : ''}
  </main>`;
};
actions.filter = ({ id }) => { app.ui.filter = id; render(); };
actions.merge = ({ keep, drop }) => send('POST', '/api/duplicates/merge', { keep: Number(keep), drop: Number(drop) });
actions.distinct = ({ keep, drop }) => send('POST', '/api/duplicates/distinct', { keep: Number(keep), drop: Number(drop) });
actions.renamePerson = ({ id }) => {
  const name = prompt('Nuevo nombre', byId(app.data.people, id).name)?.trim();
  if (name) return send('PATCH', `/api/people/${id}`, { name });
};
actions.deletePerson = ({ id }) => {
  if (confirm(`¿Borrar a ${byId(app.data.people, id).name}? Su nombre se mantiene en lo que apuntó.`)) {
    return send('DELETE', `/api/people/${id}`);
  }
};

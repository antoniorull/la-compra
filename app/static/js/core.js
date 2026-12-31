// Estado, llamadas a la API, utilidades y pintado comunes a todas las pantallas.
export const app = {
  data: null,
  route: { path: '', params: new URLSearchParams() },
  ui: {},          // estado de la pantalla actual (búsqueda, borradores…); se vacía al navegar
  sheet: null,
};

export const screens = {};   // ruta → () => Html
export const actions = {};   // data-act → (dataset, event) => void
export const inputs = {};    // data-input → (valor, dataset) => void

// ---------- HTML con escape automático ----------
class Html { constructor(s) { this.s = s; } toString() { return this.s; } }
const escapes = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const part = (v) => {
  if (v instanceof Html) return v.s;
  if (Array.isArray(v)) return v.map(part).join('');
  if (v === false || v === null || v === undefined) return '';
  return String(v).replace(/[&<>"']/g, (c) => escapes[c]);
};
export const html = (strings, ...values) =>
  new Html(strings.reduce((out, s, i) => out + s + (i < values.length ? part(values[i]) : ''), ''));

const path = (d, size = 20, width = 2) => new Html(
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`);
export const icons = {
  plus: path('<path d="M12 5v14M5 12h14"/>', 16, 2.4),
  close: path('<path d="M6 6l12 12M18 6L6 18"/>', 22),
  back: path('<path d="M15 6l-6 6 6 6"/>'),
  next: path('<path d="M9 6l6 6-6 6"/>', 16),
  prev: path('<path d="M15 6l-6 6 6 6"/>', 16),
  up: path('<path d="M6 15l6-6 6 6"/>'),
  down: path('<path d="M6 9l6 6 6-6"/>'),
  info: path('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>', 20, 1.8),
  again: path('<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>', 15, 2.2),
  search: path('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>'),
  check: path('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 16, 3),
};

// ---------- texto y fechas ----------
export const norm = (t) => t.toLowerCase().replace(/ñ/g, '\u0001').normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').replace(/\u0001/g, 'ñ').replace(/\s+/g, ' ').trim();
export const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
export const num = (n) => String(Math.round(n * 100) / 100).replace('.', ',');
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const DAY = 86400000;
export const toDate = (iso) => new Date(iso + 'T12:00:00Z');
export const addDays = (iso, n) => new Date(toDate(iso).getTime() + n * DAY).toISOString().slice(0, 10);
export const monday = (iso) => addDays(iso, -((toDate(iso).getUTCDay() + 6) % 7));
const fmt = (iso, opts) => toDate(iso).toLocaleDateString('es-ES', { timeZone: 'UTC', ...opts }).replace('.', '');
export const dayLabel = (iso) => `${cap(fmt(iso, { weekday: 'short' }))} ${toDate(iso).getUTCDate()}`;
export const dayMonth = (iso) => fmt(iso, { day: 'numeric', month: 'short' });
export const weekday = (iso) => fmt(iso, { weekday: 'long' });
export const ago = (days) => days === 0 ? 'hoy' : days === 1 ? 'ayer' : days < 14 ? `hace ${days} días`
  : days < 60 ? `hace ${Math.round(days / 7)} semanas` : `hace ${Math.round(days / 30)} meses`;

// ---------- datos ----------
export const me = () => app.data.people.find((p) => !p.deleted && p.id === Number(localStorage.getItem('persona')));
export const byId = (list, id) => list.find((x) => x.id === Number(id));
export const personName = (id) => byId(app.data.people, id)?.name ?? '';
export const entryOf = (pid) => app.data.list.find((e) => e.product_id === Number(pid));
export const format = (p) => [p.brand, p.amount ? `${num(p.amount)} ${p.unit}` : ''].filter(Boolean).join(' · ');

export async function api(method, url, body) {
  let res;
  try {
    res = await fetch(url, {
      method, redirect: 'manual',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    setOnline(false);
    throw new Error('Sin conexión: no se ha guardado');
  }
  // La sesión de Pangolin ha caducado: recargar lleva a su pantalla de entrada.
  if (res.type === 'opaqueredirect' || res.status === 401) { location.reload(); throw new Error('Vuelve a entrar'); }
  if (res.status >= 502) { setOnline(false); throw new Error('Sin conexión: no se ha guardado'); }
  setOnline(true);
  if (!res.ok) {
    const detail = (await res.json().catch(() => null))?.detail;
    throw new Error(typeof detail === 'string' ? detail : 'No se ha podido guardar');
  }
  return res.json();
}

function setOnline(on) { document.getElementById('offline').hidden = on; }

export async function refresh() {
  app.data = await api('GET', '/api/state');
  render();
}

/** Escribe y vuelve a leer. */
export async function send(method, url, body) {
  const out = await api(method, url, body);
  await refresh();
  return out;
}

let toastTimer;
export function toast(text, undo) {
  const el = document.getElementById('toast');
  el.innerHTML = html`<span>${text}</span>${undo ? html`<button>Deshacer</button>` : ''}`;
  el.hidden = false;
  clearTimeout(toastTimer);
  const button = el.querySelector('button');
  if (button) button.onclick = () => { el.hidden = true; undo().catch(fail); };
  toastTimer = setTimeout(() => { el.hidden = true; }, 4000);
}
export const fail = (err) => toast(err.message);

export const go = (hash) => { location.hash = hash; };

// Actualiza la página sin recrear los nodos: el campo en el que se escribe conserva
// foco, cursor y la composición del teclado del móvil.
function patch(from, to) {
  const before = [...from.childNodes];
  [...to.childNodes].forEach((next, i) => {
    const node = before[i];
    if (!node) return from.append(next);
    if (node.nodeName !== next.nodeName) return node.replaceWith(next);
    if (node.nodeType !== Node.ELEMENT_NODE) {
      if (node.nodeValue !== next.nodeValue) node.nodeValue = next.nodeValue;
      return;
    }
    for (const { name } of [...node.attributes]) if (!next.hasAttribute(name)) node.removeAttribute(name);
    for (const { name, value } of next.attributes) if (node.getAttribute(name) !== value) node.setAttribute(name, value);
    const value = next.value;
    patch(node, next);
    if ((node.nodeName === 'INPUT' || node.nodeName === 'SELECT') && node.value !== value) node.value = value;
  });
  before.slice(to.childNodes.length).forEach((node) => node.remove());
}

export function render() {
  if (!app.data) return;
  const screen = me() ? (screens[app.route.path] ?? screens['']) : screens.quien;
  const template = document.createElement('template');
  template.innerHTML = html`${screen()}${app.sheet ? app.sheet() : ''}`;
  patch(document.getElementById('app'), template.content);
}

export const nav = (current) => html`<nav class="nav" aria-label="Secciones">
  <a href="#/" ${current === 'compra' ? html`aria-current="page"` : ''}>Compra</a>
  <a href="#/menus" ${current === 'menus' ? html`aria-current="page"` : ''}>Menús</a></nav>`;

export const sheet = (title, content) => html`<div class="sheet" data-act="closeSheet">
  <div role="dialog" aria-modal="true" aria-label="${title}">
    <div class="between"><strong class="name">${title}</strong>
      <button class="icon-btn" data-act="closeSheet" aria-label="Cerrar">${icons.close}</button></div>
    ${content}</div></div>`;

actions.closeSheet = (_, event) => {
  // El fondo cierra; los toques dentro del panel no.
  const el = event.target.closest('[data-act]');
  if (el.classList.contains('sheet') && event.target !== el) return;
  app.sheet = null;
  render();
};
actions.back = () => history.length > 1 ? history.back() : go('#/');

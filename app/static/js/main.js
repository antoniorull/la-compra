// Arranque: rutas, eventos y sincronización entre dispositivos.
import { app, actions, inputs, api, refresh, render, fail } from './core.js';
import './compra.js';
import './menus.js';
import './admin.js';

function readRoute() {
  const [path, query] = location.hash.replace(/^#\/?/, '').split('?');
  const [name, id] = path.split('/');
  const params = new URLSearchParams(query);
  if (id) params.set('id', id);
  app.route = { path: name, params };
  app.ui = {};
  app.sheet = null;
}

const run = (name, data, event) => Promise.resolve()
  .then(() => actions[name]?.(data, event))
  .catch((err) => { fail(err); refresh().catch(() => {}); });

document.addEventListener('click', (event) => {
  const el = event.target.closest('[data-act]');
  if (el && !el.disabled) run(el.dataset.act, el.dataset, event);
});
document.addEventListener('submit', (event) => {
  event.preventDefault();
  run(event.target.dataset.submit, event.target.dataset, event);
});
document.addEventListener('input', (event) => {
  const el = event.target.closest('[data-input]');
  if (el) inputs[el.dataset.input]?.(el.value, el.dataset);
});

window.addEventListener('hashchange', () => {
  readRoute();
  render();
  const main = document.querySelector('main');
  if (main) main.scrollTop = 0;
});

// Cada 3 s se pregunta si alguien ha cambiado algo.
let busy = false;
async function sync() {
  if (busy || document.hidden) return;
  busy = true;
  try {
    const { version, today } = await api('GET', '/api/version');
    if (!app.data || version !== app.data.version || today !== app.data.today) await refresh();
  } catch {
    // El aviso «Sin conexión» ya está a la vista.
  } finally {
    busy = false;
  }
}
document.addEventListener('visibilitychange', sync);
window.addEventListener('online', sync);
setInterval(sync, 3000);

readRoute();
sync();

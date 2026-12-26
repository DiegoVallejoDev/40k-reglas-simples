import { PHASE_ORDER } from './data.js';
const listeners = new Set();
const LAST_PHASE_KEY = '40k-11e-last-phase';

export function parseRoute() {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const [name, ...params] = raw ? raw.split('/') : ['fase', localStorage.getItem(LAST_PHASE_KEY)];
  const decoded = params.map(decodeURIComponent);
  if (name === 'fase' || name === 'estratagemas') {
    return { name, params: [PHASE_ORDER.includes(decoded[0]) ? decoded[0] : 'mando'] };
  }
  return { name, params: decoded };
}

export function navigate(path) {
  const normalized = path.startsWith('#') ? path : `#/${path.replace(/^\/+/, '')}`;
  if (window.location.hash === normalized) {
    emit();
  } else {
    window.location.hash = normalized;
  }
}

export function onRouteChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function emit() {
  const route = parseRoute();
  listeners.forEach((listener) => listener(route));
}

window.addEventListener('hashchange', emit);

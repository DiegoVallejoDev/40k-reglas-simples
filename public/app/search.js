import { displayLabel, getAllNodes, isRenderable } from './data.js';

let index = [];
const HISTORY_KEY = '40k-11e-search-history';

function normalize(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\[\]]/g, '')
    .toLowerCase();
}

function searchableText(node) {
  return [
    node.cita,
    node.titulo,
    node.nombre,
    node.etiqueta,
    node.texto,
    node.definicion,
    node.cuando,
    node.blanco,
    node.efecto,
    node.restricciones,
    node.nota,
    ...(node.tipo === 'tabla' ? node.pasos || [] : []),
    ...(node.filas || []).flatMap((row) => Object.keys(node.columnas).map((key) => row[key])),
  ]
    .filter(Boolean)
    .join(' ');
}

export function buildSearchIndex() {
  index = getAllNodes()
    .filter((node) => node.tipo !== 'fila')
    .map((node) => ({
      node,
      label: normalize(displayLabel(node)),
      text: normalize(searchableText(node)),
    }));
}

export function search(query, mode = 'mesa') {
  const normalized = normalize(query).trim();
  if (!normalized) return [];
  function rank({ node, label }) {
    if (label === normalized || node.cita === normalized) return 0;
    if (label.includes(normalized)) return 1;
    return 2;
  }
  return index
    .filter(({ node, text }) => isRenderable(node, mode) && text.includes(normalized))
    .sort((a, b) => rank(a) - rank(b))
    .map(({ node }) => node);
}

export function getHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
  } catch {
    return [];
  }
}

export function remember(query) {
  const value = query.trim();
  if (!value) return;
  const next = [value, ...getHistory().filter((item) => item !== value)].slice(0, 6);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
}

export function normalizeSearch(value) {
  return normalize(value);
}

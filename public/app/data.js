const DATA_FILES = {
  rules: './data/rules.json',
  abilities: './data/abilities.json',
  stratagems: './data/stratagems.json',
  keywords: './data/keywords.json',
  tables: './data/tables.json',
  formulas: './data/formulas.json',
};

let dataCache;
let nodeIndex;

export async function loadData() {
  if (dataCache) return dataCache;
  const entries = await Promise.all(
    Object.entries(DATA_FILES).map(async ([key, url]) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`No se pudo cargar ${url}: ${response.status}`);
      return [key, await response.json()];
    }),
  );
  dataCache = Object.fromEntries(entries);
  nodeIndex = new Map();
  indexData(dataCache.rules.reglas, 'regla');
  indexData(dataCache.rules.actualizaciones, 'actualizacion');
  indexData(dataCache.rules.no_confirmados, 'regla');
  indexData(dataCache.abilities.habilidades, 'habilidad');
  indexData(dataCache.stratagems.estratagemas, 'estratagema');
  indexData(dataCache.keywords.claves, 'clave');
  indexData(dataCache.tables.tablas, 'tabla');
  return dataCache;
}

function indexData(nodes, type) {
  nodes.forEach((node) => {
    nodeIndex.set(node.id, { ...node, tipo: type });
    if (type === 'regla' && Array.isArray(node.pasos)) indexData(node.pasos, 'paso');
    if (Array.isArray(node.filas)) {
      node.filas.forEach((row) => nodeIndex.set(row.id, { ...row, tipo: 'fila' }));
    }
  });
}

export function getNode(id) {
  if (nodeIndex?.has(id)) return nodeIndex.get(id);
  return [...(nodeIndex?.values() || [])].find((node) => node.cita === id);
}

export function getAllNodes() {
  return [...(nodeIndex?.values() || [])];
}

const TYPE_LABELS = {
  regla: 'Regla',
  actualizacion: 'Actualización',
  habilidad: 'Habilidad',
  estratagema: 'Estratagema',
  clave: 'Clave',
  tabla: 'Tabla',
  paso: 'Paso',
  fila: 'Fila de tabla',
};

const TYPE_LABELS_PLURAL = {
  regla: 'Reglas',
  actualizacion: 'Actualizaciones',
  habilidad: 'Habilidades',
  estratagema: 'Estratagemas',
  clave: 'Claves',
  tabla: 'Tablas',
  paso: 'Pasos',
  fila: 'Filas de tabla',
};

export function displayLabel(node) {
  if (!node) return 'Contenido sin título';
  const label = node.titulo || node.nombre || node.etiqueta;
  if (label) return label;
  if (node.tipo && TYPE_LABELS[node.tipo]) return TYPE_LABELS[node.tipo];
  return 'Contenido sin título';
}

export function displayTypeLabel(type, plural = false) {
  const labels = plural ? TYPE_LABELS_PLURAL : TYPE_LABELS;
  return labels[type] || 'Contenido';
}

export function getData() {
  return dataCache;
}

export const PHASE_LABELS = {
  mando: 'Mando',
  movimiento: 'Movimiento',
  disparo: 'Disparo',
  carga: 'Carga',
  combate: 'Combate',
};
export const PHASE_ORDER = Object.keys(PHASE_LABELS);

// These paragraphs explain choices within a step, not additional turns in the sequence.
const STEP_OPTIONS = {
  '09.02': ['09.04', '09.05', '09.06', '09.07'],
  10.02: ['10.04', '10.05', '10.06', '10.07'],
  11.02: ['11.04'],
  12.02: ['12.03'],
  12.04: ['12.05', '12.06'],
  12.07: ['12.08'],
};

export function phaseSequence(phase, mode) {
  const steps = getPhaseRule(phase).pasos.filter((step) => isRenderable(step, mode));
  const options = Object.values(STEP_OPTIONS).flat();
  return steps
    .filter((step) => !options.includes(step.id))
    .map((step) => ({
      ...step,
      options: steps.filter((item) => STEP_OPTIONS[step.id]?.includes(item.id)),
    }));
}

// Older saves may point directly at a choice now grouped under its parent step.
export function activePhaseStep(steps, id) {
  return (
    steps.find((item) => item.id === id || item.options.some((option) => option.id === id)) ||
    steps[0]
  );
}

export function getPhaseRule(phase) {
  const ids = {
    mando: '08',
    movimiento: '09',
    disparo: '10',
    carga: '11',
    combate: '12',
  };
  return getNode(ids[phase]);
}

export function getTable(id) {
  return getNode(`tabla:${id}`) || getNode(id);
}

export function isRenderable(node, mode) {
  return mode === 'estudio' || node?.no_confirmado !== true;
}

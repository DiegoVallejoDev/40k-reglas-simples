import { loadData, getData, getPhaseRule } from './data.js';
import { navigate, onRouteChange, parseRoute } from './router.js';
import {
  addPm,
  changeVp,
  formatCount,
  getMode,
  getState,
  setMode,
  setPhase,
  setTurno,
  spendPm,
  subscribe,
  targetWasUsed,
  undo,
  reset,
} from './state.js';
import { buildSearchIndex } from './search.js';
import { bindViewEvents, renderRoute } from './views.js';
import { closeSheets, initSheets } from './sheets.js';

const PHASE_ORDER = ['mando', 'movimiento', 'disparo', 'carga', 'combate'];
const PHASE_NAMES = {
  mando: 'Mando',
  movimiento: 'Movimiento',
  disparo: 'Disparo',
  carga: 'Carga',
  combate: 'Combate',
};

const viewRoot = document.getElementById('view-root');
const liveRegion = document.getElementById('live-region');
const resetDialog = document.getElementById('reset-dialog');
let currentRoute;
let loaded = false;

init();

async function init() {
  try {
    await loadData();
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('./sw.js')
        .catch((error) => console.warn('SW:', error.message));
    }
    buildSearchIndex();
    initSheets();
    setupGlobalEvents();
    const initialRoute = parseRoute();
    if (initialRoute.name === 'fase') {
      syncPhaseFromRoute(initialRoute.params[0] || 'mando');
    }
    subscribe(() => {
      updateHeader();
      if (loaded) render({ focus: false });
    });
    loaded = true;
    render();
  } catch (error) {
    viewRoot.innerHTML = `<section class="empty-state"><h1>No se pudieron cargar las reglas</h1><p>${escapeHtml(error.message)}</p></section>`;
    console.error(error);
  }
}

function setupGlobalEvents() {
  document.getElementById('mode-toggle').addEventListener('click', () => {
    const next = getMode() === 'mesa' ? 'estudio' : 'mesa';
    setMode(next);
    applyMode();
    announce(next === 'mesa' ? 'Modo Mesa activado' : 'Modo Estudio activado');
    render();
  });
  const menuButton = document.getElementById('menu-button');
  const secondaryNav = document.getElementById('secondary-nav');
  const closeMenu = () => {
    menuButton.setAttribute('aria-expanded', 'false');
    secondaryNav.hidden = true;
  };
  menuButton.addEventListener('click', () => {
    const expanded = menuButton.getAttribute('aria-expanded') === 'true';
    menuButton.setAttribute('aria-expanded', String(!expanded));
    secondaryNav.hidden = expanded;
  });
  document.addEventListener('pointerdown', (event) => {
    if (
      !secondaryNav.hidden &&
      !secondaryNav.contains(event.target) &&
      !menuButton.contains(event.target)
    ) {
      closeMenu();
    }
  });
  secondaryNav.addEventListener('click', (event) => {
    if (!event.target.closest('a')) return;
    menuButton.setAttribute('aria-expanded', 'false');
    secondaryNav.hidden = true;
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !secondaryNav.hidden) closeMenu();
    if (event.target.matches('input, textarea, select')) return;
    const phases = ['mando', 'movimiento', 'disparo', 'carga', 'combate'];
    if (
      !event.ctrlKey &&
      !event.altKey &&
      !event.metaKey &&
      !event.shiftKey &&
      event.key >= '1' &&
      event.key <= '5'
    ) {
      navigate(`fase/${phases[Number(event.key) - 1]}`);
    }
  });
  resetDialog.addEventListener('close', () => {
    if (resetDialog.returnValue === 'confirm') {
      reset();
      announce('Marcador reiniciado');
    }
    resetDialog.returnValue = '';
  });
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    let pressedOutside = false;
    const outside = (event) => {
      const rect = resetDialog.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };
    resetDialog.addEventListener('pointerdown', (event) => {
      pressedOutside = outside(event);
    });
    resetDialog.addEventListener('pointerup', (event) => {
      if (pressedOutside && outside(event)) resetDialog.close();
    });
  }
  onRouteChange((route) => {
    currentRoute = route;
    closeSheets();
    if (route.name === 'fase') {
      syncPhaseFromRoute(route.params[0] || 'mando');
    }
    render({ focus: true });
  });
}

function render(options = { focus: true }) {
  if (!loaded) return;
  const focused = options.focus ? null : getFocusDescriptor();
  currentRoute ||= parseRoute();
  applyMode();
  viewRoot.innerHTML = renderRoute(currentRoute);
  bindViewEvents(viewRoot, handleAction);
  updateActivePhase(currentRoute);
  updateHeader();
  if (options.focus) {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    document.getElementById('main-content').focus({ preventScroll: true });
  } else {
    restoreFocus(focused);
  }
}

function handleAction(action, button) {
  const state = getState();
  if (action === 'open-stratagems') {
    navigate(`estratagemas/${button.dataset.phase}`);
    return;
  }
  if (action === 'select-step') {
    const phase = currentRoute?.params[0] || state.fase || 'mando';
    setPhase(phase, button.dataset.step);
    announce('Paso activo actualizado');
    return;
  }
  if (action === 'advance-step') {
    const phase = button.dataset.phase || currentRoute?.params[0] || state.fase || 'mando';
    const steps = getPhaseRule(phase)?.pasos || [];
    const currentIndex = steps.findIndex((step) => step.id === state.paso);
    const activeIndex = currentIndex < 0 ? 0 : currentIndex;
    const nextStep = steps[Math.min(activeIndex + 1, steps.length - 1)] || steps[0];
    if (activeIndex >= steps.length - 1) {
      if (phase === 'combate') {
        navigate('dashboard');
        announce('Fase completada. Marcador abierto para terminar el turno.');
      } else {
        const nextPhase = PHASE_ORDER[PHASE_ORDER.indexOf(phase) + 1] || 'mando';
        navigate(`fase/${nextPhase}`);
        announce(`Fase completada. Fase activa: ${PHASE_NAMES[nextPhase]}.`);
      }
      return;
    }
    if (nextStep) {
      setPhase(phase, nextStep.id);
      announce(
        nextStep.id === state.paso
          ? 'Ya estás en el último paso de la fase'
          : `Paso activo: ${nextStep.titulo || nextStep.nombre}`,
      );
    }
    return;
  }
  if (action === 'end-turn') {
    setTurno(state.turno === 'tu_turno' ? 'turno_rival' : 'tu_turno');
    setPhase('mando', '08.01');
    announce('Turno actualizado');
    return;
  }
  if (action === 'add-pm') {
    addPm('tu', 1);
    announce('Punto de mando añadido');
    return;
  }
  if (action === 'pm-down') {
    addPm('tu', -1);
    announce('Punto de mando retirado');
    return;
  }
  if (
    action === 'vp-tu-up' ||
    action === 'vp-tu-down' ||
    action === 'vp-rival-up' ||
    action === 'vp-rival-down'
  ) {
    const player = action.includes('rival') ? 'rival' : 'tu';
    const amount = action.endsWith('up') ? 1 : -1;
    changeVp(player, amount);
    announce(
      `${amount > 0 ? 'Punto de victoria añadido' : 'Punto de victoria retirado'} para ${player === 'tu' ? 'ti' : 'el rival'}`,
    );
    return;
  }
  if (action === 'reset-game') {
    resetDialog.showModal();
    return;
  }
  if (action === 'undo') {
    undo();
    announce('Última acción deshecha');
    return;
  }
  if (action === 'use-stratagem') {
    const stratagem = getData().stratagems.estratagemas.find(
      (item) => item.id === button.dataset.id,
    );
    const phase = currentRoute?.params[0] || 'mando';
    const selectedTarget = document.querySelector('[data-strat-target]')?.value.trim();
    const target = selectedTarget || stratagem.blanco;
    if (selectedTarget && targetWasUsed(selectedTarget, phase)) {
      announce('Esa unidad ya fue blanco de otra estratagema en esta fase.');
      return;
    }
    if (spendPm(stratagem.pm, stratagem.id, phase, target, stratagem.nombre)) {
      announce(
        `${stratagem.nombre} usada. ${formatCount(stratagem.pm, 'PM gastado', 'PM gastados')}.`,
      );
    }
  }
}

function phaseRuleId(phase) {
  return (
    { mando: '08', movimiento: '09', disparo: '10', carga: '11', combate: '12' }[phase] || '08'
  );
}

function syncPhaseFromRoute(phase) {
  const state = getState();
  const ruleId = phaseRuleId(phase);
  if (state.fase !== phase || !state.paso?.startsWith(`${ruleId}.`)) {
    setPhase(phase, `${ruleId}.01`);
  }
}

function getFocusDescriptor() {
  const element = document.activeElement;
  if (!element || element === document.body) return null;
  return {
    id: element.id,
    action: element.dataset?.action,
    actionId: element.dataset?.id,
    name: element.getAttribute('name'),
  };
}

function restoreFocus(descriptor) {
  if (!descriptor) return;
  let element = descriptor.id ? document.getElementById(descriptor.id) : null;
  if (!element && descriptor.action) {
    element = viewRoot.querySelector(
      `[data-action="${descriptor.action}"]${descriptor.actionId ? `[data-id="${descriptor.actionId}"]` : ''}`,
    );
  }
  if (!element && descriptor.name) element = viewRoot.querySelector(`[name="${descriptor.name}"]`);
  element?.focus({ preventScroll: true });
}

function updateActivePhase(route) {
  const phase =
    route.name === 'fase' ? route.params[0] : route.name === 'estratagemas' ? route.params[0] : '';
  document.querySelectorAll('.phase-link').forEach((link) => {
    const active = link.dataset.phase === phase;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  const searchLink = document.querySelector('.phase-tool-link');
  const searchActive = route.name === 'buscar';
  searchLink?.classList.toggle('active', searchActive);
  if (searchActive) searchLink?.setAttribute('aria-current', 'page');
  else searchLink?.removeAttribute('aria-current');
}

function updateHeader() {
  const state = getState();
  document.getElementById('round-status').textContent = `R${state.ronda}`;
  document.getElementById('turn-status').textContent = state.turno === 'tu_turno' ? 'TÚ' : 'RIVAL';
  document
    .querySelector('.game-status')
    ?.setAttribute(
      'aria-label',
      `Abrir marcador: ronda ${state.ronda}, ${state.turno === 'tu_turno' ? 'tu turno' : 'turno rival'}, ${state.pm.tu} puntos de mando y ${state.pv.tu} puntos de victoria contra ${state.pv.rival} del rival`,
    );
  document.getElementById('cp-status').textContent = state.pm.tu;
  document.getElementById('vp-status').textContent = `${state.pv.tu}/${state.pv.rival}`;
  const mode = getMode();
  const toggle = document.getElementById('mode-toggle');
  toggle.setAttribute('aria-pressed', String(mode === 'estudio'));
  toggle.querySelector('.mode-toggle-label').textContent = mode === 'estudio' ? 'ESTUDIO' : 'MESA';
  toggle.querySelector('.mode-toggle-icon').textContent = mode === 'estudio' ? '☀' : '☾';
}

function applyMode() {
  const study = getMode() === 'estudio';
  document.documentElement.classList.toggle('mode-study', study);
  document.title = study ? '40k Reglas — Modo Estudio' : '40k Reglas — Modo Mesa';
}

function announce(message) {
  liveRegion.textContent = '';
  requestAnimationFrame(() => {
    liveRegion.textContent = message;
  });
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

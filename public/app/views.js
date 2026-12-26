import {
  displayLabel,
  displayTypeLabel,
  getData,
  getNode,
  getPhaseRule,
  getTable,
  PHASE_LABELS,
  PHASE_ORDER,
  phaseSequence,
  activePhaseStep,
  isRenderable,
} from './data.js';
import {
  getMode,
  getState,
  canUndo,
  getUndoLabel,
  targetWasUsed,
  wasStratagemUsed,
} from './state.js';
import { getHistory, remember, search } from './search.js';

function icon(name) {
  return `<svg class="icon" aria-hidden="true"><use href="#${name}"/></svg>`;
}

const PHASE_TABLES = {
  mando: ['acobardamiento'],
  movimiento: ['coherencia', 'reservas'],
  disparo: ['herir', 'salvaciones', 'criticos', 'cobertura'],
  carga: ['coherencia'],
  combate: ['herir', 'criticos'],
};

export function renderRoute(route) {
  if (route.name === 'fase') return renderPhase(route.params[0] || 'mando');
  if (route.name === 'dashboard') return renderDashboard();
  if (route.name === 'chuleta') return renderCheatSheet();
  if (route.name === 'buscar') return renderSearch();
  if (route.name === 'estudio') return renderStudyIndex();
  if (route.name === 'glosario') return renderGlossary();
  if (route.name === 'regla') return renderFullRule(route.params[0]);
  if (route.name === 'estratagemas') return renderStratagems(route.params[0] || 'mando');
  if (route.name === 'roster') return renderRoster();
  return renderDashboard();
}

function renderDashboard() {
  const state = getState();
  const phase = state.fase || 'mando';
  const visibleSteps = phaseSequence(phase, getMode());
  const activeStep = activePhaseStep(visibleSteps, state.paso);
  const warnings = state.unidades.filter(
    (unit) => unit.efectivos && unit.bajas >= Math.ceil(unit.efectivos / 2),
  );
  return `
    <section class="view dashboard-view">
      <header class="view-header compact-header">
        <div><p class="eyebrow">Modo Mesa · Control</p><h1>Marcador</h1></div>
        <span class="citation">08.02 · 08.03</span>
      </header>
      <div class="scoreboard" aria-label="Estado actual de la partida">
        <div class="score-cell"><span>Ronda</span><strong>R${state.ronda}</strong></div>
        <div class="score-cell"><span>Turno</span><strong>${state.turno === 'tu_turno' ? 'Tú' : 'Rival'}</strong></div>
        <div class="score-cell"><span>PM</span><strong>${state.pm.tu}</strong></div>
        <div class="score-cell"><span>PV</span><strong>${state.pv.tu} / ${state.pv.rival}</strong></div>
      </div>
      <div class="turn-actions">
        <button class="primary-button" data-action="end-turn">Fin turno</button>
        ${canUndo() ? `<button class="undo-button" data-action="undo">↶ ${escapeHtml(getUndoLabel())}</button>` : ''}
      </div>
      <div class="score-controls" aria-label="Ajustar puntos">
        <div class="score-control"><div class="score-control-label"><span>PM</span><strong>${state.pm.tu}</strong></div><div class="score-stepper"><button type="button" data-action="pm-down" aria-label="Restar un punto de mando" ${state.pm.tu === 0 ? 'disabled' : ''}>−</button><button type="button" data-action="add-pm" aria-label="Añadir un punto de mando">+</button></div></div>
        <div class="score-control"><div class="score-control-label"><span>PV tú</span><strong>${state.pv.tu}</strong></div><div class="score-stepper"><button type="button" data-action="vp-tu-down" aria-label="Restar un punto de victoria propio" ${state.pv.tu === 0 ? 'disabled' : ''}>−</button><button type="button" data-action="vp-tu-up" aria-label="Añadir un punto de victoria propio">+</button></div></div>
        <div class="score-control"><div class="score-control-label"><span>PV rival</span><strong>${state.pv.rival}</strong></div><div class="score-stepper"><button type="button" data-action="vp-rival-down" aria-label="Restar un punto de victoria rival" ${state.pv.rival === 0 ? 'disabled' : ''}>−</button><button type="button" data-action="vp-rival-up" aria-label="Añadir un punto de victoria rival">+</button></div></div>
      </div>
      <article class="dashboard-card current-phase-card">
        <div class="card-header"><div><p class="eyebrow">Fase actual</p><h2>${escapeHtml(PHASE_LABELS[phase])}</h2></div><a class="primary-button" href="#/fase/${phase}">Abrir fase</a></div>
        <ol class="active-steps">${visibleSteps
          .map(
            (step) =>
              `<li class="active-step ${step.id === activeStep.id ? 'active' : ''}"><span class="phase-number">${escapeHtml(visibleSteps.indexOf(step) + 1)}</span><span>${escapeHtml(displayLabel(step))}</span><span class="citation">${escapeHtml(step.cita)}</span></li>`,
          )
          .join('')}</ol>
      </article>
      ${warnings.length && state.turno === 'tu_turno' ? `<article class="dashboard-card warning-card"><h2>Acobardamiento pendiente</h2><p>Estas unidades están a mitad de efectivos o por debajo: ${warnings.map((unit) => escapeHtml(unit.nombre)).join(', ')}.</p><span class="citation">08.03</span></article>` : ''}
      <nav class="quick-links" aria-label="Consultas frecuentes"><a href="#/chuleta">Chuleta</a><a href="#/buscar">Buscar regla</a><a href="#/estratagemas/${phase}">Estratagemas</a></nav>
      <button class="reset-button" type="button" data-action="reset-game">Reiniciar marcador</button>
    </section>
  `;
}

function renderPhase(phase) {
  const label = PHASE_LABELS[phase] || PHASE_LABELS.mando;
  const rule = getPhaseRule(phase) || getPhaseRule('mando');
  const state = getState();
  const visibleSteps = phaseSequence(phase, getMode());
  const activeStep = activePhaseStep(visibleSteps, state.paso);
  const activeIndex = visibleSteps.indexOf(activeStep);
  const isFinalStep = activeIndex === visibleSteps.length - 1;
  const advanceLabel = isFinalStep
    ? phase === 'combate'
      ? 'Abrir marcador'
      : 'Siguiente fase'
    : 'Siguiente paso';
  const chips = getData().abilities.habilidades.filter(
    (ability) => ability.fase.includes(phase) || ability.fase.includes('cualquiera'),
  );
  const tables = (PHASE_TABLES[phase] || []).map(getTable).filter(Boolean);
  return `
    <section class="view phase-view" data-current-phase="${phase}">
      <header class="phase-header">
        <p class="eyebrow">Fase ${PHASE_ORDER.indexOf(phase) + 1} de 5</p>
        <h1>${label}</h1>
        <a class="rule-link" href="#/regla/${rule.id}">${icon('book')} Regla ${rule.cita} · pág. ${rule.pagina}</a>
      </header>
      ${
        getMode() === 'estudio'
          ? `
        <div class="phase-brief">
          <p>${escapeHtml(rule.texto)}</p>
          <nav class="quick-links" aria-label="Aprender a jugar">
            <a href="#/estudio">${icon('book')} Índice de reglas</a>
            <a href="#/glosario">Glosario</a>
          </nav>
        </div>`
          : ''
      }
      <div class="phase-layout">
        <section class="sequence">
          <h2 class="chapter-heading">${icon('steps')} Secuencia <span class="progress">Paso ${activeIndex + 1} de ${visibleSteps.length}</span></h2>
          <ol class="phase-steps">
            ${visibleSteps.map((step, index) => renderStep(step, index, activeIndex)).join('')}
          </ol>
          <div class="phase-actions">
            <button class="primary-button" data-action="advance-step" data-phase="${phase}">${advanceLabel} ${icon('arrow')}</button>
            <a class="secondary-button" href="#/estratagemas/${phase}">${icon('cards')} Estratagemas</a>
          </div>
        </section>
        <section class="reference">
          <h2 class="chapter-heading">${icon('dice')} Consulta rápida</h2>
          <div class="formula-list">
            ${getData().formulas.fases[phase].formulas.map(renderFormula).join('')}
          </div>
          <div class="table-links">
            ${tables.map((table) => `<button type="button" data-ref="${table.id}">${icon('book')} ${escapeHtml(table.nombre)} ${icon('next')}</button>`).join('')}
          </div>
          <details class="phase-tools"><summary>Habilidades de la fase</summary>
            <div class="ability-list">${chips.map((ability) => `<button type="button" class="chip" data-ref="${escapeAttr(ability.id)}">${escapeHtml(displayLabel(ability))}</button>`).join('')}</div>
          </details>
        </section>
      </div>
    </section>
  `;
}

function renderFormula(formula) {
  const references = (getMode() === 'estudio' ? formula.ver_tambien || [] : [])
    .map((ref) => {
      const node = getNode(ref);
      if (!node) return '';
      return `<button class="formula-reference" type="button" data-ref="${escapeAttr(ref)}">${escapeHtml(displayLabel(node))}</button>`;
    })
    .join('');
  return `
    <article class="formula-tile">
      <button class="formula-main" type="button" data-ref="${escapeAttr(formula.cita)}">
        <span class="formula-title">${escapeHtml(formula.titulo)}</span>
        <strong class="formula-expression">${escapeHtml(formula.formula)}</strong>
        ${icon('next')}
      </button>
      ${references ? `<div class="formula-links"><span>Ver también:</span>${references}</div>` : ''}
    </article>
  `;
}

function renderStep(step, index, activeIndex) {
  const active = index === activeIndex;
  const title = displayLabel(step).replace(/de la fase de .+$/, 'de la fase');
  return `
    <li class="step-item ${active ? 'active' : ''}">
      <button class="step-toggle" type="button" data-action="toggle-step" ${active ? 'aria-current="step"' : ''} data-step="${step.id}" aria-expanded="${active}" aria-controls="step-${index}">
        <span class="step-index">${index + 1}</span>${escapeHtml(title)}${icon('next')}
      </button>
      <div class="step-body" id="step-${index}" ${active ? '' : 'hidden'}>
        <p>${escapeHtml(step.texto)}</p>
        ${!active ? `<button class="rule-link" data-action="select-step" data-step="${step.id}">Ir a este paso ${icon('arrow')}</button>` : ''}
        ${step.options.length ? `<div class="ability-list">${step.options.map((item) => `<button class="chip" data-ref="${item.id}">${escapeHtml(displayLabel(item))}</button>`).join('')}</div>` : ''}
        ${getMode() === 'estudio' ? `<a class="rule-link" href="#/regla/${step.id}">${icon('book')} Regla ${step.cita} · pág. ${step.pagina}</a>` : ''}
      </div>
    </li>`;
}

function renderStudyStep(step) {
  return `<article class="step-card study-step-card"><div class="step-card-header"><h2>${escapeHtml(displayLabel(step))}</h2><span class="citation">${escapeHtml(step.cita)}</span></div><p>${escapeHtml(step.texto)}</p></article>`;
}

function renderTable(table) {
  return `<article class="table-card"><div class="card-header"><h3>${escapeHtml(table.nombre)}</h3><span class="citation">${escapeHtml(table.cita)}</span></div>${renderTableBody(table)}</article>`;
}

export function renderTableBody(table) {
  if (table.pasos) {
    return `<div class="table-steps">${table.pasos.map((step) => `<p>${escapeHtml(step)}</p>`).join('')}</div>`;
  }
  const rows = table.filas || [];
  const columns = Object.entries(table.columnas || {}).filter(([key]) =>
    rows.some((row) => key in row),
  );
  return `${rows.length ? `<div class="table-scroll" tabindex="0" role="region" aria-label="${escapeAttr(table.nombre)}"><table><thead><tr>${columns.map(([, label]) => `<th scope="col">${escapeHtml(label)}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr>${columns.map(([key]) => `<td>${escapeHtml(row[key])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''}${table.nota ? `<p class="source-line">${escapeHtml(table.nota)}</p>` : ''}`;
}

function renderStratagems(phase) {
  const label = PHASE_LABELS[phase] || PHASE_LABELS.mando;
  const stratagems = getData().stratagems.estratagemas.filter((stratagem) =>
    stratagem.fase.includes(phase),
  );
  const state = getState();
  const player = state.turno === 'tu_turno' ? 'tu' : 'rival';
  return `
    <section class="view stratagem-view">
      <header class="view-header compact-header"><div><p class="eyebrow">Estratagemas · ${label}</p><h1>Estratagemas</h1></div><span class="citation">15.01</span></header>
      ${canUndo() ? `<div class="dashboard-controls"><button class="undo-button" data-action="undo">↶ ${escapeHtml(getUndoLabel())}</button></div>` : ''}
      <div class="filter-row segmented-control" role="group" aria-label="Filtro de turno"><button class="filter-button active" data-strat-turn="all">Todas</button><button class="filter-button" data-strat-turn="tu_turno">Mi turno</button><button class="filter-button" data-strat-turn="turno_rival">Rival</button></div>
      <details class="target-filter"><summary>Filtrar por unidad objetivo</summary><label class="source-line" for="target-filter">Nombre o identificador</label><input class="search-input" id="target-filter" data-strat-target placeholder="Ej. Intercesores"></details>
      <div class="stratagem-list" data-strat-list data-phase="${phase}" data-player="${player}">${stratagems.map((stratagem) => renderStratagem(stratagem, phase)).join('')}</div>
    </section>
  `;
}

function renderStratagem(stratagem, phase) {
  const state = getState();
  const used = wasStratagemUsed(stratagem.id, phase);
  const insufficient = state.pm.tu < stratagem.pm;
  const momentAllowed =
    stratagem.momento.tipo === 'cualquiera' || stratagem.momento.tipo === state.turno;
  const reason = used
    ? 'Ya usada en esta fase (15.01).'
    : insufficient
      ? `Necesitas ${stratagem.pm} PM.`
      : !momentAllowed
        ? state.turno === 'tu_turno'
          ? 'Solo puede usarse durante el turno rival.'
          : 'Solo puede usarse durante tu turno.'
        : '';
  const showFlavor = getMode() === 'estudio';
  const status = reason || 'Disponible';
  return `
    <article class="stratagem-card ${reason ? 'ineligible' : ''} ${used ? 'used' : ''}" data-stratagem-id="${escapeAttr(stratagem.id)}" data-momento="${stratagem.momento.tipo}" data-cost="${stratagem.pm}" data-target="${escapeAttr(stratagem.blanco)}" data-used="${used}">
      <div class="stratagem-title-row"><div><h2>${escapeHtml(stratagem.nombre)}</h2><p class="stratagem-timing">${escapeHtml(stratagem.momento.paso)}</p></div><span class="pm-cost">${stratagem.pm} PM</span></div>
      <div class="stratagem-status ${reason ? 'blocked' : 'ready'}">${escapeHtml(status)}</div>
      <div class="stratagem-facts">
        <section class="strat-fact"><h3>Cuándo</h3><p>${escapeHtml(stratagem.cuando)}</p></section>
        <section class="strat-fact"><h3>Blanco</h3><p>${escapeHtml(stratagem.blanco)}</p></section>
        <section class="strat-fact effect"><h3>Efecto</h3><p>${escapeHtml(stratagem.efecto)}</p></section>
        ${stratagem.restricciones ? `<details class="stratagem-restrictions"><summary>Restricciones</summary><p>${escapeHtml(stratagem.restricciones)}</p></details>` : ''}
      </div>
      <div class="stratagem-actions"><span class="citation">${stratagem.cita}</span><button class="primary-button" data-action="use-stratagem" data-id="${escapeAttr(stratagem.id)}" ${reason ? 'disabled' : ''}>Usar · −${stratagem.pm} PM</button></div>
      ${showFlavor ? `<div class="flavor-text"><p class="source-line">${escapeHtml(stratagem.flavor)}</p></div>` : ''}
    </article>
  `;
}

function renderCheatSheet() {
  return `<section class="view"><header class="view-header"><div><p class="eyebrow">Referencia</p><h1>Tablas de consulta</h1></div><span class="citation">05 · 13 · 14 · 20</span></header><div class="table-grid">${getData()
    .tables.tablas.filter((table) => isRenderable(table, getMode()))
    .map(renderTable)
    .join('')}</div></section>`;
}

function renderSearch() {
  const history = getHistory();
  const suggestions = history.length
    ? history
    : ['cobertura', 'herir', 'salvación', 'acobardamiento', 'carga'];
  return `
    <section class="view search-view">
      <header class="view-header"><h1>Buscar reglas</h1></header>
      <form class="search-form" data-search-form>
        <label class="sr-only" for="rules-search">Palabra o número de regla</label>
        <input type="search" class="search-input" id="rules-search" name="query" placeholder="Ej. cobertura, 08.03…" autocomplete="off" enterkeyhint="search" />
        <button class="primary-button" type="submit">Buscar</button>
      </form>
      <div class="search-history">
        <span class="eyebrow">${history.length ? 'Recientes' : 'Sugeridas'}</span>
        ${suggestions.map((term) => `<button class="chip" type="button" data-history="${escapeAttr(term)}">${escapeHtml(term)}</button>`).join('')}
        <nav class="quick-links" aria-label="Explorar reglas">
          <a href="#/chuleta">Tablas de consulta</a>
          <a href="#/estudio">Índice de reglas</a>
          <a href="#/glosario">Glosario</a>
        </nav>
      </div>
      <div class="search-groups" data-search-results></div>
    </section>`;
}

function renderStudyIndex() {
  const sections = getData().rules.reglas.filter((section) => isRenderable(section, getMode()));
  const basics = ['01.05', '01.04', '02.02', '07.02'];
  return `
    <section class="view">
      <header class="view-header"><h1>Índice de reglas</h1></header>
      <section>
        <h2 class="chapter-heading">${icon('book')} Primera partida</h2>
        <div class="ability-list">
          ${basics.map((id) => `<button class="chip" data-ref="${id}">${escapeHtml(displayLabel(getNode(id)))}</button>`).join('')}
        </div>
      </section>
      <div class="study-grid">
        ${sections
          .map(
            (section) => `
          <article class="study-section">
            <a href="#/regla/${section.id}">
              <span>${escapeHtml(section.id)} · ${escapeHtml(displayLabel(section))}</span>
              <span class="citation">pág. ${section.pagina}</span>
            </a>
          </article>`,
          )
          .join('')}
      </div>
      ${
        getMode() === 'estudio'
          ? `
        <details class="target-filter">
          <summary>Contenido sin confirmar</summary>
          ${getData()
            .rules.no_confirmados.map(
              (node) =>
                `<article class="unconfirmed-block"><strong>${escapeHtml(displayLabel(node))}</strong><p>${escapeHtml(node.nota)}</p></article>`,
            )
            .join('')}
        </details>`
          : ''
      }
    </section>`;
}

function renderGlossary() {
  const data = getData();
  const terms = [...data.abilities.habilidades, ...data.keywords.claves]
    .filter((node) => isRenderable(node, getMode()))
    .sort((a, b) => displayLabel(a).localeCompare(displayLabel(b), 'es'));
  return `<section class="view">
    <header class="view-header"><h1>Glosario</h1></header>
    <div class="study-grid">
      ${terms
        .map(
          (node) => `<div class="study-section">
        <button type="button" data-ref="${escapeAttr(node.id)}">
          ${escapeHtml(displayLabel(node))}
          <span class="citation">${node.no_confirmado ? 'Sin confirmar' : escapeHtml(node.cita)}</span>
        </button>
      </div>`,
        )
        .join('')}
    </div>
  </section>`;
}

function renderFullRule(id) {
  const section = getNode(id);
  if (!section)
    return '<section class="empty-state">No se encontró el contenido solicitado.</section>';
  if (section.no_confirmado && getMode() !== 'estudio') {
    return '<section class="empty-state"><h1>Contenido no disponible en Modo Mesa</h1><p>Esta afirmación no está confirmada en las fuentes suministradas.</p></section>';
  }
  if (section.tipo === 'tabla') return renderTable(section);
  if (!section.pasos) {
    return `<section class="view study-view"><header class="view-header"><div><p class="eyebrow">${escapeHtml(displayTypeLabel(section.tipo || 'regla'))}</p><h1>${escapeHtml(displayLabel(section))}</h1></div><span class="citation">${escapeHtml(section.cita || 'Sin cita')} · pág. ${section.pagina || '—'}</span></header><p>${escapeHtml(section.texto || section.definicion || section.nota || '')}</p></section>`;
  }
  return `<section class="view study-view"><header class="view-header"><div><p class="eyebrow">${escapeHtml(displayTypeLabel(section.tipo || 'regla'))}</p><h1>${escapeHtml(displayLabel(section))}</h1></div><span class="citation">${escapeHtml(section.cita)} · pág. ${section.pagina}</span></header><p>${escapeHtml(section.texto || '')}</p><div class="phase-grid">${(
    section.pasos || []
  )
    .filter((step) => isRenderable(step, getMode()))
    .map(renderStudyStep)
    .join(
      '',
    )}</div>${section.ejemplos?.length && getMode() === 'estudio' ? `<section><h2>Ejemplos</h2>${section.ejemplos.map((example) => `<p>${escapeHtml(example)}</p>`).join('')}</section>` : ''}${section.no_confirmado ? `<div class="unconfirmed-block"><div class="unconfirmed-label">Sin confirmar en las fuentes</div><p>${escapeHtml(section.nota || '')}</p></div>` : ''}</section>`;
}

function renderRoster() {
  if (getMode() !== 'estudio') {
    return '<section class="view"><header class="view-header"><div><p class="eyebrow">Modo Mesa · Ejército</p><h1>Mi ejército</h1></div></header><p class="empty-state">La gestión del ejército estará disponible en una fase posterior.</p></section>';
  }
  return `<section class="view"><header class="view-header"><div><p class="eyebrow">Modo Estudio · Ejército</p><h1>Mi ejército</h1></div><span class="citation">Sin confirmar en las fuentes</span></header><article class="unconfirmed-block"><div class="unconfirmed-label">Ejército sin validación</div><p>Las fuentes suministradas no contienen reglas de destacamentos, puntos, mejoras ni límites de lista. Esta superficie queda preparada para una fase posterior.</p></article></section>`;
}

export function bindViewEvents(root, actions) {
  root.querySelectorAll('[data-action]').forEach((button) => {
    button.addEventListener('click', () => actions(button.dataset.action, button));
  });
  root.querySelectorAll('[data-strat-turn]').forEach((button) => {
    button.addEventListener('click', () => {
      root.querySelectorAll('[data-strat-turn]').forEach((item) => item.classList.remove('active'));
      button.classList.add('active');
      filterStratagems(
        root,
        button.dataset.stratTurn,
        root.querySelector('[data-strat-target]')?.value || '',
      );
    });
  });
  root.querySelector('[data-strat-target]')?.addEventListener('input', (event) => {
    const selected = root.querySelector('.filter-button.active')?.dataset.stratTurn || 'all';
    filterStratagems(root, selected, event.target.value);
  });
  const input = root.querySelector('#rules-search');
  input?.addEventListener('input', () => renderSearchResults(root, input.value));
  root.querySelector('[data-search-form]')?.addEventListener('submit', (event) => {
    input.blur();
    event.preventDefault();
    const query = new FormData(event.currentTarget).get('query');
    remember(String(query));
    renderSearchResults(root, String(query));
  });
  root.querySelectorAll('[data-history]').forEach((button) => {
    button.addEventListener('click', () => {
      root.querySelector('[name="query"]').value = button.dataset.history;
      remember(button.dataset.history);
      renderSearchResults(root, button.dataset.history);
    });
  });
}

function filterStratagems(root, turnFilter, targetFilter) {
  const phase = root.querySelector('[data-strat-list]')?.dataset.phase || 'mando';
  root.querySelectorAll('[data-stratagem-id]').forEach((card) => {
    const momentMatch =
      turnFilter === 'all' ||
      card.dataset.momento === 'cualquiera' ||
      card.dataset.momento === turnFilter;
    const targetAlreadyUsed = targetFilter && targetWasUsed(targetFilter.trim(), phase);
    const used = card.dataset.used === 'true';
    const reason = card.querySelector('.stratagem-status');
    const stratagem = getData().stratagems.estratagemas.find(
      (item) => item.id === card.dataset.stratagemId,
    );
    const insufficient = getState().pm.tu < Number(card.dataset.cost);
    const actualMomentAllowed =
      stratagem.momento.tipo === 'cualquiera' || stratagem.momento.tipo === getState().turno;
    const failures = [];
    if (used) failures.push('Ya usada en esta fase (15.01).');
    else if (insufficient) failures.push(`Necesitas ${card.dataset.cost} PM.`);
    else if (!actualMomentAllowed) {
      failures.push(
        getState().turno === 'tu_turno'
          ? 'Solo puede usarse durante el turno rival.'
          : 'Solo puede usarse durante tu turno.',
      );
    }
    if (!momentMatch)
      failures.push(
        `El filtro requiere ${turnFilter === 'tu_turno' ? 'tu turno' : 'el turno rival'}.`,
      );
    if (targetAlreadyUsed)
      failures.push('Esa unidad ya fue blanco de otra estratagema en esta fase (15.01).');
    const shouldDim = failures.length > 0;
    card.classList.toggle('ineligible', shouldDim);
    card.classList.toggle('used', used);
    const button = card.querySelector('[data-action="use-stratagem"]');
    if (button) button.disabled = shouldDim;
    if (reason) {
      reason.textContent = failures.join(' ') || 'Disponible';
      reason.classList.toggle('blocked', failures.length > 0);
      reason.classList.toggle('ready', failures.length === 0);
    }
  });
}

function renderSearchResults(root, query) {
  const term = query.trim();
  const results = search(term, getMode());
  const container = root.querySelector('[data-search-results]');
  root.querySelector('.search-history').hidden = Boolean(term);
  if (!term) {
    container.replaceChildren();
    return;
  }
  const count = results.length
    ? `${results.length} ${results.length === 1 ? 'resultado' : 'resultados'}`
    : 'Sin resultados';
  container.innerHTML = `
    <p class="search-count" role="status">${count} para «${escapeHtml(term)}»</p>
    <div>${results
      .map((node) => {
        const text = node.texto || node.definicion || node.efecto || node.nota || '';
        return `<button class="search-result" type="button" data-ref="${escapeAttr(node.id)}">
        <span class="search-result-type">${escapeHtml(displayTypeLabel(node.tipo))} · ${escapeHtml(node.cita)}</span>
        <strong>${escapeHtml(displayLabel(node))}</strong>
        ${text ? `<span class="search-result-text">${escapeHtml(text)}</span>` : ''}
      </button>`;
      })
      .join('')}</div>`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function escapeAttr(value) {
  return escapeHtml(value);
}

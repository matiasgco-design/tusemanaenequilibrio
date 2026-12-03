'use strict';

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const CATEGORIES = {
  trabajo: { label: 'Trabajo', color: '#426b9d', background: '#eaf1fc' },
  personal: { label: 'Personal', color: '#986437', background: '#fcf0e4' },
  estudio: { label: 'Estudio', color: '#785d9f', background: '#f1edfa' },
  bienestar: { label: 'Bienestar', color: '#39765d', background: '#e6f5ed' },
};
const pad = (value) => String(value).padStart(2, '0');
const isoDate = (date) => `${String(date.getFullYear()).padStart(4, '0')}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const parseDate = (date) => new Date(`${date}T12:00:00`);
const addDays = (date, days) => { const next = new Date(date); next.setDate(next.getDate() + days); return next; };
const monday = (date) => addDays(date, -((date.getDay() + 6) % 7));
const format = (date, options) => new Intl.DateTimeFormat('es-CL', options).format(date);
const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const clock = (value) => `${pad(Math.floor(value / 60))}:${pad(value % 60)}`;
const escapeHTML = (value) => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const icon = (name, className = 'icon') => `<svg class="${className}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const categoryStyle = (category) => `--category:${CATEGORIES[category].color};--category-bg:${CATEGORIES[category].background}`;
const today = () => parseDate(isoDate(new Date()));
let savedView = 'week';
try { savedView = localStorage.getItem('semana-view') || 'week'; } catch { /* Preferences are optional. */ }
const state = {
  week: monday(today()), miniMonth: today(), events: [], loading: true, loadFailed: false,
  view: ['week', 'list'].includes(savedView) ? savedView : 'week',
  categories: new Set(Object.keys(CATEGORIES)), query: '', editing: null, requestId: 0, busy: false,
};
let toastTimeout;
const mobileLayout = window.matchMedia('(max-width: 800px)');

function syncSidebar() {
  const open = mobileLayout.matches && $('#sidebar').classList.contains('open');
  $('#sidebar').inert = mobileLayout.matches && !open;
  $('#sidebar-shade').hidden = !open;
  $('#menu-button').setAttribute('aria-expanded', String(open));
}

async function api(path, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(`/api${path}`, {
      ...options, signal: controller.signal,
      headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(typeof body.detail === 'string' ? body.detail : 'No se pudo completar la acción. Inténtalo nuevamente.');
    }
    return response.status === 204 ? null : await response.json();
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('El servidor está tardando demasiado. Inténtalo nuevamente.');
    if (error instanceof TypeError) throw new Error('No hay conexión con el servidor. Revisa que la aplicación esté en ejecución.');
    throw error;
  } finally { clearTimeout(timeout); }
}

function toast(message, error = false) {
  clearTimeout(toastTimeout);
  $('#toast').textContent = message;
  $('#toast').classList.toggle('error', error);
  $('#toast').hidden = false;
  toastTimeout = setTimeout(() => { $('#toast').hidden = true; }, error ? 6500 : 3500);
}

function filteredEvents() {
  const query = state.query.toLocaleLowerCase('es');
  return state.events.filter((event) => state.categories.has(event.category)
    && (!query || `${event.title} ${event.notes} ${event.location}`.toLocaleLowerCase('es').includes(query)));
}

function renderChrome() {
  const last = addDays(state.week, 6);
  $('#period-title').textContent = capitalize(format(last, { month: 'long', year: 'numeric' }));
  $('#period-range').textContent = `${format(state.week, { day: 'numeric', month: 'short' })} – ${format(last, { day: 'numeric', month: 'short', year: 'numeric' })}`;
  $('#today-label').textContent = capitalize(format(today(), { weekday: 'short', day: 'numeric', month: 'short' })).replaceAll('.', '');
  $$('[data-view]').forEach((button) => {
    button.classList.toggle('active', button.dataset.view === state.view);
    if (button.closest('.view-toggle')) button.setAttribute('aria-pressed', String(button.dataset.view === state.view));
  });
  $('#calendar-scroll').hidden = state.view !== 'week';
  $('#list-view').hidden = state.view !== 'list';
  $('.footer-hint').innerHTML = state.view === 'week'
    ? `${icon('plus')}Haz clic en un espacio libre para crear un evento`
    : `${icon('check')}Marca tus avances, un evento a la vez`;
  $('#export-week').disabled = state.loading || state.loadFailed;
  renderMiniCalendar();
}

function renderMiniCalendar() {
  $('#mini-month').textContent = capitalize(format(state.miniMonth, { month: 'long', year: 'numeric' }));
  const monthStart = new Date(state.miniMonth.getFullYear(), state.miniMonth.getMonth(), 1, 12);
  const start = monday(monthStart);
  const current = isoDate(today());
  const weekStart = isoDate(state.week);
  const weekEnd = isoDate(addDays(state.week, 7));
  $('#mini-days').innerHTML = Array.from({ length: 42 }, (_, index) => {
    const date = addDays(start, index);
    const key = isoDate(date);
    const classes = [date.getMonth() !== state.miniMonth.getMonth() ? 'muted' : '', key >= weekStart && key < weekEnd ? 'selected-week' : '', key === current ? 'today' : ''].filter(Boolean).join(' ');
    return `<button type="button" class="${classes}" data-date="${key}" aria-label="${escapeHTML(format(date, { dateStyle: 'full' }))}" ${key === current ? 'aria-current="date"' : ''}>${date.getDate()}</button>`;
  }).join('');
}

function renderCategories() {
  $('#category-filters').innerHTML = Object.entries(CATEGORIES).map(([key, category]) =>
    `<label class="category-filter" style="${categoryStyle(key)}"><input type="checkbox" value="${key}" ${state.categories.has(key) ? 'checked' : ''}><span>${category.label}</span><span class="category-count">${state.events.filter((event) => event.category === key).length}</span></label>`
  ).join('');
}

function renderSummary() {
  const count = state.events.length;
  const completed = state.events.filter((event) => event.completed).length;
  const duration = state.events.reduce((sum, event) => sum + minutes(event.end_time) - minutes(event.start_time), 0);
  const unavailable = state.loading || state.loadFailed;
  $('#stat-events').textContent = unavailable ? '—' : count;
  $('#stat-hours').textContent = unavailable ? '—' : `${Math.floor(duration / 60)} h${duration % 60 ? ` ${duration % 60} min` : ''}`;
  $('#stat-completed').textContent = unavailable ? '—' : `${completed} de ${count}`;
  const percentage = count ? Math.round((completed / count) * 100) : 0;
  $('#stat-percent').textContent = `${percentage}%`;
  $('#progress-ring').style.background = `conic-gradient(#a0c4a8 ${percentage * 3.6}deg,#eef3ed 0deg)`;
  const activeDays = new Set(state.events.map((event) => event.date)).size;
  $('#stat-days').textContent = activeDays ? `En ${activeDays} días` : 'Tu semana por escribir';
  $('#demo-notice').hidden = !state.events.some((event) => event.is_demo);
}

// Events that overlap share a cluster and are placed in separate columns.
function layoutEvents(events) {
  const sorted = [...events].sort((a, b) => minutes(a.start_time) - minutes(b.start_time) || minutes(b.end_time) - minutes(a.end_time));
  const clusters = [];
  let cluster = [];
  let latestEnd = -1;
  for (const event of sorted) {
    if (minutes(event.start_time) >= latestEnd && cluster.length) {
      clusters.push(cluster); cluster = []; latestEnd = -1;
    }
    cluster.push(event);
    latestEnd = Math.max(latestEnd, minutes(event.end_time));
  }
  if (cluster.length) clusters.push(cluster);
  return clusters.flatMap((group) => {
    const ends = [];
    const placed = group.map((event) => {
      let column = ends.findIndex((end) => end <= minutes(event.start_time));
      if (column === -1) column = ends.length;
      ends[column] = minutes(event.end_time);
      return { ...event, column };
    });
    return placed.map((event) => ({ ...event, columns: ends.length }));
  });
}

function renderCalendar() {
  const events = filteredEvents();
  const earliest = events.length ? Math.min(...events.map((event) => minutes(event.start_time))) : 480;
  const latest = events.length ? Math.max(...events.map((event) => minutes(event.end_time))) : 1200;
  const firstHour = Math.min(8, Math.floor(earliest / 60));
  const lastHour = Math.max(20, Math.ceil(latest / 60));
  const height = (lastHour - firstHour) * 64;
  const current = isoDate(today());
  const dates = Array.from({ length: 7 }, (_, index) => addDays(state.week, index));
  const calendar = $('#week-calendar');
  calendar.setAttribute('aria-busy', String(state.loading));
  const offset = -new Date().getTimezoneOffset() / 60;
  const header = `<div class="calendar-head"><div class="timezone" title="Horario local del navegador">GMT${offset >= 0 ? '+' : ''}${offset}</div>${dates.map((date, index) => `<div class="day-header ${index > 4 ? 'weekend' : ''} ${isoDate(date) === current ? 'current-day' : ''}" ${isoDate(date) === current ? 'aria-current="date"' : ''}><span>${format(date, { weekday: 'short' }).replace('.', '')}</span><span class="date-number">${date.getDate()}</span></div>`).join('')}</div>`;
  const axis = `<div class="time-axis">${Array.from({ length: lastHour - firstHour }, (_, index) => `<span class="hour-label" style="--hour:${index}">${pad(firstHour + index)}:00</span>`).join('')}</div>`;
  const columns = dates.map((date, index) => {
    const key = isoDate(date);
    const slots = Array.from({ length: lastHour - firstHour }, (_, hour) => `<button class="slot-button" type="button" style="top:${hour * 64}px" data-slot-date="${key}" data-slot-time="${pad(firstHour + hour)}:00" aria-label="Crear evento el ${escapeHTML(format(date, { day: 'numeric', month: 'long' }))} a las ${pad(firstHour + hour)}:00"></button>`).join('');
    const cards = layoutEvents(events.filter((event) => event.date === key)).map((event) => {
      const duration = minutes(event.end_time) - minutes(event.start_time);
      const top = ((minutes(event.start_time) - firstHour * 60) / 60) * 64;
      const cardHeight = Math.max(24, (duration / 60) * 64 - 5);
      const left = (event.column * 100) / event.columns;
      const width = 100 / event.columns;
      return `<button class="calendar-event ${duration < 60 ? 'short' : ''} ${duration <= 60 ? 'compact' : ''} ${event.completed ? 'completed' : ''}" data-event-id="${event.id}" style="${categoryStyle(event.category)};top:${top + 3}px;height:${cardHeight}px;left:calc(${left}% + 5px);width:calc(${width}% - 10px)" aria-label="${escapeHTML(event.title)}, ${event.start_time} a ${event.end_time}, ${CATEGORIES[event.category].label}${event.completed ? ', completado' : ''}" title="${escapeHTML(event.title)} · ${event.start_time}–${event.end_time}"><span class="event-title">${escapeHTML(event.title)}</span>${duration >= 60 ? `<span class="event-time">${event.start_time} – ${event.end_time}</span>` : ''}${duration >= 80 && event.location ? `<span class="event-location">${icon('location')}${escapeHTML(event.location)}</span>` : ''}${event.completed ? icon('check', 'completed-tick') : ''}</button>`;
    }).join('');
    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const nowLine = key === current && nowMinutes >= firstHour * 60 && nowMinutes < lastHour * 60
      ? `<span class="now-line" style="top:${((nowMinutes - firstHour * 60) / 60) * 64}px" aria-label="Hora actual"></span>` : '';
    return `<div class="day-column ${index > 4 ? 'weekend' : ''} ${key === current ? 'current-day' : ''}">${slots}${cards}${nowLine}</div>`;
  }).join('');
  calendar.innerHTML = `${header}<div class="calendar-body" style="height:${height}px">${axis}${columns}</div>`;
}

function renderList() {
  const events = filteredEvents();
  const list = $('#list-view');
  if (state.loading) { list.innerHTML = '<div class="empty-state"><p>Cargando tu semana…</p></div>'; return; }
  if (state.loadFailed) { list.innerHTML = ''; return; }
  if (!events.length) {
    const filtered = state.query || state.categories.size !== 4;
    list.innerHTML = `<div class="empty-state">${icon(filtered ? 'search' : 'leaf')}<h3>${filtered ? 'No hay coincidencias' : 'Una semana llena de posibilidades'}</h3><p>${filtered ? 'Prueba otra búsqueda o activa las categorías para encontrar tus eventos.' : 'Todavía no tienes eventos. Empieza por ese plan que quieres hacer realidad.'}</p><button class="button button-primary" id="empty-action">${filtered ? 'Restablecer filtros' : 'Crear mi primer evento'}</button></div>`;
    return;
  }
  list.innerHTML = [...new Set(events.map((event) => event.date))].map((date) => `<h3 class="list-day-title ${date === isoDate(today()) ? 'is-today' : ''}">${capitalize(format(parseDate(date), { weekday: 'long', day: 'numeric', month: 'long' }))}${date === isoDate(today()) ? ' · Hoy' : ''}</h3>${events.filter((event) => event.date === date).map((event) => `<div class="list-row ${event.completed ? 'completed' : ''}"><button class="list-complete ${event.completed ? 'is-complete' : ''}" data-complete-id="${event.id}" aria-label="${event.completed ? 'Marcar pendiente' : 'Completar'}: ${escapeHTML(event.title)}" aria-pressed="${event.completed}">${event.completed ? icon('check') : ''}</button><button class="list-open" data-event-id="${event.id}"><span class="list-time">${event.start_time} – ${event.end_time}</span><span class="list-details"><strong>${escapeHTML(event.title)}</strong>${event.location ? `<small>${escapeHTML(event.location)}</small>` : ''}</span><span class="category-badge" style="${categoryStyle(event.category)}">${CATEGORIES[event.category].label}</span></button></div>`).join('')}`).join('');
}

function render() {
  renderChrome(); renderSummary(); renderCategories(); renderCalendar(); renderList();
  const filtered = state.query || state.categories.size !== 4;
  $('#filter-description').textContent = filtered ? `${filteredEvents().length} de ${state.events.length} eventos visibles · El resumen incluye toda la semana.` : '';
}

async function loadWeek() {
  const requestId = ++state.requestId;
  state.loading = true; state.loadFailed = false;
  $('#load-error').hidden = true;
  render();
  try {
    const data = await api(`/events?start=${isoDate(state.week)}&end=${isoDate(addDays(state.week, 7))}`);
    if (requestId !== state.requestId) return;
    state.events = data.events;
    $('#connection-state').textContent = 'Datos guardados';
    $('#connection-state').className = 'connection-state connected';
  } catch (error) {
    if (requestId !== state.requestId) return;
    state.events = []; state.loadFailed = true;
    $('#load-error span').textContent = error.message;
    $('#load-error').hidden = false;
    $('#connection-state').textContent = 'Sin conexión';
    $('#connection-state').className = 'connection-state error';
  } finally {
    if (requestId === state.requestId) { state.loading = false; render(); }
  }
}

function goToDate(date) {
  if (date.getFullYear() < 1900 || date.getFullYear() > 9998) return;
  state.week = monday(date); state.miniMonth = new Date(date); state.events = [];
  closeSidebar();
  loadWeek();
}

function setView(view) {
  state.view = view;
  try { localStorage.setItem('semana-view', view); } catch { /* Optional preference. */ }
  render(); closeSidebar();
}

function closeSidebar() {
  const wasOpen = $('#sidebar').classList.contains('open');
  $('#sidebar').classList.remove('open');
  syncSidebar();
  if (wasOpen && mobileLayout.matches) $('#menu-button').focus();
}

function openEvent(event = null, date = null, time = '09:00') {
  if ($('#event-dialog').open || state.busy) return;
  state.editing = event;
  $('#event-form').reset();
  $('#form-error').hidden = true;
  $('#dialog-title').textContent = event ? 'Los detalles de tu plan' : 'Un nuevo plan';
  $('#save-event').textContent = event ? 'Guardar cambios' : 'Crear evento';
  $('#delete-event').hidden = !event;
  const start = minutes(time);
  const end = Math.min(1439, start + 60);
  const defaultDate = isoDate(today()) >= isoDate(state.week) && isoDate(today()) < isoDate(addDays(state.week, 7)) ? isoDate(today()) : isoDate(state.week);
  const values = event || { date: date || defaultDate, start_time: time, end_time: clock(end), category: 'trabajo', title: '', location: '', notes: '', completed: false };
  for (const key of ['title', 'date', 'start_time', 'end_time', 'category', 'location', 'notes']) $('#event-form').elements[key].value = values[key];
  $('#event-completed').checked = values.completed;
  updateOverlap();
  $('#event-dialog').showModal();
  $('#event-title').focus();
}

function updateOverlap() {
  const date = $('#event-date').value;
  const start = $('#event-start').value;
  const end = $('#event-end').value;
  $('#event-end').setCustomValidity(start && end && end <= start ? 'La hora de término debe ser posterior a la de inicio.' : '');
  $('#overlap-note').hidden = !state.events.some((event) => event.id !== state.editing?.id && event.date === date && start < event.end_time && end > event.start_time);
}

function setFormBusy(busy) {
  state.busy = busy;
  $$('#event-form button').forEach((button) => { button.disabled = busy; });
  if (busy) $('#save-event').textContent = 'Guardando…';
  else $('#save-event').textContent = state.editing ? 'Guardar cambios' : 'Crear evento';
}

async function saveEvent(event) {
  event.preventDefault();
  if (state.busy) return;
  const form = $('#event-form');
  const data = Object.fromEntries(new FormData(form).entries());
  data.completed = $('#event-completed').checked;
  data.title = data.title.trim();
  if (!data.title) {
    $('#form-error').textContent = 'Dale un nombre a tu evento.';
    $('#form-error').hidden = false; $('#event-title').focus(); return;
  }
  if (!form.reportValidity()) return;
  setFormBusy(true); $('#form-error').hidden = true;
  try {
    const editing = state.editing;
    const saved = await api(editing ? `/events/${editing.id}` : '/events', { method: editing ? 'PATCH' : 'POST', body: JSON.stringify(data) });
    $('#event-dialog').close();
    if (saved.date < isoDate(state.week) || saved.date >= isoDate(addDays(state.week, 7))) {
      state.week = monday(parseDate(saved.date)); state.miniMonth = parseDate(saved.date); state.events = [];
    }
    await loadWeek();
    toast(editing ? 'Listo. Tu plan está actualizado.' : 'Un nuevo plan en tu semana.');
  } catch (error) {
    $('#form-error').textContent = error.message; $('#form-error').hidden = false;
  } finally { setFormBusy(false); }
}

function confirmAction(title, message, label = 'Eliminar') {
  return new Promise((resolve) => {
    const dialog = $('#confirm-dialog');
    $('#confirm-title').textContent = title; $('#confirm-message').textContent = message;
    $('#confirm-accept').textContent = label;
    dialog.returnValue = 'cancel';
    const finish = () => { resolve(dialog.returnValue === 'accept'); };
    dialog.addEventListener('close', finish, { once: true });
    $('#confirm-accept').onclick = () => dialog.close('accept');
    $('#confirm-cancel').onclick = () => dialog.close('cancel');
    dialog.showModal(); $('#confirm-cancel').focus();
  });
}

async function deleteEvent() {
  if (!state.editing || state.busy) return;
  const event = state.editing;
  const approved = await confirmAction('¿Eliminar este evento?', `“${event.title}” saldrá de tu agenda. Esta acción no se puede deshacer.`);
  if (!approved) return;
  setFormBusy(true);
  try {
    await api(`/events/${event.id}`, { method: 'DELETE' });
    $('#event-dialog').close(); await loadWeek(); toast('Evento eliminado. Un poco más de espacio.');
  } catch (error) { $('#form-error').textContent = error.message; $('#form-error').hidden = false; }
  finally { setFormBusy(false); }
}

async function clearDemo() {
  const button = $('#clear-demo');
  if (button.disabled) return;
  if (!await confirmAction('Tu agenda, desde cero', 'Quitaremos todos los eventos de ejemplo, también los de otras semanas. Los eventos que creaste o modificaste se conservarán.', 'Quitar ejemplos')) return;
  button.disabled = true;
  try { await api('/demo', { method: 'DELETE' }); await loadWeek(); toast('La agenda ya está lista para tus planes.'); }
  catch (error) { toast(error.message, true); }
  finally { button.disabled = false; }
}

function resetFilters() {
  state.categories = new Set(Object.keys(CATEGORIES)); state.query = ''; $('#search').value = ''; render();
}

function exportWeek() {
  if (state.loading || state.loadFailed) return;
  const escapeICS = (value) => value.replaceAll('\\', '\\\\').replaceAll('\n', '\\n').replaceAll('\r', '').replaceAll(',', '\\,').replaceAll(';', '\\;');
  const icsDate = (date, time) => `${date.replaceAll('-', '')}T${time.replace(':', '')}00`;
  const stamp = new Date().toISOString().replaceAll('-', '').replaceAll(':', '').split('.')[0] + 'Z';
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Semana//Agenda semanal//ES', 'CALSCALE:GREGORIAN', ...state.events.flatMap((event) => [
    'BEGIN:VEVENT', `UID:${event.id}@semana.local`, `DTSTAMP:${stamp}`,
    `DTSTART:${icsDate(event.date, event.start_time)}`, `DTEND:${icsDate(event.date, event.end_time)}`,
    `SUMMARY:${escapeICS(event.title)}`, `DESCRIPTION:${escapeICS(event.notes)}`,
    `LOCATION:${escapeICS(event.location)}`, `CATEGORIES:${CATEGORIES[event.category].label}`, 'END:VEVENT',
  ]), 'END:VCALENDAR'];
  // RFC 5545 folds content at 75 octets without splitting a UTF-8 code point.
  const encoder = new TextEncoder();
  const fold = (line) => {
    let result = '', part = '', size = 0;
    for (const char of line) {
      const length = encoder.encode(char).length;
      if (size + length > 75) { result += part + '\r\n'; part = ' '; size = 1; }
      part += char; size += length;
    }
    return result + part;
  };
  const url = URL.createObjectURL(new Blob([lines.map(fold).join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' }));
  const link = document.createElement('a'); link.href = url; link.download = `semana-${isoDate(state.week)}.ics`;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Semana exportada para tu calendario.');
}

$$('[data-view]').forEach((button) => button.addEventListener('click', () => setView(button.dataset.view)));
$('#new-event').addEventListener('click', () => openEvent());
$('#event-form').addEventListener('submit', saveEvent);
$('#close-dialog').addEventListener('click', () => $('#event-dialog').close());
$('#cancel-event').addEventListener('click', () => $('#event-dialog').close());
$('#event-dialog').addEventListener('cancel', (event) => { if (state.busy || $('#confirm-dialog').open) event.preventDefault(); });
$('#delete-event').addEventListener('click', deleteEvent);
$('#clear-demo').addEventListener('click', clearDemo);
$('#prev-week').addEventListener('click', () => goToDate(addDays(state.week, -7)));
$('#next-week').addEventListener('click', () => goToDate(addDays(state.week, 7)));
$('#go-today').addEventListener('click', () => goToDate(today()));
$('#mini-prev').addEventListener('click', () => { if (state.miniMonth.getFullYear() <= 1900 && state.miniMonth.getMonth() === 0) return; state.miniMonth = new Date(state.miniMonth.getFullYear(), state.miniMonth.getMonth() - 1, 1, 12); renderMiniCalendar(); });
$('#mini-next').addEventListener('click', () => { if (state.miniMonth.getFullYear() >= 9998 && state.miniMonth.getMonth() === 11) return; state.miniMonth = new Date(state.miniMonth.getFullYear(), state.miniMonth.getMonth() + 1, 1, 12); renderMiniCalendar(); });
$('#mini-days').addEventListener('click', (event) => { const target = event.target.closest('[data-date]'); if (target) goToDate(parseDate(target.dataset.date)); });
$('#category-filters').addEventListener('change', (event) => { if (event.target.checked) state.categories.add(event.target.value); else state.categories.delete(event.target.value); render(); });
$('#search').addEventListener('input', (event) => { state.query = event.target.value.trim(); renderCalendar(); renderList(); $('#filter-description').textContent = state.query || state.categories.size !== 4 ? `${filteredEvents().length} de ${state.events.length} eventos visibles · El resumen incluye toda la semana.` : ''; });
$('#reset-filters').addEventListener('click', resetFilters);
$('#retry-load').addEventListener('click', loadWeek);
$('#export-week').addEventListener('click', exportWeek);
['#event-date', '#event-start', '#event-end'].forEach((selector) => $(selector).addEventListener('input', updateOverlap));
$('#menu-button').addEventListener('click', () => {
  const open = !$('#sidebar').classList.contains('open');
  $('#sidebar').classList.toggle('open', open); syncSidebar();
  if (open) $('#sidebar .brand').focus();
});
mobileLayout.addEventListener('change', () => { if (!mobileLayout.matches) $('#sidebar').classList.remove('open'); syncSidebar(); });
$('#sidebar-shade').addEventListener('click', closeSidebar);
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeSidebar();
  if (event.key === 'Tab' && mobileLayout.matches && $('#sidebar').classList.contains('open')) {
    const controls = [...$('#sidebar').querySelectorAll('a,button,input')].filter((control) => !control.disabled);
    const first = controls[0], last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }
  if (event.ctrlKey || event.metaKey || event.altKey || /INPUT|TEXTAREA|SELECT/.test(event.target.tagName) || $('dialog[open]')) return;
  if (event.key.toLowerCase() === 'n') { event.preventDefault(); openEvent(); }
  if (event.key === '/') { event.preventDefault(); $('#search').focus(); }
});
document.addEventListener('click', async (event) => {
  const card = event.target.closest('[data-event-id]');
  if (card) { const found = state.events.find((item) => item.id === card.dataset.eventId); if (found) openEvent(found); return; }
  const slot = event.target.closest('[data-slot-date]');
  if (slot) { openEvent(null, slot.dataset.slotDate, slot.dataset.slotTime); return; }
  const complete = event.target.closest('[data-complete-id]');
  if (complete && !complete.disabled) {
    const found = state.events.find((item) => item.id === complete.dataset.completeId);
    if (!found) return;
    complete.disabled = true;
    try { await api(`/events/${found.id}`, { method: 'PATCH', body: JSON.stringify({ completed: !found.completed }) }); await loadWeek(); toast(found.completed ? 'Evento marcado como pendiente.' : 'Un plan cumplido. Bien hecho.'); }
    catch (error) { toast(error.message, true); complete.disabled = false; }
  }
  if (event.target.closest('#empty-action')) {
    if (state.query || state.categories.size !== 4) resetFilters(); else openEvent();
  }
});
setInterval(() => {
  if (document.visibilityState === 'visible' && !$('#event-dialog').open && !state.loading) renderCalendar();
}, 60000);
syncSidebar();
loadWeek();

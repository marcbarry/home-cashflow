// ---------------------------------------------------------------- Calendar
// Opens under a date field while it has focus. Focus never leaves the field, so typing and pasting still work.

const calendar = { field: null, month: '' };      // the field it belongs to, and the yyyy-mm on show

function today() {
  const now = new Date();
  return `${thisMonth()}-${String(now.getDate()).padStart(2, '0')}`;
}

function shiftMonth(month, by) {
  return new Date(Date.UTC(+month.slice(0, 4), +month.slice(5) - 1 + by, 1)).toISOString().slice(0, 7);
}

function openCalendar(field) {
  const trip = tripOf(field);
  const date = parseDate(field.value) || (trip ? trip.start || trip.end || state.month : today());
  calendar.field = field;
  calendar.month = date.slice(0, 7);
  drawCalendar();
}

function hideCalendar() {
  calendar.field = null;
  $('#calendar').hidden = true;
}

function drawCalendar() {
  const { field, month } = calendar;
  const chosen = parseDate(field.value);
  const trip = tripOf(field);
  const within = iso => trip && trip.start && trip.end && iso >= trip.start && iso <= trip.end;
  const blanks = (new Date(`${month}-01`).getUTCDay() + 6) % 7;      // weeks start on Monday

  const days = Array.from({ length: daysIn(month) }, (_, i) => {
    const iso = `${month}-${String(i + 1).padStart(2, '0')}`;
    const cls = iso === chosen ? 'chosen' : within(iso) ? 'within' : '';
    return `<button type="button" tabindex="-1" class="day ${cls} ${iso === today() ? 'today' : ''}" data-day="${iso}"
      ${i ? '' : `style="grid-column-start:${blanks + 1}"`}>${i + 1}</button>`;
  }).join('');
  const arrow = (by, name, label) =>
    `<button type="button" tabindex="-1" class="btn btn-nav" data-shift="${by}" title="${label}" aria-label="${label}">${icon(name)}</button>`;

  const box = $('#calendar');
  box.innerHTML = `
    <div class="flex items-center justify-between">
      ${arrow(-1, 'previous', 'Previous month')}<span class="head">${monthName(month)}</span>${arrow(1, 'next', 'Next month')}
    </div>
    <div class="mt-2 grid grid-cols-7 text-center">
      ${['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(d => `<span class="pb-1 text-xs text-neutral-600">${d}</span>`).join('')}${days}
    </div>
    <button type="button" tabindex="-1" class="btn mt-2 w-full justify-center" data-day="${today()}">${icon('today')}Today</button>`;
  box.hidden = false;

  // Below the field, or above it if there is only room there.
  const at = field.getBoundingClientRect();
  const fitsBelow = at.bottom + 4 + box.offsetHeight <= innerHeight;
  const top = fitsBelow || at.top < box.offsetHeight + 4 ? at.bottom + 4 : at.top - box.offsetHeight - 4;
  const left = Math.max(8, Math.min(at.left, document.documentElement.clientWidth - box.offsetWidth - 8));
  box.style.top = `${top + scrollY}px`;
  box.style.left = `${left + scrollX}px`;
}

const isDateField = el => el.dataset && 'date' in el.dataset;

document.addEventListener('focusin', e => { if (isDateField(e.target)) openCalendar(e.target); });
document.addEventListener('focusout', e => { if (e.target === calendar.field) hideCalendar(); });

// Reopens it after a date has been picked.
document.addEventListener('click', e => { if (isDateField(e.target) && !calendar.field) openCalendar(e.target); });

// Follows a date as it is typed.
document.addEventListener('input', e => {
  if (e.target !== calendar.field) return;
  const date = parseDate(e.target.value);
  if (date) calendar.month = date.slice(0, 7);
  drawCalendar();
});

document.addEventListener('keydown', e => { if (e.key === 'Escape' && calendar.field) hideCalendar(); });

$('#calendar').addEventListener('pointerdown', e => e.preventDefault());
$('#calendar').addEventListener('mousedown', e => e.preventDefault());      // keeps focus in the field
$('#calendar').addEventListener('click', e => {
  const btn = e.target.closest('button');
  if (!btn) return;
  if (btn.dataset.shift) {
    calendar.month = shiftMonth(calendar.month, Number(btn.dataset.shift));
    drawCalendar();
  } else {
    const field = calendar.field;
    field.value = showDate(btn.dataset.day);
    hideCalendar();
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }
});

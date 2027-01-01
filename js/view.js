// ---------------------------------------------------------------- Formatting

const gbp = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });
const fmt = p => gbp.format(p / 100).replace('-', '−');
const fmtPct = r => (r === null ? '–' : (r * 100).toFixed(1) + '%');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const personName = i => state.people[i].name.trim() || `Person ${i + 1}`;
const showMoney = v => (v === null ? '' : v.toLocaleString('en-GB', {
  minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2
}));

// Returns null for blank, undefined for something that isn't an amount.
function parseMoney(text) {
  const t = text.replace(/[£,\s]/g, '');
  if (t === '') return null;
  return /^(\d+\.?\d*|\.\d+)$/.test(t) ? Math.round(parseFloat(t) * 100) / 100 : undefined;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthName = month => `${MONTHS[month.slice(5) - 1]} ${month.slice(0, 4)}`;

// Dates are stored as yyyy-mm-dd and shown as dd/mm/yyyy, in a text field so they can be copied and pasted.
const showDate = iso => iso.split('-').reverse().join('/');

// Reads 1/12/2026, 01-12-26, 2026-12-01 or 1 Dec 2026, ignoring any time after it.
// Returns '' for blank, undefined for something that isn't a date.
function parseDate(text) {
  const t = text.trim().toLowerCase().replace(/[t,\s]+\d{1,2}:\d{2}.*$/, '');
  if (t === '') return '';
  let d, m, y, match;
  if ((match = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/))) [, y, m, d] = match;
  else if ((match = t.match(/^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4}|\d{2})$/))) [, d, m, y] = match;
  else if ((match = t.match(/^(\d{1,2})[- ]([a-z]{3,9})[- ,]+(\d{4}|\d{2})$/))) {
    [, d, m, y] = match;
    m = MONTHS.findIndex(name => name.toLowerCase().startsWith(m)) + 1;
  } else return undefined;
  [d, m, y] = [d, m, y].map(Number);
  if (y < 100) y += 2000;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (y < 1900 || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return undefined;      // such as 31 February
  return date.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------- Pie chart

const COLOURS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const OTHER = '#8a8a8a';      // ninth item onwards
const UNALLOCATED = '#e2e2e2';
const DAILY = ['#8a3f78', '#c98abb'];      // each person's daily spend

const colourAt = i => COLOURS[i] || OTHER;

// slices: [{ label, value, colour, striped }]
function pie(slices, label) {
  const shown = slices.filter(s => s.value > 0);
  const total = shown.reduce((sum, s) => sum + s.value, 0);
  if (!total) {
    return `<svg viewBox="0 0 200 200" class="w-full" aria-hidden="true">
      <circle cx="100" cy="100" r="97" fill="none" stroke="#d4d4d4" stroke-dasharray="4 4"/></svg>`;
  }
  let angle = -Math.PI / 2;
  const point = a => `${(100 + 98 * Math.cos(a)).toFixed(2)} ${(100 + 98 * Math.sin(a)).toFixed(2)}`;
  const marks = shown.map(s => {
    const sweep = s.value / total * 2 * Math.PI;
    const shape = shown.length === 1
      ? '<circle cx="100" cy="100" r="98"'
      : `<path d="M100 100 L${point(angle)} A98 98 0 ${sweep > Math.PI ? 1 : 0} 1 ${point(angle + sweep)} Z"`;
    angle += sweep;
    const tip = `${s.label}: ${fmt(s.value)} (${fmtPct(s.value / total)})`;
    return `<g data-tip="${esc(tip)}" class="hover:opacity-85">
      ${shape} fill="${s.colour}" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>
      ${s.striped ? `${shape} fill="url(#stripes)"/>` : ''}</g>`;
  }).join('');
  return `<svg viewBox="0 0 200 200" class="w-full" role="img" aria-label="${esc(label)}">${marks}</svg>`;
}

// The first eight entries get their own colour. Any others are combined into one slice.
function foldSlices(slices) {
  const own = slices.slice(0, COLOURS.length);
  const rest = slices.slice(COLOURS.length).reduce((sum, s) => sum + s.value, 0);
  return rest ? [...own, { label: 'Others', value: rest, colour: OTHER }] : own;
}

const dot = colour => `<span class="inline-block size-2.5 shrink-0 rounded-full" style="background:${colour}"></span>`;

// ---------------------------------------------------------------- Build the inputs
// Runs when something is added or removed. Typing only triggers update(), so focus is never lost.

const icon = name => `<svg class="size-3.5" aria-hidden="true"><use href="#icon-${name}"/></svg>`;

const moneyInput = (attrs, value, label) => `<span class="money block"><input class="field figure" inputmode="decimal"
  autocomplete="off" data-money ${attrs} value="${showMoney(value)}" placeholder="0" aria-label="${label}"></span>`;

function build() {
  hideCalendar();
  const [year, month] = state.month.split('-').map(Number);
  const now = new Date().getFullYear();
  const years = [...new Set([year, ...Array.from({ length: 7 }, (_, i) => now - 1 + i)])].sort((a, b) => a - b);
  $('#month').innerHTML = MONTHS.map((name, i) => `<option value="${i + 1}">${name}</option>`).join('');
  $('#year').innerHTML = years.map(y => `<option>${y}</option>`).join('');
  $('#month').value = month;
  $('#year').value = year;
  $('#people').innerHTML = peopleHtml();

  $('#groups').innerHTML = state.groups.length ? `
    <div class="row head hidden! lg:mr-30 lg:grid!" aria-hidden="true">
      <span class="pl-1.5">Cost</span><span class="pr-1.5 text-right">A month</span><span class="pl-1.5">Paid by</span><span class="pl-1.5">Confirmed</span>
      <span>Type</span><span class="text-center">Flags</span><span></span><span></span>
    </div>${state.groups.map(groupHtml).join('')}`
    : '<p class="py-2 text-neutral-600">No groups yet. Add one to start listing your costs.</p>';

  buildTrips();
  update();
}

function peopleHtml() {
  const row = (label, key, cls = '') => `<tr class="${cls}"><th scope="row">${label}</th>
    ${['0', '1', 'Total'].map(k => `<td data-out="${key}${k}"></td>`).join('')}</tr>`;
  const inputRow = (label, field, aria, total) => `<tr><th scope="row">${label}</th>
    ${state.people.map((p, i) => `<td>${moneyInput(`data-person="${i}" data-field="${field}"`, p[field], `${aria}, person ${i + 1}`)}</td>`).join('')}
    <td data-out="${total}"></td></tr>`;

  return `<table class="sums even table-fixed">
    <colgroup><col><col class="w-[25%]"><col class="w-[25%]"><col class="w-[25%]"></colgroup>
    <thead><tr><th></th>
      ${state.people.map((p, i) => `<th class="pl-2"><input class="field text-right font-semibold" data-person="${i}" data-field="name"
        value="${esc(p.name)}" placeholder="Person ${i + 1}" aria-label="Name of person ${i + 1}"></th>`).join('')}
      <th>Total</th></tr></thead>
    <tbody>
      ${inputRow('Income', 'income', 'Monthly income after tax', 'incomeTotal')}
      ${row('Joint costs', 'joint')}
      ${row('Own costs', 'personal')}
      ${row('After costs', 'available', 'rule strong')}
      ${inputRow('Spend a day', 'daily', 'Daily spending money', 'dailyTotal')}
      ${row('<span data-out="days"></span>', 'lifestyle')}
      ${row('Free cashflow', 'free', 'rule strong')}
    </tbody></table>
    <p class="mt-1 text-red-700" data-out="freeNote"></p>`;
}

function buildTrips() {
  $('#trips').innerHTML = state.trips.map(tripHtml).join('') ||
    '<p class="text-neutral-600">No holidays yet. Add a few to compare what each would leave you to spend.</p>';
}

function tripHtml(t) {
  const line = (field, label) => `<div class="grid grid-cols-[minmax(0,1fr)_6rem] items-center">
    <span class="pl-1.5">${label}</span>${moneyInput(`data-field="${field}"`, t[field], label)}</div>`;
  const choices = discretionaryItems().map(it => `
    <div class="grid grid-cols-[minmax(0,1fr)_9.5rem_4.5rem] items-center gap-2" data-choice="${it.id}">
      <span class="truncate" data-c="name"></span>
      <select class="field" data-field="away" aria-label="While away">
        <option value="full">Full cost</option>
        <option value="home">Days at home only</option>
        <option value="skip">Skip</option>
      </select>
      <span class="pr-1.5 text-right tabular-nums" data-c="cost"></span>
    </div>`).join('') ||
    '<p class="text-neutral-600">None yet. Switch a cost to discretionary (the cup icon) and it will appear here.</p>';

  return `
  <details class="group rounded-lg border border-neutral-300" data-trip="${t.id}" ${openTrips.has(t.id) ? 'open' : ''}>
    <summary class="flex cursor-pointer list-none flex-wrap items-center gap-x-5 rounded-lg px-3 py-2 hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-blue-600">
      <span class="flex min-w-0 flex-1 basis-full items-center gap-2 text-[15px] font-bold sm:basis-40">
        <span class="btn btn-nav shrink-0" aria-hidden="true"><span class="flex transition-transform group-open:rotate-90 motion-reduce:transition-none">${icon('next')}</span></span>
        <span class="truncate" data-t="name"></span></span>
      <span class="pl-9 text-neutral-600 sm:w-20 sm:pl-0 sm:text-right" data-t="nights"></span>
      <span class="tabular-nums text-neutral-600 sm:w-32 sm:text-right">Costs <span data-t="cost"></span></span>
      <span class="ml-auto text-right font-semibold tabular-nums sm:w-36" data-t="result"></span>
    </summary>
    <div class="grid grid-cols-1 items-start gap-x-10 gap-y-6 border-t border-neutral-200 p-3 sm:p-4 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div>
        <div class="space-y-1">
          <label class="block"><span class="head pl-1.5">Destination</span>
              <input class="field font-medium" data-field="name" value="${esc(t.name)}" placeholder="Where to?"></label>
          <div class="grid grid-cols-3 gap-x-2 pb-1">
            <label><span class="head pl-1.5">Start</span>
              <input class="field tabular-nums" data-field="start" data-date value="${showDate(t.start)}" placeholder="dd/mm/yyyy" autocomplete="off"></label>
            <label><span class="head pl-1.5">End</span>
              <input class="field tabular-nums" data-field="end" data-date value="${showDate(t.end)}" placeholder="dd/mm/yyyy" autocomplete="off"></label>
            <label><span class="head pl-1.5">Who's going</span>
              <select class="field" data-field="who">
                ${[['both', 'Both'], ['p0', personName(0)], ['p1', personName(1)]].map(([v, label]) =>
                  `<option value="${v}" ${t.who === v ? 'selected' : ''}>${esc(label)}</option>`).join('')}
              </select></label>
          </div>
          ${line('flights', 'Flights')}${line('hotels', 'Hotels, whole stay')}${line('transport', 'Transport, return')}
          ${t.extras.map(x => `<div class="grid grid-cols-[minmax(0,1fr)_1.5rem_6rem] items-center gap-x-2" data-extra="${x.id}">
            <input class="field" data-field="name" value="${esc(x.name)}" placeholder="Extra" aria-label="Extra name">
            <button type="button" class="btn btn-x" data-act="delete-extra" title="Delete extra" aria-label="Delete extra">${icon('delete')}</button>
            ${moneyInput('data-field="cost"', x.cost, 'Extra cost')}</div>`).join('')}
        </div>
        <button type="button" class="btn mt-1.5 ml-auto flex!" data-act="add-extra">${icon('add')}Add extra</button>
        <h3 class="mt-4 text-[15px] font-bold">Discretionary costs</h3>
        <div class="mt-1 space-y-0.5">${choices}</div>
      </div>
      <div>
        <div data-t="detail"></div>
        <div class="mt-3 flex justify-end gap-2">
          <button type="button" class="btn" data-act="copy-trip">${icon('copy')}Duplicate</button>
          <button type="button" class="btn" data-act="delete-trip">${icon('delete')}Delete holiday</button>
        </div>
      </div>
    </div>
  </details>`;
}

function groupHtml(g) {
  return `
  <article class="grid items-center gap-x-4 gap-y-3 lg:grid-cols-[minmax(0,1fr)_6.5rem]" data-group="${g.id}">
    <div class="min-w-0 self-start">
      <div class="row group-head relative border-b border-neutral-300 pb-1">
        <div class="min-w-0 flex-1 basis-40"><input class="field text-[15px]! font-bold" data-field="group-name" value="${esc(g.name)}" placeholder="Group name" aria-label="Group name"></div>
        <span class="pr-1.5 text-right text-[15px] font-bold whitespace-nowrap tabular-nums" data-g="total"></span>
        <button type="button" class="btn btn-x lg:col-start-8" data-act="delete-group" title="Delete group" aria-label="Delete group">${icon('delete')}</button>
        <button type="button" class="grip top-0! -left-4!" data-grip="group" title="Drag to move" aria-label="Move this group: drag, or use the up and down arrow keys">${icon('grip')}</button>
      </div>
      <div class="mt-0.5 space-y-px" data-items>${g.items.map(itemHtml).join('') || '<p class="py-1 text-neutral-600">No costs in this group yet.</p>'}</div>
      <button type="button" class="btn mt-1 ml-auto flex!" data-act="add-item">${icon('add')}Add cost</button>
    </div>
    <div class="flex items-center gap-4 lg:block">
      <div class="w-20 shrink-0 lg:mx-auto" data-g="pie"></div>
      <div class="text-xs text-neutral-600 lg:mt-2 lg:text-center">
        <p class="whitespace-pre-line" data-g="split"></p>
        <p data-g="unsure"></p>
      </div>
    </div>
  </article>`;
}

function itemHtml(it) {
  return `
  <div class="row item ${it.unsure ? 'unsure' : ''} ${it.excluded ? 'excluded' : ''}" data-item="${it.id}">
    <div class="min-w-0 flex-1 basis-32"><input class="field" data-field="name" value="${esc(it.name)}" placeholder="What is it?" aria-label="Cost name"></div>
    <div class="w-21">${moneyInput('data-field="cost"', it.cost, 'Monthly cost')}</div>
    <span class="order-1 basis-full lg:hidden"></span>
    <select class="field order-2 w-18! lg:order-none lg:w-full!" data-field="owner" aria-label="Paid by">
      ${[['joint', 'Joint'], ['p0', personName(0)], ['p1', personName(1)]].map(([v, label]) =>
        `<option value="${v}" ${it.owner === v ? 'selected' : ''}>${esc(label)}</option>`).join('')}
    </select>
    <input class="field order-2 w-22! tabular-nums lg:order-none lg:w-full!" data-field="date" data-date value="${showDate(it.date)}"
           placeholder="dd/mm/yyyy" autocomplete="off" title="When you last confirmed this cost (dd/mm/yyyy)" aria-label="Last confirmed">
    <span class="toggle order-2 lg:order-none" role="radiogroup" aria-label="Fixed or discretionary">
      ${[['fixed', 'Fixed'], ['discretionary', 'Discretionary']].map(([v, label]) => `<label title="${label}">
        <input type="radio" class="sr-only" name="kind-${it.id}" value="${v}" data-field="kind" aria-label="${label}" ${it.kind === v ? 'checked' : ''}>
        <svg class="size-4" aria-hidden="true"><use href="#icon-${v}"/></svg></label>`).join('')}
    </span>
    <span class="order-2 flex gap-1 lg:order-none">
    <span class="toggle toggle-unsure"><label title="Not sure about this cost">
      <input type="checkbox" class="sr-only" data-field="unsure" aria-label="Not sure about this cost" ${it.unsure ? 'checked' : ''}>
      <svg class="size-4" aria-hidden="true"><use href="#icon-unsure"/></svg></label></span>
    <span class="toggle"><label title="Exclude this cost">
      <input type="checkbox" class="sr-only" data-field="excluded" aria-label="Exclude this cost" ${it.excluded ? 'checked' : ''}>
      <svg class="size-4" aria-hidden="true"><use href="#icon-exclude"/></svg></label></span>
    </span>
    <span class="hidden text-right text-xs text-neutral-600 tabular-nums lg:block" data-i="pct" title="Share of this group"></span>
    <button type="button" class="btn btn-x" data-act="delete-item" title="Delete cost" aria-label="Delete cost">${icon('delete')}</button>
    <button type="button" class="grip" data-grip="item" title="Drag to move" aria-label="Move this cost: drag, or use the up and down arrow keys">${icon('grip')}</button>
  </div>`;
}

// ---------------------------------------------------------------- Refresh the calculated figures

function update() {
  showSaving();
  const c = calculate(state);
  const out = (key, text, negative = false) => document.querySelectorAll(`[data-out="${key}"]`).forEach(el => {
    el.textContent = text;
    el.classList.toggle('text-red-700!', negative);
  });
  // An amount in the month table, with a faint dash for nothing.
  const outMoney = (key, v, negative = false) => {
    out(key, v ? fmt(v) : '–', negative);
    $(`[data-out="${key}"]`).classList.toggle('none', !v);
  };
  // One row of it: a figure for each person, then the total.
  const outRow = (key, sign = 1) => {
    const pair = c.people.map(p => sign * p[key]);
    [...pair, pair[0] + pair[1]].forEach((v, i) => outMoney(key + (i === 2 ? 'Total' : i), v, sign > 0 && v < 0));
  };

  outMoney('incomeTotal', c.totalIncome);
  outMoney('dailyTotal', pence(state.people[0].daily) + pence(state.people[1].daily));
  out('days', `For ${daysIn(state.month)} days`);
  outRow('joint', -1);
  outRow('personal', -1);
  outRow('available');
  outRow('lifestyle', -1);
  outRow('free');
  out('freeNote', c.people.map((p, i) => (p.free < 0 ? `${personName(i)} is ${fmt(-p.free)} short this month.` : '')).filter(Boolean).join(' '));
  [0, 1].forEach(i => document.querySelectorAll(`:is([data-field="owner"], [data-field="who"]) option[value="p${i}"]`).forEach(o => { o.textContent = personName(i); }));

  state.groups.forEach((g, gi) => {
    const el = $(`[data-group="${g.id}"]`);
    const gc = c.groups[gi];
    $('[data-g="split"]', el).textContent = [
      gc.joint || gc.total === 0 ? `${fmtPct(gc.jointPct)} of each income` : '',
      ...gc.personal.map((v, i) => (v ? `${fmt(v)} from ${personName(i)}` : ''))
    ].filter(Boolean).join('\n');
    $('[data-g="total"]', el).textContent = fmt(gc.total);
    $('[data-g="unsure"]', el).textContent = gc.unsure ? `${fmt(gc.unsure)} uncertain` : '';
    $('[data-g="pie"]', el).innerHTML = pie(foldSlices(g.items.map((it, i) => ({
      label: it.name || 'Unnamed cost', value: costOf(it), colour: colourAt(i), striped: it.unsure
    }))), `${g.name || 'Group'} costs by item`);
    g.items.forEach(it => {
      const row = $(`[data-item="${it.id}"]`, el);
      row.classList.toggle('zero', !costOf(it));
      $('[data-i="pct"]', row).textContent = gc.total && !it.excluded ? fmtPct(costOf(it) / gc.total) : '';
    });
  });

  $('#summary').innerHTML = summaryHtml(c);

  state.trips.forEach(trip => {
    const el = $(`[data-trip="${trip.id}"]`);
    const t = calculateTrip(state, trip);
    const ready = t.goingIncome && t.nights;
    const over = ready && t.goingLeft < 0;
    $('[data-t="name"]', el).textContent = trip.name.trim() || 'New holiday';
    $('[data-t="nights"]', el).textContent = count(t.nights, 'night');
    $('[data-t="cost"]', el).textContent = fmt(t.cost);
    const result = $('[data-t="result"]', el);
    result.textContent = !ready ? '–' : over ? `${fmt(-t.goingLeft)} over` : `${fmt(Math.floor(t.goingLeft / t.nights))} a day`;
    result.classList.toggle('text-red-700', !!over);
    discretionaryItems().forEach(it => {
      const row = $(`[data-choice="${it.id}"]`, el);
      $('[data-c="name"]', row).textContent = it.name || 'Unnamed cost';
      // A solo trip lists only the traveller's share, and leaves out costs the other person pays.
      const solo = t.going.length === 1;
      row.hidden = solo && it.owner === `p${1 - t.going[0]}`;
      $('select', row).value = awayMode(it, trip);
      const pair = t.choices.get(it.id);
      $('[data-c="cost"]', row).textContent = t.goingIncome ? fmt(t.going.reduce((sum, i) => sum + pair[i], 0)) : '–';
    });
    $('[data-t="detail"]', el).innerHTML = tripResultHtml(t, trip);
  });
}

const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function tripResultHtml(t, trip) {
  const solo = t.going.length === 1;
  if (!t.goingIncome || !t.nights) {
    const problem = !t.goingIncome ? 'Add your incomes to see whether the trip fits your budget.'
      : !trip.start || !trip.end ? 'Add the start and end dates to see whether the trip fits your budget.'
      : trip.end <= trip.start ? 'The end date needs to be after the start date.'
      : 'Holidays can be up to a year long.';
    return `<p class="text-neutral-600">${problem}</p>`;
  }
  const over = t.goingLeft < 0;
  const perDay = Math.floor(t.goingLeft / t.nights);
  const usual = t.going.reduce((sum, i) => sum + pence(state.people[i].daily), 0);
  const place = esc(trip.name.trim() || 'this trip');
  const traveller = esc(personName(t.going[0]));
  const short = t.left.findIndex(v => v < 0);
  const span = t.months.length;

  const headline = over ? `${fmt(-t.goingLeft)} over budget` : `${fmt(perDay)} a day to spend while away`;
  const notes = [over
    ? `${span === 1 ? "That month's income" : `${span} months' income`} doesn't cover ${place}, before any spending money.`
    : `After paying for ${place} and time at home, ${solo ? `${traveller} would have` : "you'd have"} ${fmt(t.goingLeft)}${solo ? '' : ' between you'} for ${count(t.nights, 'night')}.`];
  if (!over && perDay < usual) notes.push(`That's less than the usual ${fmt(usual)} a day at home.`);
  if (!solo && !over && short >= 0) notes.push(`${esc(personName(short))} would be ${fmt(-t.left[short])} short, so ${esc(personName(1 - short))} would need to cover that.`);

  // A trip for one shows only the person going, because only their money pays for it.
  const row = (label, pair, cls = '') => `<tr class="${cls}"><th scope="row">${label}</th>
    ${(solo ? [pair[t.going[0]]] : [...pair, pair[0] + pair[1]]).map(v => `<td class="${v < 0 && cls ? 'text-red-700!' : ''}">${fmt(v)}</td>`).join('')}</tr>`;
  const minus = pair => pair.map(v => -v || 0);
  const names = solo ? [traveller] : [esc(personName(0)), esc(personName(1)), 'Total'];

  return `
    <p class="text-lg font-semibold tracking-tight ${over ? 'text-red-700' : ''}">${headline}</p>
    <p class="text-neutral-600">${notes.join(' ')}</p>
    <table class="sums mt-2">
      <thead><tr><th>Month</th><th>Days at home</th><th>Nights away</th></tr></thead>
      <tbody>${t.months.map(m => `<tr><th scope="row">${monthName(m.month)}</th><td>${m.home}</td><td>${m.away}</td></tr>`).join('')}</tbody>
    </table>
    <div class="mt-2 overflow-x-auto"><table class="sums max-sm:text-xs">
      <thead><tr><th>${span === 1 ? 'That month' : `Over ${span} months`}</th>
        ${names.map(h => `<th class="pl-2">${h}</th>`).join('')}</tr></thead>
      <tbody>
        ${row('Income', t.incomes)}
        ${row('Fixed costs', minus(t.shares.fixed))}
        ${row('Discretionary costs', minus(t.shares.discretionary))}
        ${row('Spending at home', minus(t.living))}
        ${row('Trip cost', minus(t.shares.cost))}
        ${row('Left while away', t.left, 'rule strong')}
      </tbody></table></div>`;
}

function summaryHtml(c) {
  const over = c.totalIncome > 0 && c.left < 0;
  const slices = foldSlices(state.groups.map((g, i) => ({
    label: g.name || 'Unnamed group', value: c.groups[i].total, colour: colourAt(i)
  })));
  const daily = c.people.map((p, i) => ({ label: `${personName(i)}'s daily spend`, value: p.lifestyle, colour: DAILY[i], person: i }))
    .filter(d => d.value);
  slices.push(...daily);
  if (c.totalIncome && c.left > 0) slices.push({ label: 'Left over', value: c.left, colour: UNALLOCATED });

  const row = (name, cells, cls = '') => `<tr class="${cls}"><th scope="row" class="max-w-0 w-full"><span class="flex items-center gap-2">${name}</span></th>
    ${cells.map(v => `<td>${v}</td>`).join('')}</tr>`;
  const none = '<span class="none">–</span>';
  const shareOf = p => (c.totalIncome && p ? fmt(p) : none);

  const headline = !c.totalIncome ? 'Add your incomes to see how the costs split.'
    : over ? `You're planning to spend ${fmt(-c.left)} more than your total income, so the chart shows spending only.`
    : `${daily.length ? 'Costs and daily spend' : 'Costs'} take ${fmt(c.totalIncome - c.left)}, or ${fmtPct((c.totalIncome - c.left) / c.totalIncome)} of your total income.`;

  return `
  <div class="flex items-center gap-4">
    <div class="w-28 shrink-0">${c.totalIncome ? pie(slices, 'Each group and daily spend as a share of total income') : pie([], '')}</div>
    <div class="space-y-1.5">
      <p class="${over ? 'text-red-700' : ''}">${headline}</p>
      ${c.unsure ? `<p class="text-neutral-600">${fmt(c.unsure)} of that is uncertain.</p>` : ''}
    </div>
  </div>
  <table class="sums mt-3">
    <thead><tr><th>Group</th>${['% of each', esc(personName(0)), esc(personName(1))].map(h =>
      `<th class="pl-2 whitespace-nowrap"><span class="ml-auto block max-w-20 truncate">${h}</span></th>`).join('')}</tr></thead>
    <tbody>
      ${state.groups.map((g, i) => row(`${dot(colourAt(i))}<span class="truncate">${esc(g.name || 'Unnamed group')}</span>`,
        [c.groups[i].joint && c.totalIncome ? fmtPct(c.groups[i].jointPct) : none, ...c.groups[i].shares.map(shareOf)])).join('')}
      ${daily.map(d => row(`${dot(d.colour)}<span class="truncate">Daily spend</span>`,
        [none, ...c.people.map((p, i) => shareOf(i === d.person ? p.lifestyle : 0))])).join('')}
      ${row('Total', ['', ...c.people.map(p => shareOf(p.contribution + p.lifestyle))], 'rule strong')}
    </tbody>
  </table>`;
}

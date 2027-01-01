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

// ---------------------------------------------------------------- Pie chart

const COLOURS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const OTHER = '#8a8a8a';      // ninth item onwards
const UNALLOCATED = '#e2e2e2';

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

function build() {
  $('#days').value = state.days;

  $('#incomes').innerHTML = state.people.map((p, i) => `
    <div class="card space-y-3">
      <input class="field font-medium" data-person="${i}" data-field="name" value="${esc(p.name)}"
             placeholder="Person ${i + 1}" aria-label="Name of person ${i + 1}">
      <div class="money"><input class="field" inputmode="decimal" autocomplete="off" data-money data-person="${i}" data-field="income"
           value="${showMoney(p.income)}" placeholder="0" aria-label="Monthly income after tax, person ${i + 1}"></div>
    </div>`).join('') + `
    <div class="card flex flex-col justify-between gap-3">
      <p class="text-sm text-neutral-600">Total monthly income</p>
      <p class="text-2xl font-semibold" data-out="totalIncome"></p>
    </div>`;

  $('#groups').innerHTML = state.groups.map(groupHtml).join('') ||
    '<p class="card text-sm text-neutral-600">No groups yet. Add one to start listing your costs.</p>';

  $('#left').innerHTML = state.people.map((p, i) => `
    <div class="card">
      <h3 class="font-semibold" data-out="name${i}"></h3>
      <dl class="mt-4 space-y-3 text-sm">
        <div class="flex justify-between gap-4"><dt class="text-neutral-600">Income</dt><dd class="whitespace-nowrap tabular-nums" data-out="income${i}"></dd></div>
        <div class="flex justify-between gap-4"><dt class="text-neutral-600">Joint costs</dt><dd class="whitespace-nowrap tabular-nums" data-out="joint${i}"></dd></div>
        <div class="flex justify-between gap-4"><dt class="text-neutral-600">Costs only you pay</dt><dd class="whitespace-nowrap tabular-nums" data-out="personal${i}"></dd></div>
        <div class="flex justify-between gap-4 border-t border-neutral-200 pt-3 font-medium"><dt>Available after costs</dt><dd class="whitespace-nowrap tabular-nums" data-out="available${i}"></dd></div>
        <div class="flex items-center justify-between gap-4">
          <dt class="flex items-center gap-2 text-neutral-600">
            <span class="money block w-24"><input class="field" inputmode="decimal" autocomplete="off" data-money data-person="${i}" data-field="daily"
              value="${showMoney(p.daily)}" placeholder="0" aria-label="Daily spending money, person ${i + 1}"></span>
            <span>a day × <span data-out="days"></span></span>
          </dt>
          <dd class="whitespace-nowrap tabular-nums" data-out="lifestyle${i}"></dd>
        </div>
        <div class="flex items-end justify-between gap-4 border-t border-neutral-200 pt-4">
          <dt><span class="font-medium">Free cashflow</span><span class="block text-neutral-600" data-out="freeNote${i}"></span></dt>
          <dd class="text-2xl font-semibold" data-out="free${i}"></dd>
        </div>
      </dl>
    </div>`).join('');

  buildTrips();
  update();
}

const moneyInput = (attrs, value, label) => `<div class="money w-32 shrink-0"><input class="field" inputmode="decimal"
  autocomplete="off" data-money ${attrs} value="${showMoney(value)}" placeholder="0" aria-label="${label}"></div>`;

function buildTrips() {
  $('#trips').innerHTML = state.trips.map(tripHtml).join('') ||
    '<p class="card text-sm text-neutral-600">No holidays yet. Add a few to compare what each would leave you to spend.</p>';
}

function tripHtml(t) {
  const line = (field, label) => `<div class="flex items-center justify-between gap-3 text-sm">
    <span>${label}</span>${moneyInput(`data-field="${field}"`, t[field], label)}</div>`;
  const choices = discretionaryItems().map(it => `
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm" data-choice="${it.id}">
      <span class="min-w-0 flex-1 basis-full truncate sm:basis-28" data-c="name"></span>
      <select class="field w-46!" data-field="away" aria-label="While away">
        <option value="reduce">Days at home only</option>
        <option value="skip" ${t.skip.includes(it.id) ? 'selected' : ''}>Skip this month</option>
      </select>
      <span class="ml-auto w-20 text-right tabular-nums" data-c="cost"></span>
    </div>`).join('') ||
    '<p class="text-sm text-neutral-600">None yet. Change a cost from Fixed to Discretionary and it will appear here.</p>';

  return `
  <details class="group rounded-xl border border-neutral-200 bg-white" data-trip="${t.id}" ${openTrips.has(t.id) ? 'open' : ''}>
    <summary class="flex cursor-pointer list-none flex-wrap items-center gap-x-6 gap-y-1 rounded-xl px-5 py-4 hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-blue-600">
      <span class="flex min-w-0 flex-1 basis-full items-center gap-3 font-semibold sm:basis-40">
        <span class="text-neutral-500 transition-transform group-open:rotate-90" aria-hidden="true">›</span>
        <span class="truncate" data-t="name"></span></span>
      <span class="text-sm text-neutral-600 sm:w-20 sm:text-right" data-t="nights"></span>
      <span class="text-sm tabular-nums text-neutral-600 sm:w-36 sm:text-right">Costs <span data-t="cost"></span></span>
      <span class="ml-auto text-right font-semibold tabular-nums sm:w-48" data-t="result"></span>
    </summary>
    <div class="border-t border-neutral-200 p-5">
      <div class="grid items-start gap-x-10 gap-y-8 md:grid-cols-2">
        <div>
          <div class="flex gap-3">
            <label class="min-w-0 flex-1 text-sm text-neutral-600">Destination
              <input class="field mt-1 font-medium" data-field="name" value="${esc(t.name)}" placeholder="Where to?"></label>
            <label class="w-24 text-sm text-neutral-600">Nights away
              <input class="field mt-1 text-right tabular-nums" inputmode="numeric" autocomplete="off" data-field="nights" data-nights
                     value="${t.nights ?? ''}" placeholder="0"></label>
          </div>
          <div class="mt-5 space-y-2">
            ${line('flights', 'Flights')}${line('hotels', 'Hotels, whole stay')}${line('transport', 'Transport, return')}
            ${t.extras.map(x => `<div class="flex items-center gap-2" data-extra="${x.id}">
              <input class="field min-w-0 flex-1" data-field="name" value="${esc(x.name)}" placeholder="Extra" aria-label="Extra name">
              <button type="button" class="btn px-2 text-neutral-500" data-act="delete-extra" title="Delete extra" aria-label="Delete extra">✕</button>
              ${moneyInput('data-field="cost"', x.cost, 'Extra cost')}</div>`).join('')}
          </div>
          <button type="button" class="btn -ml-2.5 mt-2" data-act="add-extra">Add extra</button>
        </div>
        <div>
          <h3 class="font-semibold">Discretionary costs that month</h3>
          <p class="mt-1 text-sm text-neutral-600">Pay only for the days you're home, or skip a cost altogether.</p>
          <div class="mt-4 space-y-3">${choices}</div>
        </div>
      </div>
      <div class="mt-6 border-t border-neutral-200 pt-6" data-t="detail"></div>
      <div class="mt-4 flex justify-end gap-2">
        <button type="button" class="btn" data-act="copy-trip">Duplicate</button>
        <button type="button" class="btn text-neutral-500" data-act="delete-trip">Delete holiday</button>
      </div>
    </div>
  </details>`;
}

function groupHtml(g) {
  return `
  <article class="card" data-group="${g.id}">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="w-full sm:w-64"><input class="field font-medium" data-field="group-name" value="${esc(g.name)}" placeholder="Group name" aria-label="Group name"></div>
      <div class="flex items-baseline gap-3 text-sm text-neutral-600">
        <span data-g="split"></span>
        <span class="text-lg font-semibold text-neutral-900" data-g="total"></span>
      </div>
    </div>
    <div class="mt-4 grid gap-6 md:grid-cols-[1fr_9rem]">
      <div>
        ${g.items.length ? `<div class="hidden gap-2 px-[9px] pb-1 text-xs text-neutral-600 xl:flex" aria-hidden="true">
          <span class="w-2.5"></span><span class="flex-1">Cost</span><span class="w-28 text-right">A month</span><span class="w-12"></span>
          <span class="w-28">Paid by</span><span class="w-34">Type</span><span class="w-36">Confirmed</span><span class="w-28"></span></div>` : ''}
        <div class="space-y-1">${g.items.map(itemHtml).join('') || '<p class="px-2 text-sm text-neutral-600">No costs in this group yet.</p>'}</div>
        <div class="mt-3 flex flex-wrap justify-between gap-2">
          <button type="button" class="btn" data-act="add-item">Add cost</button>
          <button type="button" class="btn text-neutral-500" data-act="delete-group">Delete group</button>
        </div>
      </div>
      <div class="mx-auto w-36"><div data-g="pie"></div>
        <p class="mt-3 text-center text-xs text-neutral-600" data-g="unsure"></p></div>
    </div>
  </article>`;
}

function itemHtml(it, i) {
  return `
  <div class="item ${it.unsure ? 'unsure' : ''}" data-item="${it.id}">
    <div class="flex flex-wrap items-center gap-2 xl:flex-nowrap">
      ${dot(colourAt(i))}
      <div class="min-w-0 flex-1 basis-32"><input class="field" data-field="name" value="${esc(it.name)}" placeholder="What is it?" aria-label="Cost name"></div>
      <div class="money w-28"><input class="field" inputmode="decimal" autocomplete="off" data-money data-field="cost" value="${showMoney(it.cost)}" placeholder="0" aria-label="Monthly cost"></div>
      <span class="order-1 w-12 text-right text-xs tabular-nums text-neutral-600 sm:order-none" data-i="pct" title="Share of this group"></span>
      <select class="field w-28! truncate" data-field="owner" aria-label="Paid by">
        ${[['joint', 'Joint'], ['p0', personName(0)], ['p1', personName(1)]].map(([v, label]) =>
          `<option value="${v}" ${it.owner === v ? 'selected' : ''}>${esc(label)}</option>`).join('')}
      </select>
      <select class="field w-34!" data-field="kind" aria-label="Fixed or discretionary">
        <option value="fixed" ${it.kind === 'fixed' ? 'selected' : ''}>Fixed</option>
        <option value="discretionary" ${it.kind === 'discretionary' ? 'selected' : ''}>Discretionary</option>
      </select>
      <label class="flex items-center gap-1.5 text-xs text-neutral-600"><span class="xl:sr-only">Confirmed</span>
        <input type="date" class="field w-36!" data-field="date" value="${it.date}"></label>
      <label class="flex w-18 cursor-pointer items-center gap-1.5 whitespace-nowrap text-xs text-neutral-600">
        <input type="checkbox" class="size-4 accent-amber-600" data-field="unsure" ${it.unsure ? 'checked' : ''}>Not sure</label>
      <button type="button" class="btn order-2 ml-auto w-8 px-2 text-neutral-500 sm:order-none" data-act="delete-item" title="Delete cost" aria-label="Delete cost">✕</button>
    </div>
  </div>`;
}

// ---------------------------------------------------------------- Refresh the calculated figures

function update() {
  const c = calculate(state);
  const out = (key, text, negative = false) => document.querySelectorAll(`[data-out="${key}"]`).forEach(el => {
    el.textContent = text;
    el.classList.toggle('text-red-700', negative);
  });

  out('totalIncome', fmt(c.totalIncome));
  out('days', `${state.days} days`);
  c.people.forEach((p, i) => {
    out(`name${i}`, personName(i));
    out(`income${i}`, fmt(p.income));
    out(`joint${i}`, fmt(-p.joint || 0));
    out(`personal${i}`, fmt(-p.personal || 0));
    document.querySelectorAll(`[data-field="owner"] option[value="p${i}"]`).forEach(o => { o.textContent = personName(i); });
    out(`available${i}`, fmt(p.available), p.available < 0);
    out(`lifestyle${i}`, fmt(-p.lifestyle || 0));
    out(`free${i}`, fmt(p.free), p.free < 0);
    out(`freeNote${i}`, p.free < 0 ? 'Short this month' : 'Not allocated to anything');
  });

  state.groups.forEach((g, gi) => {
    const el = $(`[data-group="${g.id}"]`);
    const gc = c.groups[gi];
    $('[data-g="split"]', el).textContent = [
      gc.joint || gc.total === 0 ? `${fmtPct(gc.jointPct)} of each income` : '',
      ...gc.personal.map((v, i) => (v ? `${fmt(v)} from ${personName(i)} only` : ''))
    ].filter(Boolean).join(' + ');
    $('[data-g="total"]', el).textContent = fmt(gc.total);
    $('[data-g="unsure"]', el).textContent = gc.unsure ? `${fmt(gc.unsure)} is uncertain (striped)` : '';
    $('[data-g="pie"]', el).innerHTML = pie(foldSlices(g.items.map((it, i) => ({
      label: it.name || 'Unnamed cost', value: pence(it.cost), colour: colourAt(i), striped: it.unsure
    }))), `${g.name || 'Group'} costs by item`);
    g.items.forEach(it => {
      $(`[data-item="${it.id}"] [data-i="pct"]`, el).textContent = gc.total ? fmtPct(pence(it.cost) / gc.total) : '';
    });
  });

  $('#summary').innerHTML = summaryHtml(c);

  state.trips.forEach(trip => {
    const el = $(`[data-trip="${trip.id}"]`);
    const t = calculateTrip(state, trip);
    const ready = t.totalIncome && t.nights;
    const over = ready && t.totalLeft < 0;
    $('[data-t="name"]', el).textContent = trip.name.trim() || 'New holiday';
    $('[data-t="nights"]', el).textContent = count(t.nights, 'night');
    $('[data-t="cost"]', el).textContent = fmt(t.cost);
    const result = $('[data-t="result"]', el);
    result.textContent = !ready ? '–' : over ? `${fmt(-t.totalLeft)} over` : `${fmt(Math.floor(t.totalLeft / t.nights))} a day`;
    result.classList.toggle('text-red-700', !!over);
    discretionaryItems().forEach(it => {
      const row = $(`[data-choice="${it.id}"]`, el);
      $('[data-c="name"]', row).textContent = it.name || 'Unnamed cost';
      $('[data-c="cost"]', row).textContent = fmt(costWhenAway(it, trip, t.homeDays, state.days));
    });
    $('[data-t="detail"]', el).innerHTML = tripResultHtml(t, trip);
  });
}

const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function tripResultHtml(t, trip) {
  if (!t.totalIncome || !t.nights) {
    return `<p class="text-sm text-neutral-600">${t.totalIncome ? 'Add the number of nights' : 'Add your incomes'} to see whether the trip fits your budget.</p>`;
  }
  const over = t.totalLeft < 0;
  const perDay = Math.floor(t.totalLeft / t.nights);
  const usual = pence(state.people[0].daily) + pence(state.people[1].daily);
  const place = esc(trip.name.trim() || 'this trip');
  const short = t.left.findIndex(v => v < 0);

  const headline = over ? `${fmt(-t.totalLeft)} over budget` : `${fmt(perDay)} a day to spend while away`;
  const notes = [over
    ? `You can't cover ${place} from this month's income, before any spending money.`
    : `After paying for ${place} and your time at home, you'd have ${fmt(t.totalLeft)} between you for ${count(t.nights, 'night')}.`];
  if (trip.nights > t.nights) notes.push(`You entered ${trip.nights} nights, but the month is set to ${state.days} days, so only ${t.nights} are counted.`);
  if (!over && perDay < usual) notes.push(`That's less than the ${fmt(usual)} a day you allow yourselves at home.`);
  if (!over && short >= 0) notes.push(`${esc(personName(short))} would be ${fmt(-t.left[short])} short, so ${esc(personName(1 - short))} would need to cover that.`);

  const row = (label, pair, cls = '') => `<tr class="border-t border-neutral-200 ${cls}">
    <th scope="row" class="py-2.5 text-left ${cls ? '' : 'font-normal'}">${label}</th>
    ${[...pair, pair[0] + pair[1]].map(v => `<td class="whitespace-nowrap py-2.5 pl-2 text-right tabular-nums sm:pl-4 ${v < 0 && cls ? 'text-red-700' : ''}">${fmt(v)}</td>`).join('')}</tr>`;
  const minus = pair => pair.map(v => -v || 0);

  return `
    <p class="text-2xl font-semibold ${over ? 'text-red-700' : ''}">${headline}</p>
    <p class="mt-1 max-w-2xl text-sm text-neutral-600">${notes.join(' ')}</p>
    <div class="mt-5 overflow-x-auto"><table class="w-full text-[11px] sm:text-sm">
      <thead><tr class="text-neutral-600"><th class="pb-2.5 text-left font-normal">${count(t.nights, 'night')} away, ${count(t.homeDays, 'day')} at home</th>
        ${[esc(personName(0)), esc(personName(1)), 'Total'].map(h => `<th class="pb-2.5 pl-2 text-right font-normal sm:pl-4">${h}</th>`).join('')}</tr></thead>
      <tbody>
        ${row('Income', t.incomes)}
        ${row('Fixed costs', minus(t.shares.fixed))}
        ${row('Discretionary costs', minus(t.shares.discretionary))}
        ${row('Daily spending at home', minus(t.living))}
        ${row('Trip cost', minus(t.shares.cost))}
        ${row('Left to spend while away', t.left, 'font-semibold')}
      </tbody></table></div>`;
}

function summaryHtml(c) {
  const over = c.totalIncome > 0 && c.left < 0;
  const slices = foldSlices(state.groups.map((g, i) => ({
    label: g.name || 'Unnamed group', value: c.groups[i].total, colour: colourAt(i)
  })));
  if (c.totalIncome && c.left > 0) slices.push({ label: 'Left over', value: c.left, colour: UNALLOCATED });

  const row = (name, pct, a, b, total, cls = '') => `
    <tr class="border-t border-neutral-200 ${cls}">
      <th scope="row" class="py-2.5 text-left ${cls.includes('font-semibold') ? '' : 'font-normal'}"><span class="flex items-center gap-2">${name}</span></th>
      ${[pct, a, b, total].map(v => `<td class="py-2.5 pl-2 sm:pl-4 text-right tabular-nums whitespace-nowrap">${v}</td>`).join('')}
    </tr>`;
  const shareOf = p => (c.totalIncome ? fmt(p) : '–');
  const head = ['Joint % of income', esc(personName(0)), esc(personName(1)), 'Total'];

  const note = !c.totalIncome ? 'Add your incomes to see how the costs split.'
    : over ? `Your costs are ${fmt(-c.left)} more than your total income, so the chart shows costs only.`
    : c.unsure ? `${fmt(c.unsure)} of these costs is uncertain.` : '';

  return `
  <div class="grid items-center gap-8 md:grid-cols-[12rem_1fr]">
    <div class="mx-auto w-48">${c.totalIncome ? pie(slices, 'Each group as a share of total income') : pie([], '')}</div>
    <div class="overflow-x-auto">
      <table class="w-full text-[11px] sm:text-sm">
        <thead><tr class="text-neutral-600"><th class="pb-2.5 text-left font-normal">Group</th>
          ${head.map(h => `<th class="pb-2.5 pl-2 sm:pl-4 text-right font-normal">${h}</th>`).join('')}</tr></thead>
        <tbody>
          ${state.groups.map((g, i) => row(dot(colourAt(i)) + esc(g.name || 'Unnamed group'), c.groups[i].joint ? fmtPct(c.groups[i].jointPct) : '–',
              shareOf(c.groups[i].shares[0]), shareOf(c.groups[i].shares[1]), fmt(c.groups[i].total))).join('')}
          ${row('All costs', fmtPct(c.jointPct), shareOf(c.people[0].contribution), shareOf(c.people[1].contribution), fmt(c.costs), 'font-semibold')}
          ${c.totalIncome ? row(dot(UNALLOCATED) + 'Left over', '', fmt(c.people[0].available), fmt(c.people[1].available), fmt(c.left), over ? 'text-red-700' : '') : ''}
        </tbody>
      </table>
      ${note ? `<p class="mt-3 text-sm ${over ? 'text-red-700' : 'text-neutral-600'}">${note}</p>` : ''}
    </div>
  </div>`;
}

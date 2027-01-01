// ---------------------------------------------------------------- State
// Only what the user types is stored. Every other figure is worked out in calculate().

const STORE_KEY = 'salary-planner-v1';
const MAX_NIGHTS = 365;

const $ = (sel, root = document) => root.querySelector(sel);
const newId = () => Math.random().toString(36).slice(2, 10);

// The planned month is stored as yyyy-mm.
function thisMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

// owner is 'joint', or 'p0' / 'p1' when only the first or second person pays
const newItem = (name = '') => ({ id: newId(), name, cost: null, date: '', unsure: false, excluded: false, kind: 'fixed', owner: 'joint' });
const newExtra = () => ({ id: newId(), name: '', cost: null });
// start and end are the days you leave and get back, who is 'both', 'p0' or 'p1', and away maps a discretionary
// cost's id to 'full', 'home' or 'skip'. Costs not in it use the default from awayMode()
const newTrip = () => ({ id: newId(), name: '', start: '', end: '', who: 'both', flights: null, hotels: null, transport: null, extras: [], away: {} });

function starterState() {
  return {
    month: thisMonth(),
    people: [
      { name: 'Person 1', income: null, daily: null },
      { name: 'Person 2', income: null, daily: null }
    ],
    groups: [
      { id: newId(), name: 'House', items: [newItem('Mortgage'), newItem('Overpayment'), newItem('Home insurance')] }
    ],
    trips: []
  };
}

// Tidies anything loaded from storage or an imported file into the expected shape.
function clean(raw) {
  if (!raw || !Array.isArray(raw.people) || !Array.isArray(raw.groups)) throw new Error('Not a planner file');
  const text = v => (typeof v === 'string' ? v : '');
  const money = v => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : null);
  const date = v => (/^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v)) ? v : '');
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(raw.month) ? raw.month : thisMonth();
  const used = new Set();
  const keepId = v => {
    const id = typeof v === 'string' && /^[a-z0-9]+$/i.test(v) && !used.has(v) ? v : newId();
    used.add(id);
    return id;
  };
  const list = v => (Array.isArray(v) ? v : []).map(x => x || {});

  // Older plans have a number of nights instead of dates, so those start on the first of the planned month.
  const tripDates = t => {
    if (t.start !== undefined || !(t.nights > 0 && t.nights <= MAX_NIGHTS)) return { start: date(t.start), end: date(t.end) };
    const start = `${month}-01`;
    return { start, end: new Date(Date.parse(start) + Math.round(t.nights) * 86400000).toISOString().slice(0, 10) };
  };

  const groups = list(raw.groups).map(g => ({
    id: keepId(g.id),
    name: text(g.name),
    items: list(g.items).map(it => ({
      id: keepId(it.id),
      name: text(it.name),
      cost: money(it.cost),
      date: date(it.date),
      unsure: !!it.unsure,
      excluded: !!it.excluded,
      kind: it.kind === 'discretionary' ? 'discretionary' : 'fixed',
      owner: ['p0', 'p1'].includes(it.owner) ? it.owner : 'joint'
    }))
  }));
  const itemIds = new Set(groups.flatMap(g => g.items).map(it => it.id));

  // Older plans have a list of skipped costs instead.
  const awayChoices = t => {
    const entries = t.away && typeof t.away === 'object' ? Object.entries(t.away)
      : (Array.isArray(t.skip) ? t.skip : []).map(id => [id, 'skip']);
    return Object.fromEntries(entries.filter(([id, mode]) => itemIds.has(id) && ['full', 'home', 'skip'].includes(mode)));
  };

  // Plans saved by the single-holiday version have one trip, with its skipped costs marked on the items.
  let trips = list(raw.trips);
  const old = raw.trip;
  if (!raw.trips && old && (old.name || old.nights || old.flights || old.hotels || old.transport || list(old.extras).length)) {
    trips = [{ ...old, skip: list(raw.groups).flatMap(g => list(g.items)).filter(it => it.away === 'skip').map(it => it.id) }];
  }

  return {
    month,
    people: [0, 1].map(i => {
      const p = raw.people[i] || {};
      return { name: text(p.name), income: money(p.income), daily: money(p.daily) };
    }),
    groups,
    trips: trips.map(t => ({
      id: keepId(t.id),
      name: text(t.name),
      ...tripDates(t),
      who: ['p0', 'p1'].includes(t.who) ? t.who : 'both',
      flights: money(t.flights), hotels: money(t.hotels), transport: money(t.transport),
      extras: list(t.extras).map(x => ({ id: keepId(x.id), name: text(x.name), cost: money(x.cost) })),
      away: awayChoices(t)
    }))
  };
}

function load() {
  try {
    const saved = localStorage.getItem(STORE_KEY);
    return saved ? clean(JSON.parse(saved)) : starterState();
  } catch (e) {
    return starterState();
  }
}

// Does nothing while autosave is off. The changes wait on the page until saveChanges() or discardChanges().
function save() {
  if (!autosave) return;
  saved = structuredClone(state);
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
    $('#saveError').hidden = true;
  } catch (e) {
    $('#saveError').hidden = false;
  }
}

let state = load();
let saved = structuredClone(state);      // the plan as last saved, to count changes against and go back to
let autosave = true;
const openTrips = new Set();      // which holidays are expanded, not saved

const allItems = () => state.groups.flatMap(g => g.items);
const discretionaryItems = () => allItems().filter(it => it.kind === 'discretionary' && !it.excluded);

// ---------------------------------------------------------------- Calculations
// All sums are done in whole pence, so nothing drifts by a penny.

const pence = pounds => Math.round((pounds || 0) * 100);

// What a cost counts for, which is nothing while it is excluded.
const costOf = item => (item.excluded ? 0 : pence(item.cost));

// Days in a yyyy-mm month.
const daysIn = month => new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).getUTCDate();

// Splits a list of costs between the two people. Joint costs take the same percentage of each
// income, and person 2 takes the rounding so the two always add up. Personal costs go to their owner.
function shareOut(items, incomes, amount = costOf) {
  const sum = owner => items.reduce((n, it) => n + (it.owner === owner ? amount(it) : 0), 0);
  const joint = sum('joint');
  const personal = [sum('p0'), sum('p1')];
  const totalIncome = incomes[0] + incomes[1];
  const first = totalIncome ? Math.round(joint * incomes[0] / totalIncome) : 0;
  const jointShares = totalIncome ? [first, joint - first] : [0, 0];
  return {
    joint, personal, jointShares,
    shares: jointShares.map((v, i) => v + personal[i]),
    total: joint + personal[0] + personal[1],
    jointPct: totalIncome ? joint / totalIncome : null
  };
}

function calculate(s) {
  const incomes = s.people.map(p => pence(p.income));
  const totalIncome = incomes[0] + incomes[1];

  const groups = s.groups.map(g => ({
    ...shareOut(g.items, incomes),
    unsure: g.items.reduce((sum, it) => sum + (it.unsure ? costOf(it) : 0), 0)
  }));

  const add = pick => groups.reduce((sum, g) => sum + pick(g), 0);
  const costs = add(g => g.total);

  const people = s.people.map((p, i) => {
    const joint = add(g => g.jointShares[i]);
    const personal = add(g => g.personal[i]);
    const available = incomes[i] - joint - personal;
    const lifestyle = pence(p.daily) * daysIn(s.month);
    return { income: incomes[i], joint, personal, contribution: joint + personal, available, lifestyle, free: available - lifestyle };
  });

  return {
    totalIncome, groups, people, costs,
    unsure: add(g => g.unsure),
    left: people[0].free + people[1].free
  };
}

const DAY = 86400000;

// Nights between the two dates, or 0 if they are missing or don't make sense.
function tripNights(t) {
  const nights = t.start && t.end ? (Date.parse(t.end) - Date.parse(t.start)) / DAY : 0;
  return nights > 0 && nights <= MAX_NIGHTS ? nights : 0;
}

// Every calendar month a holiday touches, with its nights away and the days left at home.
function tripMonths(s, t) {
  const start = Date.parse(t.start || `${s.month}-01`);
  const end = start + tripNights(t) * DAY;
  const months = [];
  let first = Date.parse(`${(t.start || s.month).slice(0, 7)}-01`);
  do {
    const month = new Date(first).toISOString().slice(0, 7);
    const days = daysIn(month);
    const next = first + days * DAY;
    const away = Math.max(0, Math.min(end, next) - Math.max(start, first)) / DAY;
    months.push({ month, days, away, home: days - away });
    first = next;
  } while (first < end);
  return months;
}

const isGoing = (trip, i) => trip.who === 'both' || trip.who === `p${i}`;

// How a discretionary cost is treated during a holiday. Unless chosen, it is paid only for days at home,
// except that a joint cost is paid in full when one person is still there.
const awayMode = (item, trip) => trip.away[item.id] || (item.owner === 'joint' && trip.who !== 'both' ? 'full' : 'home');

// What each person pays towards one discretionary cost over the months of a holiday.
// Only people who are going pay less for their days away.
function costWhenAway(item, trip, months, incomes) {
  const mode = awayMode(item, trip);
  if (mode === 'skip') return [0, 0];
  const over = daysPaid => shareOut([item], incomes, () =>
    months.reduce((sum, m) => sum + Math.round(costOf(item) * daysPaid(m) / m.days), 0)).shares;
  const full = over(m => m.days);
  const home = over(m => m.home);
  return [0, 1].map(i => (mode === 'home' && isGoing(trip, i) ? home[i] : full[i]));
}

// Covers every month the holiday touches: income and fixed costs count once for each of them.
function calculateTrip(s, t) {
  const months = tripMonths(s, t);
  const sum = (list, pick) => list.reduce((n, x) => n + pick(x), 0);
  const homeDays = sum(months, m => m.home);
  const allDays = sum(months, m => m.days);

  const salaries = s.people.map(p => pence(p.income));
  const incomes = salaries.map(v => v * months.length);
  const items = s.groups.flatMap(g => g.items);
  const cost = pence(t.flights) + pence(t.hotels) + pence(t.transport) + sum(t.extras, x => pence(x.cost));

  // Each discretionary cost is split by itself, so the amounts listed on the page add up to the total.
  const choices = new Map(items.filter(it => it.kind === 'discretionary')
    .map(it => [it.id, costWhenAway(it, t, months, incomes)]));

  // Costs are split as they are in the main plan. A trip for two is joint, and a trip for one is paid by whoever goes.
  const shares = {
    fixed: shareOut(items.filter(it => it.kind === 'fixed'), incomes, it => costOf(it) * months.length).shares,
    discretionary: [0, 1].map(i => sum([...choices.values()], pair => pair[i])),
    cost: shareOut([{ owner: t.who === 'both' ? 'joint' : t.who }], incomes, () => cost).shares
  };
  const living = s.people.map((p, i) => pence(p.daily) * (isGoing(t, i) ? homeDays : allDays));
  const left = incomes.map((inc, i) => inc - shares.fixed[i] - shares.discretionary[i] - living[i] - shares.cost[i]);

  // Spending money away comes only from the people going.
  const going = [0, 1].filter(i => isGoing(t, i));
  return {
    months, nights: tripNights(t), homeDays, incomes, shares, choices, living, cost, left, going,
    goingIncome: sum(going, i => incomes[i]), goingLeft: sum(going, i => left[i])
  };
}

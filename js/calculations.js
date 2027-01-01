// ---------------------------------------------------------------- Calculations
// All sums are done in whole pence, so nothing drifts by a penny.

const pence = pounds => Math.round((pounds || 0) * 100);

// Splits a list of costs between the two people. Joint costs take the same percentage of each
// income, and person 2 takes the rounding so the two always add up. Personal costs go to their owner.
function shareOut(items, incomes, amount = it => pence(it.cost)) {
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
    unsure: g.items.reduce((sum, it) => sum + (it.unsure ? pence(it.cost) : 0), 0)
  }));

  const add = pick => groups.reduce((sum, g) => sum + pick(g), 0);
  const costs = add(g => g.total);

  const people = s.people.map((p, i) => {
    const joint = add(g => g.jointShares[i]);
    const personal = add(g => g.personal[i]);
    const available = incomes[i] - joint - personal;
    const lifestyle = pence(p.daily) * s.days;
    return { income: incomes[i], joint, personal, contribution: joint + personal, available, lifestyle, free: available - lifestyle };
  });

  return {
    totalIncome, groups, people, costs,
    unsure: add(g => g.unsure),
    jointPct: totalIncome ? add(g => g.joint) / totalIncome : null,
    left: totalIncome - costs
  };
}

// What one discretionary cost comes to in a holiday month.
function costWhenAway(item, trip, homeDays, days) {
  return trip.skip.includes(item.id) ? 0 : Math.round(pence(item.cost) * homeDays / days);
}

function calculateTrip(s, t) {
  const incomes = s.people.map(p => pence(p.income));
  const totalIncome = incomes[0] + incomes[1];
  const nights = Math.min(t.nights || 0, s.days);
  const homeDays = s.days - nights;

  const items = s.groups.flatMap(g => g.items);
  const sum = (list, pick) => list.reduce((n, x) => n + pick(x), 0);
  const cost = pence(t.flights) + pence(t.hotels) + pence(t.transport) + sum(t.extras, x => pence(x.cost));

  // Costs are split as they are in the main plan, and the trip itself is joint.
  const shares = {
    fixed: shareOut(items.filter(it => it.kind === 'fixed'), incomes).shares,
    discretionary: shareOut(items.filter(it => it.kind === 'discretionary'), incomes, it => costWhenAway(it, t, homeDays, s.days)).shares,
    cost: shareOut([{ owner: 'joint' }], incomes, () => cost).shares
  };
  const living = s.people.map(p => pence(p.daily) * homeDays);
  const left = incomes.map((inc, i) => inc - shares.fixed[i] - shares.discretionary[i] - living[i] - shares.cost[i]);

  return { nights, homeDays, incomes, totalIncome, shares, living, cost, left, totalLeft: left[0] + left[1] };
}

// ---------------------------------------------------------------- Autosave and unsaved changes
// With autosave off, edits stay on the page until they are saved or discarded. It is always on when the page loads.

// Every row of a plan by id, with the id of the row it sits in and the values typed into it.
function rowsOf(plan) {
  const rows = new Map();
  const add = (list, parent = '') => list.forEach(({ id, items = [], extras = [], away, ...values }) => {
    rows.set(id, { parent, values });
    add([...items, ...extras], id);
  });
  add([{ id: 'the-plan', month: plan.month }, ...plan.people.map((p, i) => ({ id: `person-${i}`, ...p })), ...plan.groups, ...plan.trips]);
  return rows;
}

// The rows that both plans have in the same place, listed in order under each parent.
function sharedOrder(rows, others) {
  const order = {};
  rows.forEach((row, id) => {
    if (others.get(id)?.parent === row.parent) (order[row.parent] ??= []).push(id);
  });
  return order;
}

// Counts what differs from the saved plan, so changing a value back, or changing it twice, doesn't add up.
// Adding or deleting something counts once, whatever is inside it. So does putting a list in a different order.
function countChanges() {
  const before = rowsOf(saved);
  const now = rowsOf(state);
  const onlyIn = (rows, others) => [...rows].filter(([id, { parent }]) => !others.has(id) && (!parent || others.has(parent))).length;
  let changes = onlyIn(now, before) + onlyIn(before, now);

  now.forEach(({ parent, values }, id) => {
    const old = before.get(id);
    if (!old) return;
    if (old.parent !== parent) changes++;
    changes += Object.keys(values).filter(key => values[key] !== old.values[key]).length;
  });

  const oldOrder = sharedOrder(before, now);
  const newOrder = sharedOrder(now, before);
  changes += Object.keys(newOrder).filter(parent => newOrder[parent].join() !== oldOrder[parent].join()).length;

  // Choosing what was already the default for a holiday isn't a change.
  const oldItems = new Map(saved.groups.flatMap(g => g.items).map(it => [it.id, it]));
  state.trips.forEach(trip => {
    const oldTrip = saved.trips.find(t => t.id === trip.id);
    if (!oldTrip) return;
    changes += allItems().filter(it => oldItems.has(it.id) && trip.away[it.id] !== oldTrip.away[it.id]
      && awayMode(it, trip) !== awayMode(oldItems.get(it.id), oldTrip)).length;
  });
  return changes;
}

function showSaving() {
  const changes = autosave ? 0 : countChanges();
  $('#autosave').checked = autosave;
  $('#topBar').classList.toggle('unsaved', !autosave);
  $('#unsaved').hidden = autosave;
  const label = $('#unsavedCount');
  const html = autosave ? '' : `${changes} unsaved<span class="max-sm:hidden"> change${changes === 1 ? '' : 's'}</span>`;
  if (label.innerHTML !== html) label.innerHTML = html;      // only read out when it changes
  $('#discard').disabled = $('#save').disabled = !changes;
}

function setAutosave(on) {
  autosave = on;
  showSaving();
}

function saveChanges() {
  autosave = true;
  save();
  showSaving();
  $('#autosave').focus({ preventScroll: true });
}

function discardChanges() {
  state = structuredClone(saved);
  build();
  $('#autosave').focus({ preventScroll: true });
}

// Switching back on with changes waiting asks what to do with them, so trying things out never overwrites the plan by accident.
$('#autosave').addEventListener('change', e => {
  const changes = countChanges();
  if (!e.target.checked || !changes) return setAutosave(e.target.checked);
  e.target.checked = false;
  const box = $('#keep');
  $('#keepTitle').textContent = `Save ${count(changes, 'change')}?`;
  box.returnValue = '';
  box.showModal();
  box.addEventListener('close', () => {
    if (box.returnValue === 'save') saveChanges();
    if (box.returnValue === 'discard') {
      discardChanges();
      setAutosave(true);
    }
  }, { once: true });
});

$('#save').addEventListener('click', saveChanges);
$('#discard').addEventListener('click', discardChanges);

window.addEventListener('beforeunload', e => {
  if (!autosave && countChanges()) e.preventDefault();
});

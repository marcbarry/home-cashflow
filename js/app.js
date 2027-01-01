// ---------------------------------------------------------------- Events

const tripOf = el => state.trips.find(t => t.id === el.closest('[data-trip]')?.dataset.trip);

// Finds the piece of state an input belongs to.
function targetOf(el) {
  if (el.dataset.person) return state.people[el.dataset.person];
  const trip = tripOf(el);
  if (trip) {
    const extraId = el.closest('[data-extra]')?.dataset.extra;
    return extraId ? trip.extras.find(x => x.id === extraId) : trip;
  }
  const group = state.groups.find(g => g.id === el.closest('[data-group]')?.dataset.group);
  const itemId = el.closest('[data-item]')?.dataset.item;
  return itemId ? group.items.find(it => it.id === itemId) : group;
}

document.addEventListener('input', e => {
  const el = e.target;
  if (el.id === 'month' || el.id === 'year') {
    state.month = `${$('#year').value}-${$('#month').value.padStart(2, '0')}`;
  } else if (el.dataset.field) {
    const target = targetOf(el);
    const field = el.dataset.field === 'group-name' ? 'name' : el.dataset.field;
    if ('money' in el.dataset) {
      const value = parseMoney(el.value);
      el.setAttribute('aria-invalid', value === undefined);
      if (value === undefined) return;           // keep the last good amount
      target[field] = value;
    } else if ('date' in el.dataset) {
      const value = parseDate(el.value);
      el.setAttribute('aria-invalid', value === undefined);
      if (value === undefined) return;           // keep the last good date
      target[field] = value;
    } else if (field === 'away') {
      target.away[el.closest('[data-choice]').dataset.choice] = el.value;
    } else if (el.type === 'checkbox') {
      target[field] = el.checked;
      el.closest('.item').classList.toggle(field, el.checked);
      if (field === 'excluded') buildTrips();
    } else {
      target[field] = el.value;
      if (field === 'kind') buildTrips();
    }
  } else return;
  save();
  update();
});

// Pasting a list into a cost's name, amount or date fills downwards, one line per cost, adding rows as needed.
document.addEventListener('paste', e => {
  const el = e.target;
  const field = el.dataset?.field;
  if (!['name', 'cost', 'date'].includes(field) || !el.closest('[data-item]')) return;
  const lines = e.clipboardData.getData('text').trim().split(/\r?\n/).map(line => line.trim());
  if (lines.length < 2) return;      // a single value pastes as normal
  e.preventDefault();

  const { items } = state.groups.find(g => g.id === el.closest('[data-group]').dataset.group);
  let at = items.indexOf(targetOf(el));
  const unread = [];
  let first;

  if (field === 'name') {
    // Fills unnamed rows and adds the rest, so existing names are only replaced if selected.
    const replacing = el.selectionStart === 0 && el.selectionEnd === el.value.length;
    if (!replacing && items[at].name.trim()) at++;
    lines.filter(Boolean).forEach((name, i) => {
      const fits = items[at] && ((i === 0 && replacing) || !items[at].name.trim());
      if (!fits) items.splice(at, 0, newItem());
      items[at].name = name;
      first ??= items[at];
      at++;
    });
  } else {
    first = items[at];
    lines.forEach((line, i) => {
      const item = items[at + i] || items[items.push(newItem()) - 1];
      if (!line) return;             // a blank line leaves that row alone
      const value = field === 'cost' ? parseMoney(line) : parseDate(line);
      if (value === undefined) unread.push(item);
      else item[field] = value;
    });
  }

  save();
  build();
  const fieldOf = item => $(`[data-item="${item.id}"] [data-field="${field}"]`);
  unread.forEach(item => fieldOf(item).setAttribute('aria-invalid', true));
  fieldOf(first).focus();
});

// Going into an amount selects it, ready to type over. A second click places the cursor as usual.
let justEntered = null;
let mouseDown = false;
document.addEventListener('pointerdown', () => { mouseDown = true; }, true);
['pointerup', 'pointercancel'].forEach(type => document.addEventListener(type, () => { mouseDown = false; }, true));
document.addEventListener('focusin', e => {
  justEntered = 'money' in e.target.dataset ? e.target : null;
  if (!mouseDown) justEntered?.select();
});
document.addEventListener('click', e => {
  // With a mouse, wait for the click to finish, and leave it alone if part of the amount was dragged over.
  if (e.target === justEntered && e.target.selectionStart === e.target.selectionEnd) e.target.select();
  justEntered = null;
});

// Tidy amounts and dates once you leave the field.
document.addEventListener('focusout', e => {
  if (!e.target.dataset || !e.target.isConnected) return;
  if ('date' in e.target.dataset) {
    e.target.value = showDate(targetOf(e.target)?.[e.target.dataset.field] ?? '');
    e.target.setAttribute('aria-invalid', false);
  }
  if (!('money' in e.target.dataset)) return;
  const target = targetOf(e.target);
  if (!target) return;
  e.target.value = showMoney(target[e.target.dataset.field]);
  e.target.setAttribute('aria-invalid', false);
});

// Asks before deleting. Resolves to true only if Delete is pressed.
function confirmDelete(name, detail = '') {
  const box = $('#confirm');
  $('#confirmTitle').textContent = `Delete ${name}?`;
  $('#confirmDetail').textContent = `${detail} ${autosave ? "This can't be undone." : ''}`.trim();
  box.returnValue = '';
  box.showModal();
  return new Promise(done => box.addEventListener('close', () => done(box.returnValue === 'delete'), { once: true }));
}

const quoted = (name, fallback) => (name.trim() ? `"${name.trim()}"` : fallback);

document.addEventListener('click', async e => {
  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  const groupId = btn.closest('[data-group]')?.dataset.group;
  const group = state.groups.find(g => g.id === groupId);
  let focus;

  switch (btn.dataset.act) {
    case 'add-group': {
      const g = { id: newId(), name: '', items: [newItem()] };
      state.groups.push(g);
      focus = `[data-group="${g.id}"] [data-field="group-name"]`;
      break;
    }
    case 'delete-group':
      if (!await confirmDelete(quoted(group.name, 'this group'), group.items.length ? `It contains ${count(group.items.length, 'cost')}, which will be deleted too.` : '')) return;
      state.groups = state.groups.filter(g => g !== group);
      break;
    case 'add-item': {
      const it = newItem();
      group.items.push(it);
      focus = `[data-item="${it.id}"] [data-field="name"]`;
      break;
    }
    case 'delete-item': {
      const it = targetOf(btn);
      if (!await confirmDelete(quoted(it.name, 'this cost'))) return;
      group.items = group.items.filter(x => x !== it);
      break;
    }
    case 'add-extra': {
      const x = newExtra();
      tripOf(btn).extras.push(x);
      focus = `[data-extra="${x.id}"] [data-field="name"]`;
      break;
    }
    case 'delete-extra': {
      const trip = tripOf(btn);
      const x = targetOf(btn);
      if (!await confirmDelete(quoted(x.name, 'this extra'))) return;
      trip.extras = trip.extras.filter(y => y !== x);
      break;
    }
    case 'add-trip':
    case 'copy-trip': {
      const from = tripOf(btn);
      const t = from
        ? { ...from, id: newId(), name: `${from.name || 'Holiday'} (copy)`, away: { ...from.away }, extras: from.extras.map(x => ({ ...x, id: newId() })) }
        : newTrip();
      state.trips.splice(from ? state.trips.indexOf(from) + 1 : state.trips.length, 0, t);
      openTrips.add(t.id);
      focus = `[data-trip="${t.id}"] [data-field="name"]`;
      break;
    }
    case 'delete-trip': {
      const trip = tripOf(btn);
      if (!await confirmDelete(quoted(trip.name, 'this holiday'))) return;
      state.trips = state.trips.filter(t => t !== trip);
      break;
    }
    case 'export': return openTransfer('export');
    case 'import': return openTransfer('import');
    case 'close-transfer': return $('#transfer').close();
    case 'run-transfer': return $('#transfer').dataset.mode === 'export' ? copyCode() : importCode();
  }
  save();
  build();
  if (focus) $(focus).focus();
});

// ---------------------------------------------------------------- Import and export
// The whole plan as base64 text. It goes through UTF-8 bytes so that £, é and emoji survive.

function encodePlan(plan) {
  const bytes = new TextEncoder().encode(JSON.stringify(plan));
  let binary = '';
  bytes.forEach(b => { binary += String.fromCharCode(b); });
  return btoa(binary);
}

function decodePlan(code) {
  const text = code.trim();
  if (text.startsWith('{')) return clean(JSON.parse(text));      // contents of an older .json export
  const bytes = Uint8Array.from(atob(text.replace(/\s/g, '')), c => c.charCodeAt(0));
  return clean(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
}

function openTransfer(mode) {
  const exporting = mode === 'export';
  const code = $('#transferCode');
  $('#transfer').dataset.mode = mode;
  $('#transferTitle').textContent = exporting ? 'Export your plan' : 'Import a plan';
  $('#transferHelp').textContent = exporting
    ? 'Copy this code and import it in another browser. Anyone who has it can read your figures.'
    : 'Paste an exported code. It replaces everything on this page.';
  $('#transferRunLabel').textContent = exporting ? 'Copy code' : 'Replace my plan';
  $('#transferIcon').setAttribute('href', exporting ? '#icon-copy' : '#icon-import');
  $('#transferNote').textContent = '';
  code.readOnly = exporting;
  code.value = exporting ? encodePlan(state) : '';
  $('#transfer').showModal();
  code.focus();
  if (exporting) code.select();
}

async function copyCode() {
  const code = $('#transferCode');
  try {
    await navigator.clipboard.writeText(code.value);
    $('#transferNote').textContent = 'Copied.';
  } catch (e) {
    code.focus();
    code.select();
    $('#transferNote').textContent = "Couldn't copy automatically. The code is selected, so copy it by hand.";
  }
}

function importCode() {
  let plan;
  try {
    plan = decodePlan($('#transferCode').value);
  } catch (e) {
    $('#transferNote').textContent = "That code couldn't be read. Check you copied all of it.";
    return;
  }
  state = plan;
  save();
  build();
  $('#transfer').close();
}

// Remember which holidays are expanded when the list is rebuilt.
document.addEventListener('toggle', e => {
  const id = e.target.dataset?.trip;
  if (id) openTrips[e.target.open ? 'add' : 'delete'](id);
}, true);

// Keep two open tabs in step. With autosave off, what's on this page stays and is compared with the newly saved plan.
window.addEventListener('storage', e => {
  if (e.key !== STORE_KEY) return;
  saved = load();
  if (!autosave) return showSaving();
  state = structuredClone(saved);
  build();
});

// Pie chart tooltips
document.addEventListener('pointermove', e => {
  const mark = e.target.closest?.('[data-tip]');
  const tip = $('#tip');
  tip.hidden = !mark;
  if (!mark) return;
  tip.textContent = mark.dataset.tip;
  tip.style.left = Math.max(8, Math.min(e.clientX + 12, innerWidth - tip.offsetWidth - 8)) + 'px';
  tip.style.top = Math.max(8, e.clientY - tip.offsetHeight - 10) + 'px';
});

build();

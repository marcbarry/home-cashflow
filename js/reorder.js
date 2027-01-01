// ---------------------------------------------------------------- Reorder costs and groups
// Drag the grip in front of a cost or group, or focus it and use the up and down arrows. Costs can move between groups.

let drag = null;      // { kind: 'item' or 'group', id, el, y, to } while something is being dragged

function findItem(id) {
  const group = state.groups.findIndex(g => g.items.some(it => it.id === id));
  return { group, index: group < 0 ? -1 : state.groups[group].items.findIndex(it => it.id === id) };
}

// index is the gap to drop into: 0 is above the first cost, 1 is below it, and so on.
function moveItem(id, group, index) {
  const from = findItem(id);
  if (from.group < 0) return;
  const [item] = state.groups[from.group].items.splice(from.index, 1);
  if (from.group === group && from.index < index) index--;
  state.groups[group].items.splice(index, 0, item);
  save();
  build();
  $(`[data-item="${id}"] [data-grip="item"]`).focus();
}

function moveGroup(id, index) {
  const from = state.groups.findIndex(g => g.id === id);
  if (from < 0) return;
  const [group] = state.groups.splice(from, 1);
  state.groups.splice(from < index ? index - 1 : index, 0, group);
  save();
  build();
  $(`[data-group="${id}"] [data-grip="group"]`).focus();
}

// How many of these boxes have their middle above the pointer, which is the gap it is nearest.
const gapIn = boxes => boxes.filter(r => r.top + r.height / 2 < drag.y).length;

function showLine(y, box) {
  const line = $('#dropLine');
  line.hidden = false;
  line.style.top = `${y - 1}px`;
  line.style.left = `${box.left}px`;
  line.style.width = `${box.width}px`;
}

// Works out where the pointer would drop it and draws the line there.
function aim() {
  const lists = [...document.querySelectorAll('[data-items]')].map(el => ({ el, box: el.getBoundingClientRect() }));

  if (drag.kind === 'group') {
    const boxes = [...document.querySelectorAll('[data-group]')].map(el => el.getBoundingClientRect());
    const index = gapIn(boxes);
    drag.to = { index };
    showLine(index < boxes.length ? boxes[index].top - 8 : boxes[boxes.length - 1].bottom + 8, lists[0].box);
    return;
  }

  const distance = ({ box }) => Math.max(box.top - drag.y, drag.y - box.bottom, 0);
  const group = lists.reduce((best, list, i) => (distance(list) < distance(lists[best]) ? i : best), 0);
  const { el, box } = lists[group];
  const rows = [...el.querySelectorAll('[data-item]')].map(row => row.getBoundingClientRect());
  const index = gapIn(rows);
  drag.to = { group, index };
  showLine(!rows.length ? box.top : index < rows.length ? rows[index].top : rows[rows.length - 1].bottom, box);
}

// Scrolls the page while the pointer is held near the top or bottom.
function dragFrame() {
  if (!drag) return;
  if (!drag.el.isConnected) return endDrag();
  const edge = 60;
  const by = drag.y < edge ? drag.y - edge : drag.y > innerHeight - edge ? drag.y - innerHeight + edge : 0;
  if (by) scrollBy(0, by / 5);
  aim();
  requestAnimationFrame(dragFrame);
}

function endDrag() {
  drag.el.classList.remove('dragging');
  document.documentElement.classList.remove('is-dragging');
  $('#dropLine').hidden = true;
  drag = null;
}

document.addEventListener('pointerdown', e => {
  const grip = e.target.closest('[data-grip]');
  if (!grip || e.button !== 0 || drag) return;
  const kind = grip.dataset.grip;
  const el = grip.closest(`[data-${kind}]`);
  grip.setPointerCapture(e.pointerId);
  drag = { kind, id: el.dataset[kind], el, y: e.clientY, to: null };
  el.classList.add('dragging');
  document.documentElement.classList.add('is-dragging');
  requestAnimationFrame(dragFrame);
});

document.addEventListener('pointermove', e => { if (drag) drag.y = e.clientY; });

document.addEventListener('pointerup', e => {
  if (!drag) return;
  drag.y = e.clientY;
  aim();
  const { kind, id, to } = drag;
  endDrag();
  if (kind === 'group') {
    const index = state.groups.findIndex(g => g.id === id);
    if (to.index !== index && to.index !== index + 1) moveGroup(id, to.index);
    return;
  }
  const from = findItem(id);
  const same = from.group === to.group && (to.index === from.index || to.index === from.index + 1);
  if (!same) moveItem(id, to.group, to.index);
});

document.addEventListener('pointercancel', () => { if (drag) endDrag(); });

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && drag) return endDrag();
  const grip = e.target.closest?.('[data-grip]');
  if (!grip || drag || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
  e.preventDefault();
  const up = e.key === 'ArrowUp';
  if (grip.dataset.grip === 'group') {
    const id = grip.closest('[data-group]').dataset.group;
    const index = state.groups.findIndex(g => g.id === id);
    if (up ? index > 0 : index < state.groups.length - 1) moveGroup(id, up ? index - 1 : index + 2);
    return;
  }
  const id = grip.closest('[data-item]').dataset.item;
  const { group, index } = findItem(id);
  const last = state.groups[group].items.length - 1;
  if (up) {
    if (index > 0) moveItem(id, group, index - 1);
    else if (group > 0) moveItem(id, group - 1, state.groups[group - 1].items.length);
  } else if (index < last) moveItem(id, group, index + 2);
  else if (group < state.groups.length - 1) moveItem(id, group + 1, 0);
});

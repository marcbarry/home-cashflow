// ---------------------------------------------------------------- Reorder costs
// Drag the grip in front of a cost, or focus it and use the up and down arrows. Costs can move between groups.

let drag = null;      // { id, row, y, to: { group, index } } while a cost is being dragged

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
  $(`[data-item="${id}"] [data-grip]`).focus();
}

// Works out the gap nearest the pointer and draws the line there.
function aim() {
  const lists = [...document.querySelectorAll('[data-items]')].map(el => ({ el, box: el.getBoundingClientRect() }));
  const distance = ({ box }) => Math.max(box.top - drag.y, drag.y - box.bottom, 0);
  const group = lists.reduce((best, list, i) => (distance(list) < distance(lists[best]) ? i : best), 0);
  const { el, box } = lists[group];
  const rows = [...el.querySelectorAll('[data-item]')].map(row => row.getBoundingClientRect());
  const index = rows.filter(r => r.top + r.height / 2 < drag.y).length;
  drag.to = { group, index };

  const line = $('#dropLine');
  const y = !rows.length ? box.top : index < rows.length ? rows[index].top : rows[rows.length - 1].bottom;
  line.hidden = false;
  line.style.top = `${y - 1}px`;
  line.style.left = `${box.left}px`;
  line.style.width = `${box.width}px`;
}

// Scrolls the page while the pointer is held near the top or bottom.
function dragFrame() {
  if (!drag) return;
  if (!drag.row.isConnected) return endDrag();
  const edge = 60;
  const by = drag.y < edge ? drag.y - edge : drag.y > innerHeight - edge ? drag.y - innerHeight + edge : 0;
  if (by) scrollBy(0, by / 5);
  aim();
  requestAnimationFrame(dragFrame);
}

function endDrag() {
  drag.row.classList.remove('dragging');
  document.documentElement.classList.remove('is-dragging');
  $('#dropLine').hidden = true;
  drag = null;
}

document.addEventListener('pointerdown', e => {
  const grip = e.target.closest('[data-grip]');
  if (!grip || e.button !== 0 || drag) return;
  const row = grip.closest('[data-item]');
  grip.setPointerCapture(e.pointerId);
  drag = { id: row.dataset.item, row, y: e.clientY, to: null };
  row.classList.add('dragging');
  document.documentElement.classList.add('is-dragging');
  requestAnimationFrame(dragFrame);
});

document.addEventListener('pointermove', e => { if (drag) drag.y = e.clientY; });

document.addEventListener('pointerup', e => {
  if (!drag) return;
  drag.y = e.clientY;
  aim();
  const { id, to } = drag;
  const from = findItem(id);
  endDrag();
  const same = from.group === to.group && (to.index === from.index || to.index === from.index + 1);
  if (!same) moveItem(id, to.group, to.index);
});

document.addEventListener('pointercancel', () => { if (drag) endDrag(); });

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && drag) return endDrag();
  const grip = e.target.closest?.('[data-grip]');
  if (!grip || drag || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
  e.preventDefault();
  const id = grip.closest('[data-item]').dataset.item;
  const { group, index } = findItem(id);
  const last = state.groups[group].items.length - 1;
  if (e.key === 'ArrowUp') {
    if (index > 0) moveItem(id, group, index - 1);
    else if (group > 0) moveItem(id, group - 1, state.groups[group - 1].items.length);
  } else if (index < last) moveItem(id, group, index + 2);
  else if (group < state.groups.length - 1) moveItem(id, group + 1, 0);
});

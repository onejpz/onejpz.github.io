import * as store from './store.js';
import { el, num, header } from './ui.js';

header('history.html');
const data = await store.load();
const byId = Object.fromEntries(data.records.map((r) => [r.id, r]));
const only = location.hash.slice(1);
const entries = data.history.filter((h) => !only || h.recordId === only);
const list = document.getElementById('list');

if (only) {
  const all = el('a', { href: 'history.html', textContent: '전체 보기' });
  all.onclick = () => setTimeout(() => location.reload());
  list.append(el('p', {}, all));
}
if (entries.length === 0) list.append(el('p', { className: 'muted', textContent: '고친 기록이 없습니다.' }));

for (const h of entries) {
  const r = byId[h.recordId];
  const box = el('section', { className: 'card' });
  box.append(el('div', { className: 'card-head' },
    el('div', {}, el('h2', { textContent: r ? r.precinct.name : h.recordId }),
      el('small', { textContent: `${new Date(h.at).toLocaleString('ko-KR')} · ${h.revision - 1}번째로 고침` }))));
  const t = el('table', {}, el('tr', {}, el('th', { textContent: '항목' }), el('th', { textContent: '고치기 전 → 고친 뒤' })));
  for (const c of h.changes) {
    t.append(el('tr', {}, el('td', { textContent: c.field }),
      el('td', { className: 'change' }, el('s', { textContent: num(c.before) }), ` → ${num(c.after)}`)));
  }
  box.append(t, el('p', { className: 'muted', textContent: `이유: ${h.reason}` }));
  list.append(box);
}

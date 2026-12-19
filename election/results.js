import { STATUS, statusOf, checksum, sumVotes } from './core.js';
import * as store from './store.js';
import { el, num, badge, header } from './ui.js';

header('index.html');
const list = document.getElementById('list');
const q = document.getElementById('q');

const EXPLAIN = {
  [STATUS.CONFIRMED]: '두 사람이 사진과 숫자가 같다고 확인했습니다.',
  [STATUS.REVIEW]: '한 사람만 확인했습니다. 한 사람이 더 확인하면 확정됩니다.',
  [STATUS.SUSPECT]: '숫자끼리 맞지 않습니다. 잘못 적혔을 수 있어 확인이 필요합니다.',
};
// 사유는 고르기만 한다. 자유 입력을 두면 사람 이름 같은 개인정보가 섞여 들어갈 수 있다.
const REASONS = ['사진과 다르게 읽혔음', '손으로 잘못 넣었음', '다른 칸의 숫자를 넣었음', '다른 투표구의 숫자였음'];

function card(r) {
  const c = r.counts;
  const sum = checksum(c);
  const p = r.precinct;
  const status = statusOf(r);
  const box = el('section', { className: 'card' });
  box.append(
    el('div', { className: 'card-head' },
      el('div', {}, el('h2', { textContent: p.name }), el('small', { textContent: `${p.sido} ${p.sigungu} ${p.dong}` })),
      badge(r)),
    el('p', { className: 'explain', textContent: EXPLAIN[status] }));

  const t = el('table', {}, el('tr', {}, el('th', { textContent: '후보' }), el('th', { textContent: '득표' })));
  for (const cand of c.candidates) t.append(el('tr', {}, el('td', { textContent: cand.name }), el('td', { textContent: num(cand.votes) })));
  t.append(el('tr', {}, el('td', { textContent: '무효' }), el('td', { textContent: num(c.invalid) })));
  t.append(el('tr', { className: 'total' }, el('td', { textContent: '투표수' }), el('td', { textContent: num(c.total) })));
  box.append(t);

  box.append(el('p', {
    className: `check ${sum.ok ? 'ok' : 'bad'}`,
    textContent: sum.ok
      ? `계산이 맞습니다: 득표 ${num(sumVotes(c))} + 무효 ${num(c.invalid)} = ${num(c.total)}`
      : `계산이 안 맞습니다: 득표 ${num(sumVotes(c))} + 무효 ${num(c.invalid)} = ${num(sum.expected)}인데 투표수는 ${num(c.total)} (${num(Math.abs(sum.diff))}표 차이)`,
  }));

  const actions = el('div', { className: 'actions' });
  if (status === STATUS.REVIEW) {
    const ok = el('button', { className: 'primary', textContent: '숫자가 맞아요' });
    ok.onclick = async () => {
      if (!(await store.confirm(r))) alert('이 기기에서는 이미 확인했습니다. 다른 한 사람이 확인해야 확정됩니다.');
      render();
    };
    actions.append(ok);
  }
  const edit = el('button', { textContent: '숫자가 틀렸어요' });
  edit.onclick = () => actions.replaceWith(editForm(r));
  actions.append(edit);
  box.append(actions, proof(r));
  return box;
}

// 증명 정보: 출처, 수집일, 원본 지문, 고친 기록, 원본 대조.
function proof(r) {
  const revs = r.revision - 1;
  const meta = el('dl', { className: 'meta' });
  const add = (k, v) => meta.append(el('dt', { textContent: k }), el('dd', {}, v));
  add('출처', r.source.label);
  add('수집일', r.collectedAt);
  add('확인한 사람', `${new Set(r.confirmations).size}명`);
  add('고친 횟수', revs ? el('a', { href: `history.html#${r.id}`, textContent: `${revs}번 · 고친 기록 보기` }) : '없음');
  add('원본 사진 지문', el('code', { textContent: r.sha256 }));

  const result = el('p', { className: 'verify', role: 'status' });
  const pick = el('input', { type: 'file', accept: 'image/*', className: 'hidden', id: `v-${r.id}` });
  pick.onchange = async () => {
    const f = pick.files[0];
    if (!f) return;
    const same = (await store.sha256(await f.arrayBuffer())) === r.sha256;
    result.className = `verify ${same ? 'ok' : 'bad'}`;
    result.textContent = same ? '✓ 같은 사진입니다. 지문이 일치합니다.' : '✕ 다른 사진입니다. 지문이 일치하지 않습니다.';
    pick.value = '';
  };
  const d = el('details', { className: 'more' }, el('summary', { textContent: '증명 정보' }), meta,
    el('div', { className: 'actions' }, el('label', { className: 'button', htmlFor: pick.id, textContent: '원본 사진과 대조하기' }), pick),
    el('p', { className: 'muted', textContent: '원본 사진을 고르면 이 기기 안에서 지문을 계산해 비교합니다. 사진은 어디에도 보내지 않습니다.' }),
    result);
  store.getImage(r.id).then((blob) => {
    if (blob) d.append(el('img', { className: 'thumb', src: URL.createObjectURL(blob), alt: `${r.precinct.name} 개표상황표 (이름·서명을 가린 사본)` }));
  }).catch(() => {});
  return d;
}

function editForm(r) {
  const form = el('form', {});
  const field = (label, value) => {
    const i = el('input', { type: 'number', inputMode: 'numeric', min: 0, required: true, value });
    form.append(el('label', { textContent: label }, i));
    return i;
  };
  const inputs = r.counts.candidates.map((cand) => field(cand.name, cand.votes));
  const invalid = field('무효', r.counts.invalid);
  const total = field('투표수', r.counts.total);
  const reason = el('select', { required: true }, el('option', { value: '', textContent: '고르세요' }),
    ...REASONS.map((t) => el('option', { textContent: t })));
  form.append(
    el('label', { textContent: '왜 고치나요?' }, reason),
    el('p', { className: 'muted', textContent: '고치기 전 숫자는 지워지지 않고 "고친 기록"에 공개됩니다. 고치면 확인을 처음부터 다시 받습니다.' }));
  const cancel = el('button', { type: 'button', textContent: '그만두기' });
  cancel.onclick = render;
  form.append(el('div', { className: 'actions' }, el('button', { className: 'primary', textContent: '고친 숫자 저장' }), cancel));
  form.onsubmit = async (e) => {
    e.preventDefault();
    await store.amend(r, {
      candidates: r.counts.candidates.map((cand, i) => ({ name: cand.name, votes: inputs[i].valueAsNumber })),
      invalid: invalid.valueAsNumber, total: total.valueAsNumber,
    }, reason.value);
    render();
  };
  return form;
}

async function render() {
  const data = await store.load();
  document.getElementById('title').textContent = data.election.name;
  document.getElementById('notice').replaceChildren(...(data.sample
    ? [el('p', { className: 'notice', textContent: '아래 숫자는 화면 확인용 예시입니다. 실제 선거 결과가 아닙니다.' })] : []));
  const count = (s) => data.records.filter((r) => statusOf(r) === s).length;
  document.getElementById('tiles').replaceChildren(
    ...[['투표구', data.records.length], [STATUS.CONFIRMED, count(STATUS.CONFIRMED)],
      [STATUS.REVIEW, count(STATUS.REVIEW)], [STATUS.SUSPECT, count(STATUS.SUSPECT)]]
      .map(([k, v]) => el('div', { className: 'tile' }, el('b', { textContent: v }), el('span', { textContent: k }))));
  const word = q.value.trim();
  const order = [STATUS.SUSPECT, STATUS.REVIEW, STATUS.CONFIRMED];
  const shown = data.records
    .filter((r) => !word || Object.values(r.precinct).join(' ').includes(word))
    .sort((a, b) => order.indexOf(statusOf(a)) - order.indexOf(statusOf(b)) || a.precinct.name.localeCompare(b.precinct.name, 'ko'));
  list.replaceChildren(...(shown.length ? shown.map(card) : [el('p', { className: 'muted', textContent: '찾는 투표구가 없습니다.' })]));
}

q.oninput = render;
document.getElementById('export').onclick = async () => {
  for (const [name, text] of Object.entries(await store.exportData())) {
    el('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name }).click();
  }
};

render();

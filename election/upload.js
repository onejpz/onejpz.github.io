import { checksum } from './core.js';
import * as store from './store.js';
import { el, num, header } from './ui.js';

header('upload.html');
const $ = (id) => document.getElementById(id);
const view = $('view');
const clean = document.createElement('canvas'); // 위치·기기 정보 없는 화소 + 모자이크. 보관과 숫자 읽기에는 이것만 쓴다.
let src = null;       // 원본 화소. 메모리에만 있고 저장하면 버린다.
let fileHash = null;
let regions = [];
let mode = null;      // 그리기 버튼을 눌렀을 때만 사진 위를 끌어 영역을 바꿀 수 있다.

const LAST = 'election.lastPrecinct'; // 시·도, 구·시·군, 읍·면·동만 기억해 다음 입력을 줄인다.
const election = (await store.load()).election;

// 서명·날인란은 표 아래쪽에 있으므로 기본으로 아래 띠를 가린다.
const defaults = () => [
  { type: 'mask', x: 0, y: 0.78, w: 1, h: 0.22 },
  { type: 'num', x: 0.5, y: 0.2, w: 0.45, h: 0.55 },
];

$('file').onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  fileHash = await store.sha256(await file.arrayBuffer());
  let bmp;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    alert('이 파일은 사진으로 열 수 없습니다. 다른 사진을 골라 주세요.');
    return;
  }
  // 화소만 다시 그리므로 사진 파일에 들어 있던 위치·기기·촬영 시각 정보는 여기서 사라진다.
  const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
  src = document.createElement('canvas');
  src.width = Math.round(bmp.width * scale);
  src.height = Math.round(bmp.height * scale);
  src.getContext('2d').drawImage(bmp, 0, 0, src.width, src.height);
  bmp.close();
  e.target.value = '';
  regions = defaults();
  setMode(null);
  $('hash').textContent = fileHash;
  $('noNames').checked = false;
  $('regionCard').hidden = false;
  draw();
  $('regionCard').scrollIntoView({ behavior: 'smooth' });
  readNumbers();
};

function draw() {
  const W = src.width, H = src.height;
  clean.width = W; clean.height = H;
  const c = clean.getContext('2d');
  c.drawImage(src, 0, 0);
  const tiny = document.createElement('canvas');
  for (const r of regions.filter((r) => r.type === 'mask')) {
    const [x, y, w, h] = [r.x * W, r.y * H, r.w * W, r.h * H].map(Math.round);
    if (w < 2 || h < 2) continue;
    const block = Math.max(16, Math.round(Math.max(W, H) / 40));
    tiny.width = Math.max(1, Math.round(w / block));
    tiny.height = Math.max(1, Math.round(h / block));
    tiny.getContext('2d').drawImage(src, x, y, w, h, 0, 0, tiny.width, tiny.height);
    c.imageSmoothingEnabled = false;
    c.drawImage(tiny, 0, 0, tiny.width, tiny.height, x, y, w, h);
    c.imageSmoothingEnabled = true;
  }
  view.width = W; view.height = H;
  const v = view.getContext('2d');
  v.drawImage(clean, 0, 0);
  v.lineWidth = Math.max(3, W / 300);
  v.setLineDash([v.lineWidth * 3, v.lineWidth * 2]);
  for (const r of regions) {
    v.strokeStyle = r.type === 'mask' ? '#d33' : '#1f6fe0';
    v.strokeRect(r.x * W, r.y * H, r.w * W, r.h * H);
  }
}

function setMode(m) {
  mode = m;
  $('modeMask').setAttribute('aria-pressed', m === 'mask');
  $('modeNum').setAttribute('aria-pressed', m === 'num');
  view.classList.toggle('drawing', !!m);
}
$('modeMask').onclick = () => setMode(mode === 'mask' ? null : 'mask');
$('modeNum').onclick = () => setMode(mode === 'num' ? null : 'num');
$('reset').onclick = () => { regions = defaults(); setMode(null); draw(); };

// 끌어서 영역 그리기. 숫자 칸은 하나만 두고, 가릴 곳은 계속 추가된다.
let drag = null;
const pos = (e) => {
  const b = view.getBoundingClientRect();
  return { x: Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)), y: Math.min(1, Math.max(0, (e.clientY - b.top) / b.height)) };
};
view.onpointerdown = (e) => {
  if (!mode) return;
  view.setPointerCapture(e.pointerId);
  const p = pos(e);
  const kept = regions;
  if (mode === 'num') regions = regions.filter((r) => r.type !== 'num');
  drag = { start: p, kept, region: { type: mode, x: p.x, y: p.y, w: 0, h: 0 } };
  regions.push(drag.region);
};
view.onpointermove = (e) => {
  if (!drag) return;
  const p = pos(e), s = drag.start;
  Object.assign(drag.region, { x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) });
  draw();
};
view.onpointerup = view.onpointercancel = () => {
  if (!drag) return;
  if (drag.region.w < 0.02 || drag.region.h < 0.02) regions = drag.kept; // 살짝 누른 것은 무시
  drag = null;
  draw();
};

// 숫자 칸만 잘라서 읽는다. 읽는 프로그램과 언어 파일이 이 사이트 안에 있어 밖으로 나가는 요청이 없다.
async function readNumbers() {
  const r = regions.find((r) => r.type === 'num');
  const state = $('ocrState');
  if (!r) { state.textContent = '숫자 칸을 먼저 그려 주세요.'; return; }
  $('ocr').disabled = true;
  state.textContent = '숫자를 읽는 중입니다…';
  let numbers = [];
  try {
    const W = clean.width, H = clean.height;
    const crop = document.createElement('canvas');
    crop.width = Math.round(r.w * W); crop.height = Math.round(r.h * H); // 확대하면 글자가 너무 커져 잘 못 읽는다
    const cc = crop.getContext('2d');
    cc.filter = 'grayscale(1) contrast(1.4)';
    cc.drawImage(clean, r.x * W, r.y * H, r.w * W, r.h * H, 0, 0, crop.width, crop.height);
    const base = new URL('vendor/tesseract/', location.href).href;
    const worker = await Tesseract.createWorker('eng', 1, {
      workerPath: base + 'worker.min.js', corePath: base, langPath: base, gzip: true, workerBlobURL: false,
      logger: (m) => { if (m.status === 'recognizing text') state.textContent = `숫자를 읽는 중입니다… ${Math.round(m.progress * 100)}%`; },
    });
    await worker.setParameters({ tessedit_char_whitelist: '0123456789,', tessedit_pageseg_mode: '11' });
    const { data } = await worker.recognize(crop);
    await worker.terminate();
    numbers = (data.text.match(/\d[\d,]*/g) ?? []).map((t) => Number(t.replace(/,/g, ''))).filter(Number.isFinite);
  } catch {
    numbers = [];
  }
  fill(numbers);
  $('ocr').disabled = false;
}
$('ocr').onclick = () => { setMode(null); readNumbers(); };

// 읽은 순서대로 후보 득표, 무효, 투표수에 넣는다. 맞는지는 사람이 본다.
function fill(numbers) {
  const names = election.candidates ?? [];
  const nCand = names.length || Math.max(2, numbers.length - 2);
  const fits = numbers.length === nCand + 2;
  $('ocrState').textContent = fits
    ? '숫자를 읽었습니다. 아래에서 사진과 같은지 봐 주세요.'
    : '숫자를 다 읽지 못했습니다. 아래에 직접 넣어 주세요.';
  $('ocrRaw').textContent = numbers.length && !fits ? `읽힌 숫자: ${numbers.map(num).join(' · ')}` : '';
  $('cands').replaceChildren();
  for (let i = 0; i < nCand; i++) addCand(names[i] ?? '', fits ? numbers[i] : '');
  $('invalid').value = fits ? numbers[nCand] : '';
  $('total').value = fits ? numbers[nCand + 1] : '';
  const last = JSON.parse(localStorage.getItem(LAST) ?? '{}');
  for (const k of ['sido', 'sigungu', 'dong']) if (!$(k).value) $(k).value = last[k] ?? '';
  $('form').hidden = false;
  updateSum();
}

function addCand(name, votes) {
  const row = el('div', { className: 'row' },
    el('label', { textContent: '후보' }, el('input', { type: 'text', required: true, value: name, className: 'cname' })),
    el('label', { textContent: '득표' }, el('input', { type: 'number', inputMode: 'numeric', min: 0, required: true, value: votes, className: 'cvotes' })),
    el('button', { type: 'button', textContent: '빼기', onclick: () => { row.remove(); updateSum(); } }));
  $('cands').append(row);
}
$('addCand').onclick = () => addCand('', '');

function readCounts() {
  return {
    candidates: [...$('cands').children].map((r) => ({ name: r.querySelector('.cname').value.trim(), votes: r.querySelector('.cvotes').valueAsNumber })),
    invalid: $('invalid').valueAsNumber, total: $('total').valueAsNumber,
  };
}

function updateSum() {
  const c = readCounts();
  const line = $('sumLine');
  if ([...c.candidates.map((x) => x.votes), c.invalid, c.total].some(Number.isNaN)) {
    line.className = 'check'; line.textContent = '숫자를 모두 넣으면 계산이 맞는지 바로 알려 드립니다.';
    return;
  }
  const s = checksum(c);
  line.className = `check ${s.ok ? 'ok' : 'bad'}`;
  line.textContent = s.ok
    ? `계산이 맞습니다: 득표 + 무효 = 투표수 (${num(c.total)})`
    : `계산이 안 맞습니다: 득표 + 무효 = ${num(s.expected)}인데 투표수는 ${num(c.total)} (${num(Math.abs(s.diff))}표 차이). 사진을 다시 봐 주세요.`;
}
$('form').oninput = updateSum;

$('form').onsubmit = async (e) => {
  e.preventDefault();
  const counts = readCounts();
  if (counts.candidates.length === 0) { alert('후보를 1명 이상 넣어 주세요.'); return; }
  if (!checksum(counts).ok && !confirm('계산이 맞지 않습니다. 사진에 적힌 그대로라면 "입력 오류 의심"으로 저장됩니다. 저장할까요?')) return;
  const precinct = { sido: $('sido').value.trim(), sigungu: $('sigungu').value.trim(), dong: $('dong').value.trim(), name: $('pname').value.trim() };
  const record = await store.addRecord({ precinct, counts, source: { type: 'photo-ocr', label: '개표상황표 사진' }, sha256: fileHash });
  const blob = await new Promise((ok) => clean.toBlob(ok, 'image/jpeg', 0.85));
  await store.putImage(record.id, blob);
  localStorage.setItem(LAST, JSON.stringify({ sido: precinct.sido, sigungu: precinct.sigungu, dong: precinct.dong }));
  src = null;
  location.href = 'index.html';
};

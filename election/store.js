// 저장소. 공개 데이터는 data/*.json, 이 기기에서 입력한 것은 브라우저 안에만 둔다.
// 서버를 붙일 때는 이 파일만 바꾸면 된다. 서버로 보내는 것은 없다.
import { diffCounts } from './core.js';

const K = { records: 'election.records', history: 'election.history', secret: 'election.reviewerSecret' };
const read = (k) => JSON.parse(localStorage.getItem(k) ?? '[]');
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

export async function sha256(data) {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  return hex(await crypto.subtle.digest('SHA-256', bytes));
}

// 확인자 구분용 익명 값. 비밀값은 이 기기를 떠나지 않고, 기록마다 다른 해시가 되어
// 한 사람의 확인 기록끼리 서로 연결되지 않는다.
async function reviewerHash(recordId) {
  let secret = localStorage.getItem(K.secret);
  if (!secret) {
    secret = hex(crypto.getRandomValues(new Uint8Array(32)));
    localStorage.setItem(K.secret, secret);
  }
  return sha256(`${secret}:${recordId}`);
}

export async function load() {
  const get = (f) => fetch(new URL(`./data/${f}`, import.meta.url), { cache: 'no-cache' }).then((r) => r.json());
  const [results, history] = await Promise.all([get('results.json'), get('history.json')]);
  const local = read(K.records);
  const localIds = new Set(local.map((r) => r.id));
  return {
    election: results.election,
    sample: !!results.sample,
    records: [...results.records.filter((r) => !localIds.has(r.id)), ...local],
    history: [...history.entries, ...read(K.history)].sort((a, b) => b.at.localeCompare(a.at)),
    localIds,
  };
}

function saveLocal(record) {
  write(K.records, [...read(K.records).filter((r) => r.id !== record.id), record]);
}

export async function addRecord({ precinct, counts, source, sha256: hash }) {
  const id = `r-${hex(crypto.getRandomValues(new Uint8Array(6)))}`;
  const record = {
    id, precinct, counts, source,
    collectedAt: new Date().toLocaleDateString('sv-SE'),
    sha256: hash,
    confirmations: [await reviewerHash(id)],
    revision: 1,
  };
  saveLocal(record);
  return record;
}

export async function confirm(record) {
  const h = await reviewerHash(record.id);
  if (record.confirmations.includes(h)) return false;
  saveLocal({ ...record, confirmations: [...record.confirmations, h] });
  return true;
}

// 덮어쓰지 않는다. 바뀐 값마다 이전·이후를 변경 이력에 남기고, 확인은 처음부터 다시 받는다.
export async function amend(record, counts, reason) {
  const changes = diffCounts(record.counts, counts);
  if (changes.length === 0) return null;
  const revision = record.revision + 1;
  const entry = {
    id: `h-${hex(crypto.getRandomValues(new Uint8Array(6)))}`,
    recordId: record.id, revision, at: new Date().toISOString(), reason, changes,
  };
  write(K.history, [...read(K.history), entry]);
  saveLocal({ ...record, counts, revision, confirmations: [await reviewerHash(record.id)] });
  return entry;
}

// 사진은 EXIF를 지우고 모자이크한 사본만 보관한다.
const db = () => new Promise((ok, fail) => {
  const req = indexedDB.open('election', 1);
  req.onupgradeneeded = () => req.result.createObjectStore('images');
  req.onsuccess = () => ok(req.result);
  req.onerror = () => fail(req.error);
});
const tx = async (mode, fn) => {
  const d = await db();
  return new Promise((ok, fail) => {
    const req = fn(d.transaction('images', mode).objectStore('images'));
    req.onsuccess = () => ok(req.result);
    req.onerror = () => fail(req.error);
  });
};
export const putImage = (id, blob) => tx('readwrite', (s) => s.put(blob, id));
export const getImage = (id) => tx('readonly', (s) => s.get(id));

export async function exportData() {
  let { election, records, history, sample, localIds } = await load();
  if (sample) { // 예시 데이터는 내보내지 않는다
    records = records.filter((r) => localIds.has(r.id));
    history = history.filter((h) => !h.id.startsWith('h-sample'));
  }
  return {
    'results.json': JSON.stringify({ election, records }, null, 2),
    'history.json': JSON.stringify({ entries: [...history].reverse() }, null, 2),
  };
}

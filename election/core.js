// 브라우저와 검증 스크립트(tools/validate.mjs)가 함께 쓰는 규칙.
// 상태는 저장하지 않고 항상 숫자와 확인 기록에서 계산한다.

export const STATUS = {
  SUSPECT: '입력 오류 의심',
  CONFIRMED: '확정',
  REVIEW: '검토 중',
};

// 투표구 단위 집계만 허용한다. 아래 이름의 필드는 어디에도 둘 수 없다.
export const FORBIDDEN_KEYS = [
  'ip', 'ipaddress', 'useragent', 'email', 'phone', 'account', 'accountid',
  'userid', 'username', 'uploader', 'uploadedby', 'voter', 'voters',
  'votername', 'voterid', 'voterroll', 'residentnumber', 'birthdate',
  'address', 'exif', 'gps', 'latitude', 'longitude', 'deviceid',
];

export const sumVotes = (counts) =>
  counts.candidates.reduce((s, c) => s + c.votes, 0);

export function checksum(counts) {
  const expected = sumVotes(counts) + counts.invalid;
  return { ok: expected === counts.total, expected, diff: counts.total - expected };
}

export function statusOf(record) {
  if (!checksum(record.counts).ok) return STATUS.SUSPECT;
  return new Set(record.confirmations).size >= 2 ? STATUS.CONFIRMED : STATUS.REVIEW;
}

const isCount = (n) => Number.isInteger(n) && n >= 0;

function findForbidden(value, path, out) {
  if (Array.isArray(value)) {
    value.forEach((v, i) => findForbidden(v, `${path}[${i}]`, out));
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      const norm = k.toLowerCase().replace(/[^a-z]/g, '');
      if (FORBIDDEN_KEYS.includes(norm)) out.push(`${path}.${k}: 저장할 수 없는 필드`);
      findForbidden(v, `${path}.${k}`, out);
    }
  }
}

export function validateRecord(r) {
  const e = [];
  const at = `record ${r.id ?? '(id 없음)'}`;
  if (!r.id) e.push(`${at}: id 없음`);
  const p = r.precinct ?? {};
  for (const k of ['sido', 'sigungu', 'dong', 'name']) {
    if (!p[k]) e.push(`${at}: precinct.${k} 없음`);
  }
  const c = r.counts;
  if (!c || !Array.isArray(c.candidates) || c.candidates.length === 0) {
    e.push(`${at}: counts.candidates 없음`);
  } else {
    for (const cand of c.candidates) {
      if (!cand.name) e.push(`${at}: 후보 이름 없음`);
      if (!isCount(cand.votes)) e.push(`${at}: ${cand.name} 득표수가 0 이상의 정수가 아님`);
    }
    if (!isCount(c.invalid)) e.push(`${at}: 무효표가 0 이상의 정수가 아님`);
    if (!isCount(c.total)) e.push(`${at}: 투표수가 0 이상의 정수가 아님`);
  }
  if (!r.source?.label) e.push(`${at}: 출처 없음`);
  if (!['photo-ocr', 'manual'].includes(r.source?.type)) e.push(`${at}: source.type 오류`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.collectedAt ?? '')) e.push(`${at}: 수집일(YYYY-MM-DD) 없음`);
  if (!/^[0-9a-f]{64}$/.test(r.sha256 ?? '')) e.push(`${at}: 원본 SHA-256 해시 없음`);
  if (!Array.isArray(r.confirmations)) e.push(`${at}: confirmations 배열 없음`);
  else if (r.confirmations.some((h) => !/^[0-9a-f]{64}$/.test(h))) {
    e.push(`${at}: 확인 기록은 익명 해시여야 함`);
  }
  if (!Number.isInteger(r.revision) || r.revision < 1) e.push(`${at}: revision 오류`);
  findForbidden(r, at, e);
  return e;
}

export function validateDataset(results, history) {
  const e = [];
  const ids = new Set();
  for (const r of results.records ?? []) {
    e.push(...validateRecord(r));
    if (ids.has(r.id)) e.push(`record ${r.id}: id 중복`);
    ids.add(r.id);
  }
  const perRecord = {};
  const seen = new Set();
  for (const h of history.entries ?? []) {
    const at = `history ${h.id ?? '(id 없음)'}`;
    if (!h.id || seen.has(h.id)) e.push(`${at}: id 없음 또는 중복`);
    seen.add(h.id);
    if (!ids.has(h.recordId)) e.push(`${at}: 없는 record를 가리킴`);
    if (!h.at || Number.isNaN(Date.parse(h.at))) e.push(`${at}: 변경 시각 없음`);
    if (!h.reason) e.push(`${at}: 변경 사유 없음`);
    if (!Array.isArray(h.changes) || h.changes.length === 0) e.push(`${at}: changes 없음`);
    if (!Number.isInteger(h.revision)) e.push(`${at}: revision 없음`);
    (perRecord[h.recordId] ??= new Set()).add(h.revision);
    findForbidden(h, at, e);
  }
  // 수정된 기록은 revision마다 변경 이력이 있어야 한다. (덮어쓰기 금지)
  for (const r of results.records ?? []) {
    for (let rev = 2; rev <= r.revision; rev++) {
      if (!perRecord[r.id]?.has(rev)) e.push(`record ${r.id}: revision ${rev}의 변경 이력 없음`);
    }
  }
  return e;
}

// 수정 전후를 비교해 변경 이력 항목을 만든다.
export function diffCounts(before, after) {
  const changes = [];
  const names = new Set([...before.candidates, ...after.candidates].map((c) => c.name));
  for (const name of names) {
    const b = before.candidates.find((c) => c.name === name)?.votes ?? null;
    const a = after.candidates.find((c) => c.name === name)?.votes ?? null;
    if (b !== a) changes.push({ field: `${name} 득표`, before: b, after: a });
  }
  if (before.invalid !== after.invalid) changes.push({ field: '무효', before: before.invalid, after: after.invalid });
  if (before.total !== after.total) changes.push({ field: '투표수', before: before.total, after: after.total });
  return changes;
}

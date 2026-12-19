// 공개 데이터가 CLAUDE.md의 규칙을 지키는지 검사한다: node tools/validate.mjs
import { readFileSync } from 'node:fs';
import { validateDataset, statusOf } from '../election/core.js';

const read = (f) => JSON.parse(readFileSync(new URL(`../election/data/${f}`, import.meta.url)));
const results = read('results.json');
const errors = validateDataset(results, read('history.json'));

const tally = {};
for (const r of results.records) tally[statusOf(r)] = (tally[statusOf(r)] ?? 0) + 1;
console.log(`기록 ${results.records.length}건`, tally);

if (errors.length) {
  console.error(errors.map((e) => `- ${e}`).join('\n'));
  process.exit(1);
}
console.log('규칙 위반 없음');

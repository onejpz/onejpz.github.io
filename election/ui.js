import { STATUS, statusOf } from './core.js';

export const el = (tag, props = {}, ...children) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...children.filter((c) => c != null));
  return n;
};

export const num = (n) => (n == null ? '없음' : n.toLocaleString('ko-KR'));

export function badge(record) {
  const s = statusOf(record);
  const cls = s === STATUS.CONFIRMED ? 'ok' : s === STATUS.SUSPECT ? 'bad' : 'review';
  const mark = s === STATUS.CONFIRMED ? '✓ ' : s === STATUS.SUSPECT ? '⚠ ' : '';
  return el('span', { className: `badge ${cls}`, textContent: mark + s });
}

export function header(current) {
  const pages = [['index.html', '개표 결과'], ['upload.html', '사진 올리기'], ['history.html', '변경 이력']];
  const bar = el('div', {}, el('strong', { textContent: '투표구 개표 기록' }));
  for (const [href, label] of pages) {
    const a = el('a', { href, textContent: label });
    if (href === current) a.setAttribute('aria-current', 'page');
    bar.append(a);
  }
  document.body.prepend(el('header', { className: 'top' }, bar));
  document.querySelector('main').append(el('footer', {
    innerHTML: '투표구 단위 집계 숫자만 다룹니다. 개인의 투표 정보, 선거인명부, 올린 사람의 IP·계정 정보는 수집하지 않습니다. '
      + '사진은 이 기기 안에서 처리되며 원본은 저장하거나 전송하지 않습니다.',
  }));
}

'use strict';
/* ---------- 그림 ---------- */
const ic = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;
const LOGO = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 11.5c11.2 0 19 6.4 19 15.800S35.200 44 24 44 5 36.700 5 27.300 12.800 11.500 24 11.500z" fill="#f0702a"/><path d="M24 5.500c1.300 3.200 4.500 5 9.600 5.400-2.700 2.800-5.900 4.200-9.600 4.200s-6.900-1.400-9.600-4.200c5.100-.4 8.300-2.200 9.600-5.400z" fill="#2c7a4b"/></svg>';

/* ---------- 유틸 ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const q = encodeURIComponent;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const fmt = v => { if (!v) return ''; const d = new Date(v); return isNaN(d) ? '' : d.toLocaleString('ko-KR', {month:'long', day:'numeric', weekday:'long', hour:'numeric', minute:'2-digit'}); };
const toLocalInput = d => { const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
const won = n => Number(n).toLocaleString('ko-KR') + '원';
const enc = o => btoa(unescape(q(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const dec = s => { try { return JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))))); } catch { return null; } };
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('dajeong.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('dajeong.' + k, JSON.stringify(v)); } catch {} }
};
let toastTimer;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 3500); }
async function copy(text) { try { await navigator.clipboard.writeText(text); toast('복사해 뒀어요. 붙여 넣으시면 돼요'); } catch { toast('복사가 안 됐어요. 글자를 길게 눌러 복사해 주세요'); } }
async function share(text, url) {
  if (navigator.share) { try { await navigator.share({title: '다정이', text, url}); return; } catch (e) { if (e.name === 'AbortError') return; } }
  copy(url ? `${text}\n${url}` : text);
}
function ics(title, when, place) {
  const z = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const s = new Date(when), e = new Date(s.getTime() + 3600e3);
  const clean = t => String(t || '').replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
  const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Dajeong//KO', 'BEGIN:VEVENT', `UID:${uid()}@dajeong`, `DTSTAMP:${z(new Date())}`, `DTSTART:${z(s)}`, `DTEND:${z(e)}`, `SUMMARY:${clean(title)}`, place ? `LOCATION:${clean(place)}` : '', 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([body], {type: 'text/calendar'}));
  a.download = '다정이-일정.ics'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const naver = s => 'https://search.naver.com/search.naver?query=' + q(s);
const telHref = p => 'tel:' + p.replace(/[^\d+]/g, '');

/* 소리 내어 읽기 · 말로 적기 (지원하는 기기에서만 버튼이 보여요) */
const canSpeak = 'speechSynthesis' in window;
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
function speak(text) {
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/·/g, ' ')); u.lang = 'ko-KR'; u.rate = 0.9;
  speechSynthesis.speak(u);
}
function listen(input) {
  const rec = new SR(); rec.lang = 'ko-KR';
  toast('듣고 있어요. 편하게 말씀해 주세요');
  rec.onresult = e => { input.value = (input.value ? input.value + ' ' : '') + e.results[0][0].transcript; input.focus(); };
  rec.onerror = () => toast('잘 못 들었어요. 다시 한번 눌러 주세요');
  rec.start();
}

/* ---------- 데이터 ---------- */
let tasks = store.get('tasks', []);
let watches = store.get('watches', []);
const profile = store.get('profile', {name: ''});
const saveTasks = () => store.set('tasks', tasks);
function addTask(t) { const task = {id: uid(), done: false, created: Date.now(), ...t}; tasks.unshift(task); saveTasks(); return task; }

/* ---------- 다정이가 도와 드리는 일 ---------- */
const NAME = {k: 'name', label: '성함이 어떻게 되세요?', ph: '예: 김영희', remember: true, opt: true};
const PHONE = {k: 'phone', label: '전화번호를 아시면 적어 주세요', type: 'tel', ph: '예: 02-123-4567', opt: true, hint: '모르시면 비워 두세요. 제가 찾아 드릴게요.'};
const callLinks = (place, phone) => phone
  ? [{label: '지금 전화 걸기', href: telHref(phone), primary: true}]
  : [{label: '전화번호 찾아보기', href: naver(place + ' 전화번호'), primary: true}];
const ACTIONS = {
  reserve: {
    title: '병원 · 식당 예약 전화', icon: 'calendar-plus',
    fields: [{k: 'place', label: '어디에 예약하실 건가요?', ph: '예: ○○내과, △△식당'}, PHONE, {k: 'when', label: '언제로 잡아 드릴까요?', type: 'datetime-local'}, {k: 'people', label: '몇 분이 가세요?', type: 'number', ph: '예: 2', opt: true}, NAME, {k: 'memo', label: '따로 부탁하실 말씀이 있으세요?', type: 'textarea', ph: '예: 무릎이 아파서요, 조용한 자리로 부탁해요', opt: true}],
    run: v => ({
      heading: `${v.place} 예약 전화`, lead: '전화가 연결되면 아래 글을 그대로 읽으시면 돼요.',
      text: `안녕하세요, 예약하려고 전화드렸습니다.\n${fmt(v.when)}에${v.people ? ` ${v.people}명` : ''} 예약할 수 있을까요?\n${v.name ? `예약하는 사람 이름은 ${v.name}입니다.\n` : ''}${v.memo ? `그리고 부탁드릴 게 있는데요, ${v.memo}\n` : ''}네, 감사합니다.`,
      links: callLinks(v.place, v.phone),
      task: {title: `${v.place} 가는 날`, when: v.when, place: v.place}
    })
  },
  cs: {
    title: '고객센터 문의 · 환불', icon: 'headset',
    fields: [{k: 'place', label: '어느 회사에 연락하실 건가요?', ph: '예: ○○홈쇼핑'}, PHONE, {k: 'type', label: '어떤 일로 연락하세요?', type: 'select', opts: ['물어볼 게 있어요', '돈을 돌려받고 싶어요', '주문을 취소하고 싶어요', '물건을 바꾸거나 돌려보내고 싶어요']}, {k: 'content', label: '무슨 일이 있으셨어요?', type: 'textarea', ph: '예: 받은 물건이 깨져 있었어요'}, {k: 'order', label: '주문번호를 아시면 적어 주세요', ph: '모르시면 비워 두세요', opt: true}, NAME],
    run: v => {
      const kind = {'물어볼 게 있어요': ['문의', '확인 부탁드립니다.'], '돈을 돌려받고 싶어요': ['환불', '환불해 주시고, 돈이 언제 들어오는지도 알려 주세요.'], '주문을 취소하고 싶어요': ['주문 취소', '주문을 취소해 주세요.'], '물건을 바꾸거나 돌려보내고 싶어요': ['교환·반품', '교환이나 반품을 어떻게 하면 되는지 알려 주세요.']}[v.type];
      return {
        heading: `${v.place} ${kind[0]} 전화`, lead: '상담원이 받으면 아래 글을 그대로 읽으시면 돼요.',
        text: [`안녕하세요, ${kind[0]} 때문에 전화드렸습니다.`, v.name && `주문한 사람 이름은 ${v.name}입니다.`, v.order && `주문번호는 ${v.order}입니다.`, v.content, kind[1], '처리 결과는 문자로도 보내 주실 수 있을까요?'].filter(Boolean).join('\n'),
        links: callLinks(v.place + ' 고객센터', v.phone),
        task: {title: `${v.place} ${kind[0]} 잘 됐는지 확인하기`}
      };
    }
  },
  hello: {
    title: '가족 · 지인에게 전화', icon: 'heart',
    fields: [{k: 'who', label: '누구에게 전화하실 건가요?', ph: '예: 큰딸, 박 여사'}, {...PHONE, hint: '적어 두시면 버튼 한 번으로 걸 수 있어요.'}, {k: 'memo', label: '잊지 않고 전할 말씀이 있으세요?', type: 'textarea', ph: '예: 이번 주말에 올 수 있는지', opt: true}, {k: 'when', label: '언제 전화하실 건가요?', type: 'datetime-local', opt: true, hint: '시간을 정해 두시면 그때 알려 드릴게요.'}],
    run: v => ({
      heading: `${v.who}에게 전화`, lead: '통화하실 때 이것만 챙기시면 돼요.',
      text: `· 안부 인사${v.memo ? `\n· ${v.memo}` : ''}\n· 다음에 또 연락하자는 말씀`,
      links: v.phone ? [{label: '지금 전화 걸기', href: telHref(v.phone), primary: true}] : [],
      task: {title: `${v.who}에게 전화하기`, when: v.when}
    })
  },
  price: {
    title: '물건 싸게 사기', icon: 'shopping-cart',
    fields: [{k: 'item', label: '어떤 물건을 찾으세요?', ph: '예: 전기장판, 무릎 보호대'}, {k: 'want', label: '얼마쯤이면 사실 건가요?', type: 'number', ph: '예: 50000', opt: true}],
    run: v => ({
      heading: `${v.item} 값 비교`, lead: '아래 버튼을 누르면 가게별 값을 바로 보실 수 있어요.',
      text: `찾는 물건: ${v.item}${v.want ? `\n생각하신 값: ${won(v.want)}` : ''}`,
      links: [{label: '네이버쇼핑에서 보기', href: 'https://search.shopping.naver.com/search/all?query=' + q(v.item), primary: true}, {label: '쿠팡에서 보기', href: 'https://www.coupang.com/np/search?q=' + q(v.item)}, {label: '다나와에서 보기', href: 'https://search.danawa.com/dsearch.php?query=' + q(v.item)}],
      task: {title: `${v.item} 값 다시 알아보기${v.want ? ` (${won(v.want)} 아래면 사기)` : ''}`}
    })
  },
  track: {
    title: '택배 어디쯤 왔나 보기', icon: 'package',
    fields: [{k: 'carrier', label: '어느 택배 회사인가요?', type: 'select', opts: ['CJ대한통운', '한진택배', '롯데택배', '우체국택배', '로젠택배']}, {k: 'no', label: '운송장 번호를 적어 주세요', ph: '문자로 받은 긴 숫자예요', type: 'tel'}, {k: 'memo', label: '무슨 물건인가요?', ph: '예: 손주 선물', opt: true}],
    run: v => ({
      heading: `${v.memo || '택배'} 어디쯤 왔을까요`, lead: '아래 버튼을 누르면 지금 어디 있는지 나와요.',
      text: `${v.carrier}\n운송장 번호 ${v.no}`,
      links: [{label: '택배 위치 보기', href: naver(`${v.carrier} 택배조회 ${v.no}`), primary: true}],
      task: {title: `${v.memo || '택배'} 받았는지 확인하기`}
    })
  },
  depart: {
    title: '몇 시에 나서면 될까', icon: 'clock',
    fields: [{k: 'dest', label: '어디로 가세요?', ph: '예: 서울역, ○○병원'}, {k: 'when', label: '몇 시까지 도착하셔야 해요?', type: 'datetime-local'}, {k: 'mins', label: '가는 데 몇 분쯤 걸리나요?', type: 'number', ph: '예: 40'}, {k: 'buffer', label: '여유를 몇 분 둘까요?', type: 'number', ph: '비워 두시면 20분으로 잡을게요', opt: true}],
    run: v => {
      const buf = Number(v.buffer || 20), leave = new Date(new Date(v.when).getTime() - (Number(v.mins) + buf) * 60e3);
      return {
        heading: `${fmt(leave)}에 나서세요`, lead: '서두르지 않으시게 넉넉히 잡았어요.',
        text: `${v.dest}에 ${fmt(v.when)}까지 가시려면\n가는 시간 ${v.mins}분에 여유 ${buf}분을 더해서\n${fmt(leave)}에 집을 나서시면 돼요.`,
        links: [{label: '가는 길 보기 (네이버 지도)', href: 'https://map.naver.com/p/search/' + q(v.dest), primary: true}, {label: '카카오맵으로 보기', href: 'https://map.kakao.com/?q=' + q(v.dest)}],
        task: {title: `이제 나서실 시간이에요 → ${v.dest}`, when: toLocalInput(leave), place: v.dest}
      };
    }
  },
  book: {
    title: '기차 · 버스 · 숙소 예매', icon: 'ticket',
    fields: [{k: 'type', label: '무엇을 예매하실 건가요?', type: 'select', opts: ['기차 (KTX)', '고속버스', '비행기', '숙소']}, {k: 'to', label: '어디로 가세요?', ph: '예: 부산'}, {k: 'from', label: '어디에서 출발하세요?', ph: '예: 서울', opt: true}, {k: 'when', label: '언제 가세요?', type: 'datetime-local', opt: true}],
    run: v => {
      const sites = {
        '기차 (KTX)': [{label: '코레일에서 예매하기', href: 'https://www.korail.com', primary: true}, {label: 'SRT에서 예매하기', href: 'https://etk.srail.kr'}, {label: '철도 고객센터 1544-7788', href: 'tel:15447788'}],
        '고속버스': [{label: '고속버스 예매하기', href: 'https://www.kobus.co.kr', primary: true}, {label: '시외버스 예매하기', href: 'https://txbus.t-money.co.kr'}],
        '비행기': [{label: '비행기표 알아보기', href: 'https://flight.naver.com', primary: true}],
        '숙소': [{label: '숙소 알아보기', href: naver(`${v.to} 숙소`), primary: true}, {label: '지도에서 보기', href: 'https://map.naver.com/p/search/' + q(v.to + ' 숙소')}]
      };
      return {
        heading: v.type === '숙소' ? `${v.to} 숙소 예약` : `${v.to} 가는 ${v.type} 예매`, lead: '예매하는 곳에서 아래 내용대로 고르시면 돼요.',
        text: `${v.type}\n${v.from ? `${v.from}에서 ` : ''}${v.to}${v.type === '숙소' ? '' : '까지'}${v.when ? `\n${fmt(v.when)}` : ''}`,
        links: sites[v.type],
        task: {title: `${v.to} ${v.type} 예매하기`, when: v.when, place: v.to}
      };
    }
  },
  reply: {
    title: '메일 답장 써 드리기', icon: 'mail',
    fields: [{k: 'who', label: '누구에게 보내는 답장인가요?', ph: '예: 김민수 선생님'}, {k: 'type', label: '어떤 답장을 쓰실 건가요?', type: 'select', opts: ['좋다고 하기', '정중하게 거절하기', '날짜를 바꾸자고 하기', '고맙다고 하기']}, {k: 'content', label: '꼭 넣을 말씀이 있으세요?', type: 'textarea', ph: '예: 다음 주 화요일 오후 3시가 좋습니다', opt: true}, {k: 'email', label: '받는 분 메일 주소를 아시면 적어 주세요', type: 'email', ph: 'name@example.com', opt: true}, NAME],
    run: v => {
      const mid = {'좋다고 하기': '말씀해 주신 내용 잘 보았습니다. 기쁜 마음으로 그렇게 하겠습니다.', '정중하게 거절하기': '좋은 말씀 주셔서 고맙습니다. 다만 아쉽게도 이번에는 어려울 것 같습니다. 너그러이 이해해 주시기 바랍니다.', '날짜를 바꾸자고 하기': '말씀하신 날짜는 제가 맞추기 어려워, 다른 날로 바꿀 수 있을지 여쭙니다.', '고맙다고 하기': '도와주신 덕분에 일이 잘 끝났습니다. 진심으로 고맙습니다.'}[v.type];
      const text = `${v.who}께,\n안녕하세요.${v.name ? ` ${v.name}입니다.` : ''}\n\n${mid}${v.content ? `\n\n${v.content}` : ''}\n\n고맙습니다.${v.name ? `\n${v.name} 드림` : ''}`;
      return {
        heading: `${v.who}께 보내는 답장`, lead: '이렇게 써 봤어요. 마음에 드시면 보내세요.', text,
        links: [{label: '메일로 보내기', href: `mailto:${q(v.email || '')}?subject=${q('답장드립니다')}&body=${q(text)}`, primary: true}],
        task: {title: `${v.who}께 답장 보내기`}
      };
    }
  },
  docs: {
    title: '서류 떼기 · 받을 돈 찾기', icon: 'landmark', fields: [],
    run: () => ({
      heading: '서류 떼기와 받을 돈 찾기', lead: '나라에서 운영하는 곳으로 바로 이어 드려요. 본인 확인은 직접 하셔야 해요.',
      text: '· 정부24: 주민등록등본 같은 서류를 떼고, 받을 수 있는 나라 혜택도 볼 수 있어요.\n· 홈택스: 돌려받을 세금이 있는지 볼 수 있어요.\n· 계좌정보통합관리: 잊고 있던 통장의 돈을 찾고, 매달 빠져나가는 돈을 정리할 수 있어요.\n\n어려우시면 110번(정부민원안내)에 전화해서 물어보셔도 돼요.',
      links: [{label: '정부24 열기', href: 'https://www.gov.kr', primary: true}, {label: '홈택스 열기', href: 'https://www.hometax.go.kr'}, {label: '계좌정보통합관리 열기', href: 'https://www.payinfo.or.kr'}, {label: '110번에 전화하기', href: 'tel:110'}]
    })
  },
  meet: {
    title: '약속 잡기', icon: 'users',
    fields: [{k: 'name', label: '성함이 어떻게 되세요?', ph: '받는 분께 보여요', remember: true}, {k: 'title', label: '무슨 약속인가요?', ph: '예: 점심 식사, 동창 모임'}, {k: 's1', label: '언제가 괜찮으세요?', type: 'datetime-local'}, {k: 's2', label: '괜찮은 때가 또 있으세요?', type: 'datetime-local', opt: true}, {k: 's3', label: '하나 더 있으면 적어 주세요', type: 'datetime-local', opt: true}, {k: 'places', label: '어디에서 만나실 건가요?', ph: '여러 곳이면 쉼표로 나눠 주세요', opt: true}],
    run: v => {
      const inv = {id: uid(), from: v.name, title: v.title, slots: [v.s1, v.s2, v.s3].filter(Boolean), places: (v.places || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 5)};
      return {
        heading: '약속 편지를 만들었어요', lead: '아래 버튼으로 카톡이나 문자로 보내 주세요. 받는 분이 날짜를 고르면 답장이 와요. 그 답장을 누르시면 약속이 정해져요.',
        text: `${v.title}\n\n괜찮은 때\n${inv.slots.map(s => '· ' + fmt(s)).join('\n')}${inv.places.length ? `\n\n만날 곳\n${inv.places.map(p => '· ' + p).join('\n')}` : ''}`,
        shareUrl: location.origin + location.pathname + '#i=' + enc(inv), shareText: `${v.name}님이 "${v.title}" 약속을 잡자고 하세요. 아래를 눌러 편한 날을 골라 주세요.`, links: []
      };
    }
  },
  remind: {
    title: '잊지 않게 알려 드리기', icon: 'bell',
    fields: [{k: 'title', label: '무엇을 챙겨 드릴까요?', ph: '예: 혈압약 먹기, 병원 가기'}, {k: 'when', label: '언제 알려 드릴까요?', type: 'datetime-local', opt: true, hint: '비워 두시면 챙길 일에만 적어 둘게요.'}],
    run: v => { addTask({title: v.title, when: v.when}); return {saved: true}; }
  }
};
const CATS = [
  {name: '전화 걸 일', acts: ['reserve', 'cs', 'hello']},
  {name: '물건 사기와 택배', acts: ['price', 'track']},
  {name: '나들이와 이동', acts: ['book', 'depart']},
  {name: '약속과 챙길 일', acts: ['meet', 'remind']},
  {name: '서류와 메일', acts: ['docs', 'reply']}
];

/* ---------- 다정이와 이야기하기 ---------- */
const API = (window.DAJEONG_API || '').trim();   // config.js 에 서버 주소를 적으면 AI 두뇌가 연결돼요
let chatLog = [];        // 화면에 보이는 말풍선과 카드
let convo = [];          // AI에게 보내는 대화 기록
let container = null, busy = false;
let voiceOn = store.get('voice', false);
function botSay(text) { chatLog.push({who: 'bot', text}); if (voiceOn && canSpeak) speak(text); }
const linkIcon = href => /^tel:/.test(href) ? 'phone' : /^mailto:/.test(href) ? 'mail' : 'globe';
const linkAttrs = l => `href="${esc(l.href)}" ${/^(tel|mailto):/.test(l.href) ? '' : 'target="_blank" rel="noopener"'}`;
const linkHtml = (l, primary) => `<a class="btn ${primary ? 'primary' : ''}" ${linkAttrs(l)}>${ic(linkIcon(l.href))}${esc(l.label)}</a>`;
const tile = (icon, label, attrs) => `<button class="tile" ${attrs}>${ic(icon)}<span>${label}</span></button>`;
function cardHtml(c, i) {
  const [first, ...rest] = c.links || [];
  return `<div class="card"><h3>${esc(c.title)}</h3>${c.body ? `<div class="script">${esc(c.body)}</div>` : ''}
    ${first ? linkHtml(first, true) : ''}
    ${c.shareUrl ? `<button class="btn primary" data-cardshare="${i}">${ic('send')}카톡 · 문자로 보내기</button>` : ''}
    ${(c.acts || []).map(a => `<button class="btn primary" data-act="${a}">${ACTIONS[a].title}</button>`).join('')}
    ${rest.map(l => linkHtml(l, false)).join('')}
    ${c.body ? `<div class="tiles">${canSpeak ? tile('volume-2', '읽어 주기', `data-cardspeak="${i}"`) : ''}${tile('copy', '복사하기', `data-cardcopy="${i}"`)}</div>` : ''}
  </div>`;
}
// AI가 화면에 카드를 띄우거나 챙길 일을 적을 때 쓰는 도구들. 전화·결제 같은 일은 카드의 버튼을 사용자가 직접 눌러야만 일어납니다.
const TOOLS = {
  show_card(i) {
    if (typeof i.title !== 'string' || !i.title.trim()) throw new Error('title이 필요합니다');
    const links = (Array.isArray(i.buttons) ? i.buttons : []).slice(0, 5).map(b => {
      const label = str(b && b.label, 40), v = str(b && b.value, 2000);
      if (!label || !v) return null;
      if (b.kind === 'tel') { const n = v.replace(/[^\d+]/g, ''); return n ? {label, href: 'tel:' + n} : null; }
      if (b.kind === 'web') return /^https:\/\//i.test(v) ? {label, href: v} : null;
      if (b.kind === 'mail') return {label, href: `mailto:${q(v)}?subject=${q(str(b.subject, 200))}&body=${q(str(b.body, 5000))}`};
      return null;
    }).filter(Boolean);
    chatLog.push({card: {title: str(i.title, 80), body: str(i.body, 3000), links}});
    return `카드를 화면에 보여 드렸습니다(버튼 ${links.length}개). 사용자가 버튼을 직접 눌러야 실행됩니다.`;
  },
  add_task(i) {
    if (typeof i.title !== 'string' || !i.title.trim()) throw new Error('title이 필요합니다');
    if (i.when && !okDate(i.when)) throw new Error('when은 YYYY-MM-DDTHH:mm 형식이어야 합니다');
    addTask({title: str(i.title, 100), when: i.when ? toLocalInput(new Date(i.when)) : '', place: str(i.place, 60)});
    return '챙길 일에 적었습니다.' + (i.when ? ' 앱이 켜져 있으면 그 시간에 알려 드립니다.' : '');
  },
  list_tasks() {
    const open = tasks.filter(t => !t.done).map(t => ({title: t.title, when: t.when || null}));
    return open.length ? JSON.stringify(open) : '남은 일이 없습니다.';
  },
  make_invite(i) {
    const name = str(i.my_name, 40).trim() || profile.name;
    if (!name) throw new Error('사용자의 이름을 먼저 여쭤보세요');
    const slots = (Array.isArray(i.slots) ? i.slots : []).filter(okDate).slice(0, 3).map(s => toLocalInput(new Date(s)));
    if (!slots.length || !str(i.title, 80)) throw new Error('title과 slots(1~3개)가 필요합니다');
    profile.name = name; store.set('profile', profile);
    const inv = {id: uid(), from: name, title: str(i.title, 80), slots, places: (Array.isArray(i.places) ? i.places : []).map(p => str(p, 60)).filter(Boolean).slice(0, 5)};
    chatLog.push({card: {title: `"${inv.title}" 약속 편지`, body: `괜찮은 때\n${slots.map(s => '· ' + fmt(s)).join('\n')}${inv.places.length ? `\n\n만날 곳\n${inv.places.map(p => '· ' + p).join('\n')}` : ''}`,
      shareUrl: location.origin + location.pathname + '#i=' + enc(inv), shareText: `${name}님이 "${inv.title}" 약속을 잡자고 하세요. 아래를 눌러 편한 날을 골라 주세요.`}});
    return '약속 편지 카드를 보여 드렸습니다. 사용자가 보내기 버튼을 눌러 상대에게 전달해야 합니다.';
  }
};
function runTool(b) {
  try { if (!TOOLS[b.name]) throw new Error('없는 도구입니다'); return {type: 'tool_result', tool_use_id: b.id, content: TOOLS[b.name](b.input || {})}; }
  catch (e) { return {type: 'tool_result', tool_use_id: b.id, content: String(e.message || e), is_error: true}; }
}
async function agentTurn() {
  busy = true; render();
  try {
    for (let n = 0; n < 8; n++) {
      const r = await fetch(API, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({messages: convo, now: toLocalInput(new Date()) + ' ' + new Date().toLocaleDateString('ko-KR', {weekday: 'long'}), name: profile.name, code: store.get('code', ''), container})});
      if (r.status === 401) { chatLog.push({codeForm: true}); return; }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const m = await r.json();
      if (m.container) container = m.container;
      const text = (m.content || []).filter(b => b.type === 'text').map(b => b.text).join('').trim();
      if (m.stop_reason === 'refusal' || !(m.content || []).length) { convo = []; container = null; botSay(text || '죄송해요, 이 일은 제가 도와드리기 어려워요. 다른 일을 말씀해 주시겠어요?'); return; }
      convo.push({role: 'assistant', content: m.content});
      if (text) botSay(text);
      if (m.stop_reason === 'pause_turn') continue;
      if (m.stop_reason !== 'tool_use') return;
      convo.push({role: 'user', content: m.content.filter(b => b.type === 'tool_use').map(runTool)});
      render();
    }
  } catch (e) {
    botSay('지금은 연결이 잘 안 돼요. 조금 뒤에 다시 말씀해 주시겠어요?\n급하시면 아래 "골라서 하기"에서 직접 고르실 수 있어요.');
  } finally { busy = false; if (view.name === 'chat') { render(); const i = $('#chatInput'); if (i && !chatLog.at(-1)?.codeForm) i.focus(); } }
}
// 서버가 아직 연결되지 않았을 때: 낱말을 보고 맞는 일을 권해 드립니다
const ROUTES = [
  [/약속|만나|모임/, ['meet']], [/환불|고객센터|문의|취소|반품|교환/, ['cs']], [/병원|예약|식당|미용/, ['reserve']], [/안부|전화/, ['hello', 'reserve']],
  [/택배|배송|송장/, ['track']], [/싸게|최저가|가격|값|주문|구매|사고|살까|사 ?줘/, ['price']], [/출발|늦지|나서/, ['depart']],
  [/ktx|기차|비행기|버스|숙소|호텔|예매|여행|표/i, ['book']], [/메일|답장|편지/, ['reply']], [/등본|서류|환급|혜택|나라|세금/, ['docs']], [/약|알려|알림|잊/, ['remind']]
];
function localReply(text) {
  const hit = ROUTES.find(([re]) => re.test(text));
  if (hit) { botSay('네, 제가 도와드릴게요. 아래 버튼을 누르시면 하나씩 여쭤볼게요.'); chatLog.push({card: {title: '이 일을 도와드릴까요?', acts: hit[1]}}); }
  else botSay('죄송해요, 아직은 말씀을 다 알아듣지 못해요.\n아래 "골라서 하기"를 누르시면 제가 도와드릴 수 있는 일이 나와요.');
}
function send(text) {
  text = text.trim(); if (!text || busy) return;
  chatLog = chatLog.filter(m => !m.codeForm);
  chatLog.push({who: 'me', text});
  if (!API) { localReply(text); return render(); }
  if (convo.length > 60) { convo = []; container = null; }
  convo.push({role: 'user', content: text});
  agentTurn();
}

/* ---------- 화면 ---------- */
let view = {name: 'chat'};
function go(name, extra) { if (canSpeak) speechSynthesis.cancel(); view = {name, ...extra}; render(); if (name !== 'chat') window.scrollTo(0, 0); }
const TABS = [['chat', 'message-circle', '이야기'], ['home', 'layout-grid', '도와드릴 일'], ['tasks', 'circle-check', '챙길 일'], ['watch', 'bookmark', '지켜볼 곳']];
function render() {
  document.body.dataset.view = view.name;
  document.body.classList.toggle('sub', !TABS.some(t => t[0] === view.name));
  $('nav.tabs').innerHTML = `<div>${TABS.map(([go, icon, label]) => `<button data-go="${go}" ${view.name === go ? 'aria-current="page"' : ''}>${ic(icon)}<span>${label}</span></button>`).join('')}</div>`;
  $('#app').innerHTML = VIEWS[view.name]();
  if (view.name === 'chat') window.scrollTo(0, document.body.scrollHeight);
}
const isToday = t => t.when && new Date(t.when).toDateString() === new Date().toDateString();
const isLate = t => t.when && !t.done && new Date(t.when) < new Date();
const fmtTime = v => new Date(v).toLocaleTimeString('ko-KR', {hour: 'numeric', minute: '2-digit'});
const iconBtn = (icon, attrs, label) => `<button type="button" class="iconbtn" ${attrs} aria-label="${label}">${ic(icon)}</button>`;
const bar = (title, right = '') => `<header class="bar"><h1>${title}</h1>${right}</header>`;
const flowBar = (left = '') => `<header class="bar flow">${left}<span class="grow"></span>${iconBtn('x', 'data-go="chat"', '닫기')}</header>`;
function taskHtml(t) {
  return `<div class="task ${t.done ? 'done' : ''}">
    <input type="checkbox" id="c${t.id}" data-toggle="${t.id}" ${t.done ? 'checked' : ''}>
    <label class="grow" for="c${t.id}"><strong>${esc(t.title)}</strong>${t.when ? `<small class="${isLate(t) ? 'late' : ''}">${esc(fmt(t.when))}${isLate(t) ? ' · 지났어요' : ''}</small>` : ''}</label>
    ${iconBtn('x', `data-del="${t.id}"`, esc(t.title) + ' 지우기')}</div>`;
}
const DESC = {reserve: '할 말을 적어 드리고 바로 연결해요', cs: '상담원에게 할 말을 정리해 드려요', hello: '전할 말을 잊지 않게 챙겨요', price: '가게별 값을 한 번에 비교해요', track: '운송장 번호로 위치를 확인해요', book: '예매하는 곳으로 바로 이어 드려요', depart: '늦지 않게 나설 시간을 계산해요', meet: '날짜를 보내면 상대가 골라요', remind: '시간에 맞춰 알려 드려요', docs: '정부24 · 홈택스로 바로 가요', reply: '상황에 맞는 답장을 써 드려요'};
const rowItem = a => `<button class="rowitem" data-act="${a}"><span class="ibox">${ic(ACTIONS[a].icon)}</span><span class="grow"><strong>${ACTIONS[a].title}</strong><small>${DESC[a]}</small></span>${ic('chevron-right', 'chev')}</button>`;
const SUGGEST = ['병원 예약 전화', '물건 값 비교', '약 먹을 시간 알림', '무엇을 도와주나요?'];
const STARTED = '오늘 ' + fmtTime(Date.now());
const VIEWS = {
  chat() {
    const h = new Date().getHours(), hello = h < 11 ? '안녕히 주무셨어요' : h < 18 ? '안녕하세요' : '저녁은 드셨어요';
    const due = tasks.filter(t => !t.done && (isToday(t) || isLate(t))).length;
    const seq = [{who: 'bot', html: `${profile.name ? `${esc(profile.name)}님, ` : ''}${hello}?`}, {who: 'bot', html: `무엇을 도와드릴까요? 편하게 말씀해 주세요.${due ? `\n오늘 챙기실 일이 ${due}가지 있어요.` : ''}`}];
    chatLog.forEach((m, i) => seq.push(m.card ? {html: cardHtml(m.card, i)}
      : m.codeForm ? {html: '<form id="codeForm" class="card"><label for="code">가족 암호를 적어 주세요</label><input class="input" id="code" required autocomplete="off"><button class="btn primary">확인</button></form>'}
      : {who: m.who, html: esc(m.text)}));
    if (busy) seq.push({who: 'bot', html: '<span class="dots" role="status" aria-label="알아보고 있어요"><i></i><i></i><i></i></span>'});
    return `<header class="bar chatbar"><span class="avatar">${LOGO}</span><div class="grow"><h1>다정이</h1><p>곁에서 챙겨 드리는 도우미</p></div>
      ${canSpeak ? iconBtn(voiceOn ? 'volume-2' : 'volume-x', `data-voice aria-pressed="${voiceOn}"`, '답을 소리로 듣기') : ''}</header>
    <div class="chat"><p class="stamp">${esc(STARTED)}</p>
      ${seq.map((m, i) => m.who ? `<div class="msg ${m.who}${seq[i + 1]?.who === m.who ? '' : ' tail'}">${m.html}</div>` : m.html).join('')}
    </div>
    <div id="chatBar">
      ${chatLog.length ? '' : `<div class="chips">${SUGGEST.map(t => `<button class="chipbtn" data-say="${t}">${t}</button>`).join('')}</div>`}
      <form id="chatForm">
        ${SR ? iconBtn('mic', 'data-mic="chatInput"', '말로 하기') : ''}
        <div class="field"><input id="chatInput" aria-label="다정이에게 할 말" placeholder="메시지 입력" autocomplete="off" ${busy ? 'disabled' : ''}>
        <button class="send primary" aria-label="보내기" ${busy ? 'disabled' : ''}>${ic('arrow-up')}</button></div></form></div>`;
  },
  home() {
    const open = tasks.filter(t => !t.done);
    const today = open.filter(t => isToday(t) || isLate(t)).sort((a, b) => new Date(a.when) - new Date(b.when));
    return `${bar('도와드릴 일')}<div class="page">
    ${today.length ? `<section class="panel"><p class="cap">오늘 챙기실 일 ${today.length}</p>${today.slice(0, 3).map(t => `<div class="todayrow"><strong>${esc(t.title)}</strong><span class="${isLate(t) ? 'late' : ''}">${esc(isToday(t) ? fmtTime(t.when) : '지났어요')}</span></div>`).join('')}
      <button class="btn small" data-go="tasks">모두 보기</button></section>` : ''}
    ${CATS.map(c => `<h2 class="sec">${c.name}</h2>${c.acts.map(rowItem).join('')}`).join('')}
    <p class="foot">전화와 결제는 다정이가 대신하지 않아요. 준비는 다정이가 하고, 마지막 버튼은 직접 누르시게 해 드려요.</p></div>`;
  },
  form() {
    const a = ACTIONS[view.act], n = a.fields.length, f = a.fields[view.step], last = view.step === n - 1;
    const val = esc(view.vals[f.k] ?? (f.remember ? profile.name : ''));
    const common = `class="input" id="f_${f.k}" name="${f.k}"`;
    const input = f.type === 'select'
      ? `<div class="options">${f.opts.map((o, i) => `<label class="option"><input type="radio" name="${f.k}" value="${esc(o)}" ${(view.vals[f.k] ? view.vals[f.k] === o : !i) ? 'checked' : ''}><span>${esc(o)}</span>${ic('check', 'tick')}</label>`).join('')}</div>`
      : f.type === 'textarea' ? `<textarea ${common} placeholder="${esc(f.ph || '')}">${val}</textarea>`
      : `<input ${common} type="${f.type || 'text'}" ${f.type === 'number' ? 'inputmode="numeric" min="0"' : ''} placeholder="${esc(f.ph || '')}" value="${val}" autocomplete="off">`;
    const mic = SR && (!f.type || f.type === 'textarea') ? `<button type="button" class="btn small micbtn" data-mic="f_${f.k}">${ic('mic')}말로 입력하기</button>` : '';
    return `${flowBar(view.step ? iconBtn('chevron-left', 'data-prev', '앞 질문으로') : iconBtn('chevron-left', 'data-go="home"', '뒤로'))}
      <form id="actForm" class="page" novalidate>
      <div class="steps" aria-hidden="true">${a.fields.map((_, i) => `<i class="${i <= view.step ? 'on' : ''}"></i>`).join('')}</div>
      <p class="cap">${a.title} · ${view.step + 1}/${n}</p>
      <h2 class="display">${f.type === 'select' ? f.label : `<label for="f_${f.k}">${f.label}</label>`}</h2>
      ${f.opt ? `<p class="hint">${f.hint || '안 적으셔도 괜찮아요. 그냥 넘어가셔도 돼요.'}</p>` : ''}
      ${input}${mic}
      <div class="cta"><button class="btn primary">${last ? '완료' : '다음'}</button></div></form>`;
  },
  result() {
    const r = view.res, primary = r.links.find(l => l.primary), rest = r.links.filter(l => l !== primary);
    return `${flowBar()}<div class="page">
      <h2 class="display">${esc(r.heading)}</h2>
      ${r.lead ? `<p class="lead">${esc(r.lead)}</p>` : ''}
      <div class="script" id="resText">${esc(r.text)}</div>
      <div class="tiles">
        ${canSpeak ? tile('volume-2', '읽어 주기', 'data-speak') : ''}
        ${r.shareUrl ? tile('copy', '주소 복사', 'data-copyurl') : tile('copy', '복사하기', 'data-copytext')}
        ${r.task ? (view.saved ? tile('check', '적어 뒀어요', 'disabled') : tile('list-plus', '챙길 일에 적기', 'data-savetask')) : ''}
        ${r.task && r.task.when ? tile('calendar-plus', '달력에 넣기', 'data-resics') : ''}
      </div>
      ${rest.length ? `<h2 class="sec">다른 방법</h2>${rest.map(l => `<a class="rowitem" ${linkAttrs(l)}><span class="ibox">${ic(linkIcon(l.href))}</span><span class="grow"><strong>${esc(l.label)}</strong></span>${ic('chevron-right', 'chev')}</a>`).join('')}` : ''}
      <div class="cta">${r.shareUrl ? `<button class="btn primary" data-share>${ic('send')}카톡 · 문자로 보내기</button>` : primary ? linkHtml(primary, true) : '<button class="btn primary" data-go="chat">확인</button>'}</div></div>`;
  },
  tasks() {
    const open = tasks.filter(t => !t.done).sort((a, b) => (a.when ? new Date(a.when) : Infinity) - (b.when ? new Date(b.when) : Infinity));
    const done = tasks.filter(t => t.done);
    const perm = 'Notification' in window ? Notification.permission : 'unsupported';
    return `${bar('챙길 일', iconBtn('plus', 'data-act="remind"', '챙길 일 적기'))}<div class="page">
      ${perm === 'default' ? '<section class="panel"><strong>시간이 되면 알려 드릴까요?</strong><p class="hint">다정이를 켜 두셨을 때 알림이 울려요.</p><button class="btn primary small" data-notify>알림 켜기</button></section>' : ''}
      ${open.length ? `<div style="margin-top:8px">${open.map(taskHtml).join('')}</div>` : `<div class="empty">${ic('circle-check')}<strong>남은 일이 없어요</strong><p>챙길 일이 생기면 여기에 모아 둘게요.</p><button class="btn small" data-act="remind">${ic('plus')}챙길 일 적기</button></div>`}
      ${done.length ? `<h2 class="sec">다 하신 일 ${done.length}<button class="textbtn" data-cleardone>모두 지우기</button></h2>${done.map(taskHtml).join('')}` : ''}</div>`;
  },
  watch() {
    return `${bar('지켜볼 곳')}<div class="page">
      <p class="lead" style="margin-top:4px">자주 확인하는 인터넷 주소를 모아 두고 한 번에 열어 보세요.</p>
      ${watches.map(w => `<div class="task"><a class="grow" href="${esc(w.url)}" target="_blank" rel="noopener" data-seen="${w.id}"><strong>${esc(w.note || w.url)}</strong><small>${w.seen ? `마지막으로 본 때 ${esc(fmt(w.seen))}` : '아직 열어 보지 않았어요'}</small></a>${iconBtn('x', `data-delwatch="${w.id}"`, '지우기')}</div>`).join('')}
      <form id="watchForm" class="panel"><label for="w_note">무엇을 확인하시나요?</label><input class="input" id="w_note" required placeholder="예: 복지관 강좌 접수">
        <label for="w_url">인터넷 주소</label><input class="input" id="w_url" type="url" required placeholder="https://" autocomplete="off">
        <button class="btn primary">추가하기</button></form>
      <p class="foot">내용이 바뀌면 저절로 알려 드리는 기능은 준비하고 있어요.</p></div>`;
  },
  invite() {
    const i = view.inv;
    return `<header class="bar"><span class="avatar">${LOGO}</span><h1>다정이</h1></header>
      <form id="inviteForm" class="page">
      <p class="cap">약속 제안</p>
      <h2 class="display">${esc(i.from)}님이 ‘${esc(i.title)}’ 약속을 잡자고 하세요</h2>
      <h2 class="sec">편한 때를 골라 주세요</h2>
      <div class="options" style="margin-top:6px">${i.slots.map((s, n) => `<label class="option"><input type="radio" name="slot" value="${n}" ${n ? '' : 'checked'}><span>${esc(fmt(s))}</span>${ic('check', 'tick')}</label>`).join('')}</div>
      ${i.places.length ? `<h2 class="sec">만날 곳</h2><div class="options" style="margin-top:6px">${i.places.map((p, n) => `<label class="option"><input type="radio" name="place" value="${n}" ${n ? '' : 'checked'}><span>${esc(p)}</span>${ic('check', 'tick')}</label>`).join('')}</div>` : ''}
      <h2 class="sec"><label for="i_name">성함</label></h2><input class="input" style="margin-top:6px" id="i_name" name="name" required value="${esc(profile.name)}" placeholder="예: 박순자">
      <p class="foot">맞는 때가 없으면 ${esc(i.from)}님께 전화로 말씀해 주세요.</p>
      <div class="cta"><button class="btn primary">이때로 할게요</button></div></form>`;
  },
  replied() {
    const r = view.rep;
    return `${flowBar()}<div class="page">
      <h2 class="display">답장을 보내 주세요</h2>
      <p class="lead">${esc(r.to)}님께 답장을 보내면 약속이 정해져요. 챙길 일에도 적어 뒀어요.</p>
      <div class="script">${esc(r.title)}\n${esc(fmt(r.slot))}${r.place ? `\n${esc(r.place)}` : ''}</div>
      <div class="tiles">${tile('copy', '주소 복사', 'data-copyurl')}${tile('calendar-plus', '달력에 넣기', 'data-repics')}</div>
      <div class="cta"><button class="btn primary" data-share>${ic('send')}카톡 · 문자로 답장 보내기</button></div></div>`;
  },
  confirmed() {
    const r = view.rep;
    return `${flowBar()}<div class="page">
      <h2 class="display">약속이 정해졌어요</h2>
      <p class="lead">챙길 일에 적어 뒀어요. 그날 잊지 않게 알려 드릴게요.</p>
      <div class="script">${esc(r.title)}\n${esc(r.from)}님과\n${esc(fmt(r.slot))}${r.place ? `\n${esc(r.place)}` : ''}</div>
      <div class="tiles">${tile('calendar-plus', '달력에 넣기', 'data-repics')}</div>
      <div class="cta"><button class="btn primary" data-go="tasks">확인</button></div></div>`;
  }
};

/* ---------- 이벤트 ---------- */
function openAct(act) {
  const a = ACTIONS[act];
  if (!a.fields.length) return go('result', {res: a.run({}), saved: false});
  go('form', {act, vals: {}, step: 0});
}
function keepField() { // 지금 화면에 적은 내용을 기억해 둡니다
  const f = ACTIONS[view.act].fields[view.step];
  const el = f.type === 'select' ? document.querySelector(`#actForm input[name="${f.k}"]:checked`) : $('#f_' + f.k);
  view.vals[f.k] = el ? el.value.trim() : '';
  return {f, el};
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-go],[data-act],[data-say],[data-voice],[data-cardshare],[data-cardspeak],[data-cardcopy],[data-toggle],[data-del],[data-prev],[data-mic],[data-speak],[data-savetask],[data-resics],[data-copytext],[data-copyurl],[data-share],[data-notify],[data-cleardone],[data-delwatch],[data-seen],[data-repics]');
  if (!el) return;
  const d = el.dataset;
  if (d.go) return go(d.go);
  if (d.act) return openAct(d.act);
  if (d.say) return send(d.say);
  if ('voice' in d) { voiceOn = !voiceOn; store.set('voice', voiceOn); if (!voiceOn) speechSynthesis.cancel(); render(); return toast(voiceOn ? '이제 답을 소리로 읽어 드릴게요' : '소리로 읽기를 껐어요'); }
  if (d.cardshare) { const c = chatLog[d.cardshare].card; return share(c.shareText, c.shareUrl); }
  if (d.cardspeak) return speak(chatLog[d.cardspeak].card.body);
  if (d.cardcopy) return copy(chatLog[d.cardcopy].card.body);
  if (d.toggle) { const t = tasks.find(t => t.id === d.toggle); if (t) { t.done = !t.done; saveTasks(); render(); if (t.done) toast('잘하셨어요!'); } return; }
  if (d.del) { tasks = tasks.filter(t => t.id !== d.del); saveTasks(); return render(); }
  if ('prev' in d) { keepField(); view.step--; return render(); }
  if (d.mic) return listen($('#' + d.mic));
  if ('speak' in d) return speak(view.res.text);
  if ('savetask' in d) { addTask(view.res.task); view.saved = true; render(); return toast('챙길 일에 적어 뒀어요'); }
  if ('resics' in d) return ics(view.res.task.title, view.res.task.when, view.res.task.place);
  if ('repics' in d) return ics(view.rep.title, view.rep.slot, view.rep.place);
  if ('copytext' in d) return copy(view.res.text);
  if ('copyurl' in d) return copy(view.res ? view.res.shareUrl : view.rep.url);
  if ('share' in d) { const s = view.res || view.rep; return share(s.shareText, s.shareUrl || s.url); }
  if ('notify' in d) return Notification.requestPermission().then(p => { render(); toast(p === 'granted' ? '이제 시간 맞춰 알려 드릴게요' : '알림이 꺼져 있어요. 가족에게 설정을 부탁해 보세요'); });
  if ('cleardone' in d) { tasks = tasks.filter(t => !t.done); saveTasks(); return render(); }
  if (d.delwatch) { watches = watches.filter(w => w.id !== d.delwatch); store.set('watches', watches); return render(); }
  if (d.seen) { const w = watches.find(w => w.id === d.seen); if (w) { w.seen = Date.now(); store.set('watches', watches); setTimeout(() => view.name === 'watch' && render(), 300); } }
});
document.addEventListener('submit', e => {
  e.preventDefault();
  const form = e.target;
  if (form.id === 'chatForm') { const i = $('#chatInput'), t = i.value; i.value = ''; return send(t); }
  if (form.id === 'codeForm') { store.set('code', $('#code').value.trim()); chatLog = chatLog.filter(m => !m.codeForm); return agentTurn(); }
  if (form.id === 'actForm') {
    const {f, el} = keepField(), v = view.vals;
    if (!f.opt && !v[f.k]) { toast('이것만 알려 주시면 다음으로 넘어갈게요'); return el && el.focus(); }
    if (el && v[f.k] && !el.checkValidity()) { toast('적으신 내용을 한 번만 다시 봐 주세요'); return el.focus(); }
    if (f.remember && v[f.k]) { profile.name = v[f.k]; store.set('profile', profile); }
    if (view.step < ACTIONS[view.act].fields.length - 1) { view.step++; render(); window.scrollTo(0, 0); const n = document.querySelector('#actForm input:not([type=radio]),#actForm textarea'); if (n) n.focus(); return; }
    const res = ACTIONS[view.act].run(v);
    if (res.saved) { toast(v.when ? '맡아 뒀어요. 그때 알려 드릴게요' : '챙길 일에 적어 뒀어요'); return go('tasks'); }
    return go('result', {res, saved: false});
  }
  if (!form.checkValidity()) { form.reportValidity(); return; }
  if (form.id === 'watchForm') {
    const url = $('#w_url').value.trim();
    if (!/^https?:\/\//i.test(url)) return toast('주소는 http 로 시작해야 해요');
    watches.unshift({id: uid(), url, note: $('#w_note').value.trim()}); store.set('watches', watches); return render();
  }
  if (form.id === 'inviteForm') {
    const i = view.inv, v = Object.fromEntries(new FormData(form)), name = v.name.trim();
    profile.name = name; store.set('profile', profile);
    const rep = {id: i.id, to: i.from, from: name, title: i.title, slot: i.slots[Number(v.slot) || 0], place: i.places[Number(v.place) || 0] || ''};
    rep.url = location.origin + location.pathname + '#r=' + enc({id: rep.id, from: rep.from, title: rep.title, slot: rep.slot, place: rep.place});
    rep.shareText = `${name}님이 "${i.title}" 약속 날짜를 고르셨어요. 아래를 누르시면 약속이 정해져요.`;
    addTask({title: `${i.title} (${i.from}님과)`, when: rep.slot, place: rep.place});
    return go('replied', {rep});
  }
});

/* ---------- 약속 편지 · 답장 주소 ---------- */
const str = (s, n) => typeof s === 'string' ? s.slice(0, n) : '';
const okDate = s => typeof s === 'string' && !isNaN(new Date(s));
function handleHash() {
  const m = location.hash.match(/^#([ir])=(.+)$/);
  if (!m) return false;
  const d = dec(m[2]), bad = () => { toast('주소가 잘못된 것 같아요. 보내신 분께 다시 받아 주세요'); return false; };
  history.replaceState(null, '', location.pathname);
  if (!d || typeof d !== 'object') return bad();
  if (m[1] === 'i') {
    const inv = {id: str(d.id, 40), from: str(d.from, 40) || '아는 분', title: str(d.title, 80) || '약속', slots: (Array.isArray(d.slots) ? d.slots : []).filter(okDate).slice(0, 3), places: (Array.isArray(d.places) ? d.places : []).map(p => str(p, 60)).filter(Boolean).slice(0, 5)};
    if (!inv.slots.length) return bad();
    go('invite', {inv}); return true;
  }
  if (!okDate(d.slot)) return bad();
  const rep = {id: str(d.id, 40), from: str(d.from, 40) || '아는 분', title: str(d.title, 80) || '약속', slot: d.slot, place: str(d.place, 60)};
  const doneIds = store.get('confirmed', []);
  if (!doneIds.includes(rep.id)) { addTask({title: `${rep.title} (${rep.from}님과)`, when: rep.slot, place: rep.place}); doneIds.push(rep.id); store.set('confirmed', doneIds.slice(-50)); }
  go('confirmed', {rep}); return true;
}
window.addEventListener('hashchange', handleHash);

/* ---------- 시간 된 일 알려 드리기 ---------- */
function checkDue() {
  const now = Date.now(); let changed = false;
  tasks.forEach(t => {
    if (t.done || t.notified || !t.when) return;
    const due = new Date(t.when).getTime();
    if (isNaN(due) || due > now) return;
    t.notified = true; changed = true;
    if (now - due > 12 * 3600e3) return; // 한참 지난 일은 조용히 넘어가요
    toast(t.title);
    if ('Notification' in window && Notification.permission === 'granted') { try { new Notification('다정이가 알려 드려요', {body: t.title, icon: 'icon-192.png'}); } catch {} }
  });
  if (changed) { saveTasks(); if (['home', 'tasks'].includes(view.name)) render(); }
}
setInterval(checkDue, 20000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDue(); });

if (!handleHash()) render();
checkDue();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

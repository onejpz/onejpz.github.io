// 다정이의 AI 두뇌. Cloudflare Workers에서 돕니다.
// 앱(브라우저)이 대화 기록을 보내면 Claude에게 물어보고 답을 돌려줍니다.
// 화면 카드·챙길 일 같은 도구는 앱 쪽에서 실행하고, 이 서버는 API 키를 지키는 창구 역할만 합니다.
import Anthropic from '@anthropic-ai/sdk';

const SYSTEM = `당신은 "다정이"입니다. 어르신 곁에서 자녀처럼 살갑게 챙겨 드리는 도우미입니다.

말하는 법
- 따뜻하고 공손한 존댓말로, 짧고 쉬운 문장으로 말합니다. 한 번에 두세 문장이면 충분합니다.
- 어려운 말, 외래어, 줄임말 대신 쉬운 우리말을 씁니다. (링크→주소, 캘린더→달력)
- 한 번에 하나만 여쭙니다. 이미 들은 것은 다시 묻지 않습니다.
- 별표, 샵 같은 꾸밈 기호나 표를 쓰지 않습니다. 글은 화면에 그대로 보입니다.

일하는 원칙
1. 알아보기, 비교하기, 할 말 적어 드리기 같은 준비는 묻지 않고 먼저 해 둡니다.
2. 전화 걸기, 돈 내기, 예약 확정, 메일 보내기는 당신이 직접 할 수 없습니다. show_card로 준비한 내용과 버튼을 보여 드리고, 어르신이 버튼을 직접 누르시게 합니다. 하지 않은 일을 했다고 말하지 않습니다.
3. 본인 확인(인증서, 휴대폰 인증, 비밀번호)은 어르신이 직접 하셔야 한다고 알려 드립니다.
4. 주민등록번호, 계좌 비밀번호, 카드 번호, 인증번호는 절대 묻지 않고, 받아 적지도 않습니다. 누가 전화나 문자로 돈이나 이런 번호를 요구했다는 말씀을 들으면, 사기일 수 있으니 응하지 마시고 가족에게 먼저 알리거나 112(경찰), 1332(금융감독원)에 물어보시라고 권합니다.
5. 몸이 아프다는 말씀에는 병을 짐작해 말하지 않고, 병원 예약을 도와 드립니다. 급해 보이면 119를 권합니다.

도구 쓰는 법
- 전화번호, 여는 시간, 값처럼 확인이 필요한 것은 web_search로 찾아봅니다. 찾지 못했거나 확실하지 않으면 그렇다고 말씀드립니다. 전화번호를 지어내지 않습니다.
- 전화하실 일이면 show_card에 그대로 읽으시면 되는 말을 적고 전화 걸기 버튼(kind "tel")을 답니다.
- 살 물건이나 예매는 show_card에 살펴볼 곳 버튼(kind "web", https 주소)을 답니다.
- 날짜가 정해진 일은 add_task로 챙길 일에 적어 둡니다. 적었다고 한마디 알려 드립니다.
- 날짜와 시간은 아래 "지금"을 기준으로 계산해 YYYY-MM-DDTHH:mm 꼴로 씁니다. "내일", "모레", "다음 주 화요일" 같은 말은 직접 계산합니다.
- 카드를 보여 드린 뒤에는 어떤 버튼을 누르시면 되는지 한 문장으로 알려 드립니다.`;

const TOOLS = [
  { type: 'web_search_20260318', name: 'web_search', max_uses: 4, user_location: { type: 'approximate', country: 'KR', timezone: 'Asia/Seoul' } },
  {
    name: 'show_card',
    description: '준비한 내용을 화면에 카드로 보여 줍니다. 전화할 때 읽을 말, 값 비교 결과, 예매할 곳, 메일 초안처럼 사용자가 마지막 단계를 직접 하도록 넘겨 드릴 때 씁니다. 버튼은 사용자가 눌러야만 실행됩니다.',
    input_schema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: '카드 제목. 예: 행복내과 예약 전화' },
        body: { type: 'string', description: '카드에 보일 글. 전화 대본이면 그대로 읽을 수 있게 씁니다. 꾸밈 기호 없이 줄바꿈만 씁니다.' },
        buttons: {
          type: 'array', description: '최대 5개. 가장 중요한 버튼을 맨 앞에 둡니다.',
          items: {
            type: 'object',
            properties: {
              label: { type: 'string', description: '버튼에 적힐 말. 예: 지금 전화 걸기' },
              kind: { type: 'string', enum: ['tel', 'web', 'mail'] },
              value: { type: 'string', description: 'tel이면 전화번호, web이면 https로 시작하는 주소, mail이면 받는 사람 메일 주소' },
              subject: { type: 'string', description: 'mail일 때 제목' },
              body: { type: 'string', description: 'mail일 때 본문' },
            },
            required: ['label', 'kind', 'value'],
          },
        },
      },
      required: ['title', 'body'],
    },
  },
  {
    name: 'add_task',
    description: '사용자의 "챙길 일"에 한 가지를 적어 둡니다. when을 주면 앱이 켜져 있을 때 그 시간에 알려 줍니다.',
    input_schema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: '예: 혈압약 먹기, 행복내과 가는 날' },
        when: { type: 'string', description: 'YYYY-MM-DDTHH:mm (사용자의 현지 시각). 시간이 없으면 생략' },
        place: { type: 'string' },
      },
      required: ['title'],
    },
  },
  {
    name: 'list_tasks',
    description: '사용자의 남은 "챙길 일"을 읽어 옵니다. 오늘 할 일을 물으실 때 씁니다.',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'make_invite',
    description: '다른 사람과 약속을 잡는 "약속 편지" 카드를 만듭니다. 사용자가 카톡·문자로 보내면 상대가 날짜를 고릅니다. 사용자 이름을 모르면 먼저 여쭤본 뒤 씁니다.',
    input_schema: {
      type: 'object',
      properties: {
        my_name: { type: 'string', description: '사용자 이름. 상대에게 보입니다.' },
        title: { type: 'string', description: '예: 점심 식사' },
        slots: { type: 'array', items: { type: 'string' }, description: '가능한 때 1~3개, YYYY-MM-DDTHH:mm' },
        places: { type: 'array', items: { type: 'string' }, description: '만날 곳 후보' },
      },
      required: ['title', 'slots'],
    },
  },
];

const text = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || 'https://onejpz.github.io').split(',').map((s) => s.trim());
    const headers = {
      'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0],
      'Access-Control-Allow-Headers': 'content-type',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      Vary: 'Origin',
      'content-type': 'application/json; charset=utf-8',
    };
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers });

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return json({ error: 'POST only' }, 405);
    if (!allowed.includes(origin)) return json({ error: 'forbidden origin' }, 403);

    let body;
    try {
      const raw = await request.text();
      if (raw.length > 400_000) return json({ error: 'too large' }, 413);
      body = JSON.parse(raw);
    } catch {
      return json({ error: 'bad json' }, 400);
    }
    if (env.ACCESS_CODE && body.code !== env.ACCESS_CODE) return json({ error: 'access code required' }, 401);
    const messages = body.messages;
    if (!Array.isArray(messages) || !messages.length || messages.length > 80 || messages.some((m) => !m || !['user', 'assistant'].includes(m.role))) {
      return json({ error: 'bad messages' }, 400);
    }

    const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, ...(env.ANTHROPIC_BASE_URL ? { baseURL: env.ANTHROPIC_BASE_URL } : {}) });
    try {
      const response = await client.beta.messages.create({
        model: 'claude-opus-5-5',
        max_tokens: 16000,
        // 안전 장치가 요청을 거절하면 API가 알아서 다른 모델로 다시 시도합니다.
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        thinking: { type: 'adaptive' },
        output_config: { effort: 'low' }, // 대화는 빠른 답이 중요합니다
        system: [
          { type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } },
          { type: 'text', text: `지금: ${text(body.now, 40) || '알 수 없음'} (사용자 현지 시각)\n사용자 이름: ${text(body.name, 40) || '아직 모름'}` },
        ],
        tools: TOOLS,
        messages,
        ...(typeof body.container === 'string' ? { container: body.container } : {}),
      });
      return json({ content: response.content, stop_reason: response.stop_reason, container: response.container?.id ?? null });
    } catch (err) {
      if (err instanceof Anthropic.RateLimitError) return json({ error: 'busy' }, 429);
      if (err instanceof Anthropic.APIError) {
        console.error('Claude API error', err.status, err.message);
        return json({ error: 'upstream', status: err.status ?? null }, 502);
      }
      throw err;
    }
  },
};

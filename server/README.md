# 다정이 서버 (AI 두뇌)

다정이 앱이 말을 알아듣고, 찾아보고, 준비해 주려면 이 서버가 켜져 있어야 합니다.
서버는 Cloudflare Workers에 올리고, AI는 Claude API를 씁니다.

## 준비물

1. **Cloudflare 계정** (무료): https://dash.cloudflare.com/sign-up
2. **Claude API 키** (쓴 만큼 요금): https://platform.claude.com 에서 발급
3. 컴퓨터에 Node.js 20 이상

## 올리는 순서

```bash
cd server
npm install
npx wrangler login                         # 브라우저가 열리면 Cloudflare에 로그인
npx wrangler secret put ANTHROPIC_API_KEY  # 물어보면 Claude API 키를 붙여 넣기
npx wrangler secret put ACCESS_CODE        # 가족끼리만 쓸 암호 (권장)
npx wrangler deploy
```

마지막 명령이 `https://dajeong.<계정이름>.workers.dev` 같은 주소를 알려 줍니다.
그 주소를 `dajeong/config.js`의 따옴표 안에 적고 저장소에 올리면 연결이 끝납니다.

```js
window.DAJEONG_API = "https://dajeong.<계정이름>.workers.dev";
```

## 알아 둘 점

- **암호(ACCESS_CODE)를 꼭 정하세요.** 정하지 않으면 주소를 아는 누구나 이 서버로 AI를 쓸 수 있고, 요금은 API 키 주인에게 나옵니다. 앱은 처음 한 번 암호를 묻고 기억합니다.
- `wrangler.toml`의 `ALLOWED_ORIGINS`에 적힌 주소에서 온 요청만 받습니다. 앱 주소가 바뀌면 여기도 바꿔 주세요.
- 서버는 대화를 저장하지 않습니다. 대화 기록과 챙길 일은 사용자 휴대폰 안에만 있습니다.
- AI가 할 수 있는 일은 **찾아보기, 준비하기, 화면에 카드 보여 주기, 챙길 일 적기**까지입니다. 전화·결제·예약 확정은 사용자가 카드의 버튼을 직접 눌러야 일어납니다.
- 모델과 말투, 원칙은 `src/index.js` 맨 위에서 바꿀 수 있습니다.

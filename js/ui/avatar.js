// =============================================
// avatar.js : 도트 선수 캐릭터 (canvas 로 코드로 그림. 그림 파일 없음)
// - 생김새 player.look = { skin, hair, hc, eye, mouth, beard } (전부 AV_OPTS 배열 순서 숫자)
//   v1.15.4: NPC 얼굴엔 eth (출신: kr jp tw w b l) · ic (홍채색) 도 붙음. 저장된 내 선수·감독 얼굴엔 없음 → 한국
//   옛 저장엔 look 이 없음 → 이름으로 매번 같은 얼굴을 만들어 씀 (저장은 안 바꿈)
// - 유니폼 색은 지금 소속팀 따라 저절로 바뀜 (uniforms.js TEAM_UNI)
// - 나이 들면: 25세쯤부터 수염이 자리 잡고, 34세부터 귀밑 흰머리, 38세부터 반백. 35세부터 눈가 주름
// - avBust: 얼굴 상반신 48x48 칸 (선수 화면 머리글, 만들기 미리보기, 은퇴 화면). 옛 24칸은 avBust24
// - 모자 앞엔 실제 구단 이니셜 (uniforms.js TEAM_UNI m, avCapMark)
// - avSprite: 전신 16x26 칸 (결정적 순간 미니게임 clutch-play.js). 자세 bat / swing / set / throw
// =============================================

// 이름 같은 글자 → 숫자 (Math.random 안 씀: 옛 저장 캐릭터가 매번 같게)
function avHash(text) {
  let h = 2166136261;
  for (const ch of String(text || "")) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return h >>> 0;
}

const avValid = (look) => look && Object.keys(AV_OPTS).every((k) => Number.isInteger(look[k]) && look[k] >= 0 && look[k] < AV_OPTS[k].length);

// ---------------------------------------------
// 출신 (v1.15.4): 얼굴 특징을 나눔. kr 한국 / jp 일본 / tw 중화권 / w 백인 / b 흑인 / l 중남미
// 국적 자료가 없어서 이름으로 짐작: 스페인어 이름 → 중남미, 일본어 소리 규칙 → 일본, 중국어 음절 → 중화권
// 나머지 외국인은 이름 씨앗으로 (흑인 11%, 중남미 5%, 백인)
// ---------------------------------------------
const AV_SP_NAMES =
  "호세 후안 루이스 카를로스 미겔 라파엘 페드로 프란시스코 마누엘 헤랄도 에세키엘 에두아르도 훌리오 로날드 블라디미르 펠릭스 라몬 엔리케 호르헤 안드레스 요안 헤수스 하비에르 알베르토 엘비스 에우헤니오 오스왈도 오스발도 산티아고 디에고 레오디 라우디 예이너 오넬키 아리스티데스 로에니스 헤르손 요니 요엘 알레한드로 로드리게스 마르티네스 에르난데스 곤살레스 곤잘레스 페레스 산체스 라미레스 토레스 디아스 크루스 레예스 모레노 히메네스 알바레스 카스티요 로메로 바스케스 소토 아쿠냐 페르도모 토바 아마도르 카스타노 페냐 쿠에바스 아빌라 리베라 리베라토 게레로 마차도 알칸타라 세베리노 바에스 파레데스 오르티스 멜렌데스 메히아 플로레스 가르시아 로페스 고메스 바레토 에스피날 산타나 데헤수스 로하스 차베스 벨트레 카브레라 오수나 텔레스 우리아스 에스코바 아로사레나 로블레스 메르세데스 칸델라리오 피네다 아브레유 수아레스 몬테로 무뇨스 오비에도 이글레시아스 엔카나시온 발데스 비달 엘리아스 블랑코 알몬테 에레디아 레이예스 데라크루스 마르테 도밍게스 비야르 아도니스 라미로 페라자 요나단 라모스 에레라 이반 주니오르 카미네로 콘트레라스 페르난도 타티스 디아즈 카스트로 브리토 로베르토 에스테반 야시엘 푸이그 아리엘 미란다 얀디 마이켈 요르단 아구스틴 엔마누엘 기예르모 오닐 라울 엘빈 후라도 치리노스".split(
    " ",
  );
function avSpanish(name) {
  const parts = String(name).split(/\s+/);
  if (parts.some((w) => AV_SP_NAMES.includes(w))) return true;
  const last = parts[parts.length - 1];
  return parts.length > 1 && last.length >= 3 && /(레스|네스|게스|데스|세스|아스|오스|라스|레즈|네즈|아즈)$/.test(last);
}
// 일본 이름 한글 표기: 받침은 ㄴ·ㅅ 뿐, 모음은 ㅏㅑㅔㅗㅘㅛㅜㅠㅣ (ㅡ 는 스·즈·쓰·츠만)
const AV_EN_FIRST = "조시 조 다즈 보 무키 헨리 잭 닉 맷 샘 케니 토니 로니 마이크 데니 코디 제이크 스티브".split(" ");
function avJapanese(name, short) {
  if (AV_EN_FIRST.includes(String(name).split(/\s+/)[0])) return false;
  const syl = [...String(name).replace(/\s+/g, "")];
  if (syl.length < (short ? 2 : 3)) return false;
  return syl.every((ch) => {
    const c = ch.codePointAt(0) - 0xac00;
    if (c < 0 || c > 11171) return false;
    const jong = c % 28;
    const jung = Math.floor(c / 28) % 21;
    if (jong && jong !== 4 && jong !== 19) return false;
    if (![0, 2, 5, 8, 9, 12, 13, 17, 18, 20].includes(jung)) return false;
    if (jung === 20 && [3, 16].includes(Math.floor(c / 588))) return false; // 디·티 소리는 일본어에 없음 (오스틴 딘 같은 영어 이름 거름)
    return jung !== 18 || "스즈쓰츠".includes(ch);
  });
}
const AV_KR_LAST =
  "김이박최정강조윤장임한오서신권황안송류전홍고문양손배백허유남심노하곽성차주우구민진나지엄채원천방공현함변염여추도소석선설마길연위표명기반금옥육인맹제모탁국어은편용예봉경";
const avChinese = (name) => !/\s/.test(name) && [...name].length <= 4 && /[옌웨쥔쯔츠펑밍룽훙팅칭쉬샤궈뤄쩡하오]/.test(name);

function avEth(name, frn) {
  const n = String(name || "").trim();
  const spaced = /\s/.test(n);
  if (!frn && !spaced) return "kr";
  if (avSpanish(n)) return "l";
  if (!spaced && /^[가-힣]{3}$/.test(n) && AV_KR_LAST.includes(n[0])) return "kr"; // 해외 무대 한국 선수
  if (avJapanese(n, frn === 2)) return "jp";
  if (avChinese(n)) return "tw";
  const r = avHash(`${n}#eth`) % 100;
  if (frn === 2) return "w"; // 아시아쿼터에서 일본·중화권 이름이 아니면 호주 선수
  return r < 11 ? "b" : r < 16 ? "l" : "w";
}
const avEthOf = (look) => look.eth || (look.fb ? "w" : "kr");

// 선수 생김새 (없으면 이름·학교로 정함). player.eth 를 주면 그 출신으로
function avLook(player) {
  if (player && avValid(player.look)) return player.look;
  const h = avHash(`${player ? player.name : ""}/${player ? player.school : ""}`);
  const at = (n, k) => Math.floor(h / k) % n;
  const frn = player && player.frn ? player.frn : 0;
  const eth = (player && player.eth) || avEth(player ? player.name : "", frn);
  const kr = eth === "kr" || eth === "tw";
  const fb = eth === "kr" ? 0 : 1; // 수염은 외국인만 (헌영 요청). 일본·중화권은 드물게
  const beardOn = fb && at(10, 1500) < (eth === "jp" || eth === "tw" ? 2 : 5);
  return {
    skin: eth === "b" ? at(5, 1) : eth === "l" ? [0, 1, 1, 2, 2, 3, 4][at(7, 1)] : eth === "w" ? [0, 0, 1, 1, 2][at(5, 1)] : [0, 1, 1, 1, 2][at(5, 1)],
    hair: eth === "b" ? [0, 1, 1, 3, 2][at(5, 4)] : at(5, 4), // 흑인: 짧게 민 머리·곱슬·드레드(장발 자리)
    hc: kr ? [0, 0, 0, 0, 0, 0, 0, 1, 1, 2][at(10, 20)] : eth === "jp" ? [0, 0, 0, 1, 1, 2, 3][at(7, 20)] : at(5, 20),
    eye: eth === "jp" ? [0, 1, 1, 2, 3][at(5, 100)] : at(5, 100),
    mouth: at(3, 500),
    beard: beardOn ? 1 + at(4, 3000) : 0,
    fb,
    eth,
    ic: eth === "w" ? [0, 2, 2, 3, 4][at(5, 7000)] : eth === "b" || eth === "l" ? 1 : 0, // 홍채색 (AV_IRIS)
  };
}

// 만들기 화면 🎲 버튼
function avRandomLook() {
  const r = (k) => randomInt(0, AV_OPTS[k].length - 1);
  return { skin: pick([0, 1, 1, 1, 2, 2, 3]), hair: r("hair"), hc: pick([0, 0, 0, 0, 0, 1, 1, 2, 3]), eye: r("eye"), mouth: r("mouth"), beard: 0 };
}

// 팀 이름 → 유니폼 색. 마이너리그 팀은 모구단 색
function avUni(team) {
  if (TEAM_UNI[team]) return TEAM_UNI[team];
  const parent = Object.keys(MILB_AFFILIATE).find((k) => MILB_AFFILIATE[k] === team);
  if (parent && TEAM_UNI[parent]) return TEAM_UNI[parent];
  return UNI_POOL[avHash(team) % UNI_POOL.length];
}
const avPlayerUni = (player) => avUni(player.team || player.school || "");

// 색 밝기 조절 (k: -1 ~ 1)
function avShade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k);
  const r = f((n >> 16) & 255);
  const g = f((n >> 8) & 255);
  const b = f(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}
function avMix(a, b, k) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (s) => Math.round(((pa >> s) & 255) * (1 - k) + ((pb >> s) & 255) * k);
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
}

// 나이에 따른 변화: beard 0 없음 / 1 까칠 / 2 제 모양, grey 0~2, wrinkle
// 수염은 외국인(look.fb)만. 흰머리는 45세부터 귀밑, 55세부터 반백 (머리 절반이 셈) (헌영 요청)
function avAge(look, age) {
  const a = age || 18;
  let beard = 0;
  if (look.fb && look.beard) beard = look.beard === 1 || a < 22 ? 1 : 2;
  return { beard, grey: a >= 55 ? 2 : a >= 45 ? 1 : 0, wrinkle: a >= 35 };
}

// 색 묶음 (얼굴·머리)
function avPal(look, age) {
  const st = avAge(look, age);
  const eth = avEthOf(look);
  const pal = AV_SKIN_ETH[eth] || AV_SKIN_KR; // 한국·중화권은 노란 기 도는 피부색. 출신마다 따로 (v1.15.4)
  const [skin, skinS] = pal[look.skin] || pal[1];
  const hcol = AV_HAIR_ETH[eth] || AV_HAIR_COL;
  const base = hcol[look.hc] || hcol[0];
  const hair = st.grey === 2 ? avMix(base, AV_GREY[1], 0.5) : base; // 반백: 머리 절반이 셈
  const side = st.grey >= 1 ? AV_GREY[st.grey === 2 ? 1 : 0] : base; // 귀밑부터 셈
  const beardCol = st.grey === 2 ? AV_GREY[0] : base;
  return { st, skin, skinS, hair, side, brow: st.grey === 2 ? avMix(base, AV_GREY[0], 0.5) : base, beard: beardCol, stub: avMix(beardCol, skin, 0.5) };
}

const AV_INK = "#15171d";

// 캔버스 준비: 칸 수(w,h) 기준으로 정수 배율
function avCtx(canvas, w, h) {
  const ctx = canvas.getContext && canvas.getContext("2d");
  if (!ctx) return null;
  const s = Math.max(1, Math.floor(Math.min(canvas.width / w, canvas.height / h)));
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  const ox = Math.floor((canvas.width - w * s) / 2);
  const oy = canvas.height - h * s;
  const px = (x, y, c) => {
    if (!c) return;
    ctx.fillStyle = c;
    ctx.fillRect(ox + x * s, oy + y * s, s, s);
  };
  return { ctx, px, s };
}

// ---------------------------------------------
// 1. 얼굴 상반신 (24x24)
// ---------------------------------------------
// bg: { team, league } 있으면 뒤에 홈구장 (pixel-park.js)
function avBust24(canvas, look, age, uni, bg) {
  const g = avCtx(canvas, 24, 24);
  if (!g) return;
  if (bg && typeof pxParkCanvas === "function") pxParkCanvas(canvas, bg.team, bg.league, 2);
  const { px } = g;
  const P = avPal(look, age);
  const u = uni || UNI_POOL[0];
  const K = AV_INK;
  const row = (y, x0, x1, c) => {
    for (let x = x0; x <= x1; x++) px(x, y, c);
  };

  // 어깨·상의
  const jS = avShade(u.j, -0.22);
  const sh = { 18: [6, 17], 19: [4, 19], 20: [2, 21], 21: [2, 21], 22: [2, 21], 23: [2, 21] };
  for (const y in sh) {
    const [a, b] = sh[y];
    row(+y, a, b, u.j);
    px(a + 1, +y, jS);
    px(b - 1, +y, jS);
    px(a, +y, K);
    px(b, +y, K);
  }
  row(18, 6, 17, K);
  row(19, 4, 6, K);
  row(19, 17, 19, K);
  row(20, 2, 4, K);
  row(20, 19, 21, K);
  if (u.pin) for (const x of [5, 8, 15, 18]) for (let y = 20; y <= 23; y++) px(x, y, avMix(u.j, u.c, 0.55));
  row(18, 9, 14, u.t); // 깃
  px(10, 19, u.t);
  px(13, 19, u.t);
  px(11, 19, P.skinS);
  px(12, 19, P.skinS);
  row(20, 11, 12, u.t);
  row(21, 14, 18, u.t); // 가슴 글씨 자리 (로고 대신 막대)
  row(22, 15, 17, avMix(u.j, u.t, 0.5));

  // 목
  for (let y = 15; y <= 17; y++) {
    row(y, 10, 13, P.skinS);
    px(9, y, K);
    px(14, y, K);
  }

  // 얼굴
  for (let y = 6; y <= 14; y++) row(y, 7, 16, P.skin);
  row(15, 8, 15, P.skin);
  for (let y = 9; y <= 14; y++) px(16, y, P.skinS);
  px(15, 15, P.skinS);
  for (let y = 7; y <= 14; y++) {
    px(6, y, K);
    px(17, y, K);
  }
  px(7, 15, K);
  px(16, 15, K);
  row(16, 8, 15, K);
  // 귀
  for (const [e, o] of [
    [5, 4],
    [18, 19],
  ]) {
    for (let y = 10; y <= 12; y++) {
      px(e, y, P.skin);
      px(o, y, K);
    }
    px(e, 9, K);
    px(e, 13, K);
  }
  px(18, 11, P.skinS);

  // 머리카락 (모자 밑으로 보이는 만큼)
  const side = (x, y) => px(x, y, y >= 10 ? P.side : P.hair);
  const H = look.hair;
  if (H === 1) {
    side(7, 9);
    side(16, 9);
  } else {
    for (const y of [9, 10]) {
      side(7, y);
      side(16, y);
    }
  }
  if (H === 2) {
    // 장발: 귀를 덮고 어깨 쪽으로
    for (let y = 9; y <= 14; y++) {
      side(6, y);
      side(17, y);
      if (y >= 10) {
        side(5, y);
        side(18, y);
        px(4, y, K);
        px(19, y, K);
      }
    }
    side(7, 11);
    side(16, 11);
    for (const x of [5, 6, 17, 18]) side(x, 15);
    px(4, 15, K);
    px(19, 15, K);
  }
  if (H === 3)
    for (const [x, y] of [
      [6, 8],
      [5, 9],
      [6, 9],
      [17, 8],
      [18, 9],
      [17, 9],
    ])
      side(x, y);
  if (H === 4)
    for (const [x, y] of [
      [6, 13],
      [6, 14],
      [5, 14],
      [7, 15],
      [17, 13],
      [17, 14],
      [18, 14],
      [16, 15],
    ])
      side(x, y);

  // 모자 (팀 색, 가운데 작은 마크)
  const cH = avShade(u.c, 0.18);
  row(0, 9, 14, K);
  px(8, 1, K);
  px(15, 1, K);
  px(7, 2, K);
  px(16, 2, K);
  row(1, 9, 14, u.c);
  row(2, 8, 15, u.c);
  for (let y = 3; y <= 7; y++) {
    row(y, 7, 16, u.c);
    px(6, y, K);
    px(17, y, K);
  }
  px(9, 2, cH);
  px(8, 3, cH);
  px(8, 4, cH);
  for (const [x, y] of [
    [11, 4],
    [12, 4],
    [11, 5],
    [12, 5],
  ])
    px(x, y, u.t);
  row(8, 5, 18, avShade(u.c, -0.3)); // 챙
  px(4, 8, K);
  px(19, 8, K);
  row(9, 7, 16, P.skinS); // 챙 그늘

  // 수염 (입보다 먼저)
  const jaw = [];
  for (let x = 8; x <= 15; x++) jaw.push([x, 15]);
  for (const x of [7, 8, 9, 14, 15, 16]) jaw.push([x, 14]);
  jaw.push([7, 13], [16, 13]);
  const lip = [10, 11, 12, 13].map((x) => [x, 13]);
  const bt = P.st.beard;
  const kind = look.beard;
  if (bt === 1) for (const [x, y] of [...jaw, ...lip]) if ((x + y) % 2 === 0) px(x, y, P.stub);
  if (bt === 2) {
    if (kind === 3 || kind === 1) for (const [x, y] of jaw) px(x, y, kind === 3 ? P.beard : (x + y) % 2 ? P.stub : P.beard);
    if (kind === 2)
      for (const [x, y] of [
        [10, 15],
        [11, 15],
        [12, 15],
        [13, 15],
        [11, 16],
        [12, 16],
      ])
        px(x, y, P.beard);
    if (kind >= 2) row(13, 10, 13, P.beard);
    if (kind === 4) {
      px(9, 13, P.beard);
      px(14, 13, P.beard);
    }
  }

  // 눈썹·눈
  const W = "#f4f4f4";
  const E = look.eye;
  if (!look.fb) {
    // 한국·아시아 선수 눈 (v1.16): 흰자 안 보이게, 가로로 길고 얇게. 쌍꺼풀 없는 쪽이 기본
    const L = P.skinS;
    if (E === 2) {
      // 날카로운 눈: 눈썹 치켜 올라감, 눈꼬리 올라감
      px(8, 10, P.brow);
      px(9, 9, P.brow);
      px(15, 10, P.brow);
      px(14, 9, P.brow);
      for (const x of [8, 9, 14, 15]) px(x, 11, K);
      px(7, 11, L);
      px(16, 11, L);
    } else {
      for (const x of [8, 9, 14, 15]) px(x, 9 + (E === 3 ? 1 : 0), P.brow);
      if (E === 0) {
        // 또렷한 눈: 굵은 가로 눈 + 밑 그늘
        for (const x of [8, 9, 14, 15]) px(x, 11, K);
        px(8, 12, L);
        px(15, 12, L);
      } else if (E === 1) {
        // 큰 눈: 쌍꺼풀 선 + 두 칸 눈동자
        for (const x of [8, 9, 14, 15]) px(x, 10, L);
        for (const x of [8, 9, 14, 15]) px(x, 11, K);
        px(9, 12, K);
        px(14, 12, K);
      } else if (E === 3) {
        // 졸린 눈: 눈두덩 덮임
        for (const x of [8, 9, 14, 15]) px(x, 11, L);
        for (const x of [8, 9, 14, 15]) px(x, 12, K);
      } else {
        // 작은 눈: 한 점 + 눈꼬리
        px(9, 11, K);
        px(14, 11, K);
        px(8, 11, L);
        px(15, 11, L);
      }
    }
  } else if (E === 1) {
    for (const x of [8, 9, 14, 15]) px(x, 9, P.brow);
    for (const [x, y] of [
      [8, 11],
      [9, 11],
      [8, 12],
      [9, 12],
      [14, 11],
      [15, 11],
      [14, 12],
      [15, 12],
    ])
      px(x, y, K);
    px(9, 11, W);
    px(15, 11, W);
  } else if (E === 2) {
    px(8, 9, P.brow);
    px(9, 10, P.brow);
    px(15, 9, P.brow);
    px(14, 10, P.brow);
    for (const x of [8, 9, 14, 15]) px(x, 11, K);
  } else {
    for (const x of [8, 9, 14, 15]) px(x, 10, P.brow);
    if (E === 0) {
      px(8, 11, W);
      px(9, 11, K);
      px(14, 11, K);
      px(15, 11, W);
    } else if (E === 3) {
      for (const x of [8, 15]) px(x, 11, P.skinS);
      for (const x of [9, 14]) px(x, 11, K);
      for (const x of [8, 9, 14, 15]) px(x, 12, P.skinS);
    } else {
      px(9, 11, K);
      px(14, 11, K);
    }
  }
  if (P.st.wrinkle) {
    px(7, 12, P.skinS);
    px(16, 12, P.skinS);
  }
  // 코·입
  px(12, 12, P.skinS);
  px(12, 13, P.skinS);
  const M = "#8a4b3a";
  if (look.mouth === 0) row(14, 10, 13, M);
  else if (look.mouth === 1) {
    row(14, 11, 12, M);
    px(10, 13, M);
    px(13, 13, M);
  } else {
    row(14, 10, 13, W);
    px(9, 14, M);
    px(14, 14, M);
    row(15, 11, 12, M);
  }
}

// ---------------------------------------------
// 1-2. 얼굴 상반신 고해상도 (48x48, v1.15c 헌영 "도트 더 정교하게")
// 24칸 판(avBust24)의 두 배. 왼쪽 위에서 빛 → 오른쪽 그늘, 눈꺼풀·코 그늘·볼·입술·귀 안쪽, 모자 박음질·챙 그늘, 유니폼 주름·단추·깃
// ---------------------------------------------
// 모자 안 쓴 윗머리 (정장 사진). 가르마 + 앞머리 살짝
function avBustTopHair(px, P, style) {
  const top = { 5: [17, 30], 6: [14, 33], 7: [13, 34], 8: [12, 35] };
  for (let y = 9; y <= 13; y++) top[y] = [11, 36];
  const hS = avShade(P.hair, -0.25);
  const hH = avShade(P.hair, 0.18);
  for (const y in top) {
    const [a, b] = top[y];
    for (let x = a; x <= b; x++) px(x, +y, x > b - 5 ? hS : P.hair);
    px(a - 1, +y, AV_INK);
    px(b + 1, +y, AV_INK);
  }
  for (let x = 17; x <= 30; x++) px(x, 4, AV_INK);
  for (let y = 6; y <= 10; y++) px(19, y, hS); // 가르마
  for (const [x, y] of [
    [16, 6],
    [15, 7],
    [14, 8],
    [22, 6],
    [25, 6],
    [28, 7],
  ])
    px(x, y, hH);
  // 앞머리 (짧게 들쭉날쭉) + 옆머리
  for (let x = 12; x <= 35; x++) if (x % 3 !== 1 || style === 2) px(x, 14, P.hair);
  for (let x = 12; x <= 20; x++) if (x % 2 === 0) px(x, 15, P.hair);
  for (let y = 14; y <= 18; y++) {
    px(11, y, P.side);
    px(12, y, P.side);
    px(35, y, P.side);
    px(36, y, P.side);
  }
  if (style === 3)
    for (const [x, y] of [
      [10, 9],
      [9, 11],
      [37, 9],
      [38, 11],
      [14, 4],
      [33, 4],
      [23, 3],
      [24, 3],
    ])
      px(x, y, P.hair);
}

// 모자 이니셜 글꼴 (5x7). # 이 칠하는 칸
const AV_GLYPH = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  C: [".####", "#....", "#....", "#....", "#....", "#....", ".####"],
  D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  G: [".####", "#....", "#....", "#.###", "#...#", "#...#", ".###."],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  J: ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  N: ["#...#", "##..#", "#.#.#", "#.#.#", "#..##", "#...#", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  W: ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"],
  Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
};
// 글자 1~3개를 모자 앞판 가운데에 한 칸씩 띄워서. 오른쪽 아래로 그늘 한 칸
function avCapMark(px, text, col, shade, cx, top) {
  const glyphs = [...text].map((ch) => AV_GLYPH[ch]).filter(Boolean);
  if (!glyphs.length) return;
  const narrow = glyphs.length >= 3; // 세 글자는 3칸 폭으로 줄임 (가운데 열 뺌)
  const gw = narrow ? 3 : 5;
  const step = narrow ? 4 : 6; // 한 칸 띄움 (겹치면 SL 같은 글자가 뭉개짐)
  const w = gw + step * (glyphs.length - 1);
  const x0 = Math.round(cx - w / 2);
  const on = new Set();
  glyphs.forEach((gl, i) => {
    gl.forEach((line, y) => {
      const cols = narrow ? [0, 2, 4] : [0, 1, 2, 3, 4];
      cols.forEach((c, k) => {
        if (line[c] === "#" || (narrow && c === 4 && line[3] === "#")) on.add(`${x0 + i * step + k},${top + y}`);
      });
    });
  });
  for (const key of on) {
    const [x, y] = key.split(",").map(Number);
    if (!on.has(`${x + 1},${y + 1}`)) px(x + 1, y + 1, shade);
  }
  for (const key of on) {
    const [x, y] = key.split(",").map(Number);
    px(x, y, col);
  }
}

function avBust(canvas, look, age, uni, bg) {
  const g = avCtx(canvas, 48, 48);
  if (!g) return;
  if (bg && typeof pxParkCanvas === "function") pxParkCanvas(canvas, bg.team, bg.league, 2);
  const { px } = g;
  const P = avPal(look, age);
  const u = uni || UNI_POOL[0];
  const K = AV_INK;
  const row = (y, x0, x1, c) => {
    for (let x = x0; x <= x1; x++) px(x, y, c);
  };
  const skinH = avShade(P.skin, 0.12); // 빛 받는 쪽
  const skinD = avShade(P.skinS, -0.12); // 깊은 그늘
  const eth = avEthOf(look);
  const asian = eth === "kr" || eth === "jp" || eth === "tw";
  const cheek = avMix(P.skin, "#e0786a", eth === "b" ? 0.08 : 0.22);

  // --- 유니폼 상의 (어깨 경사, 오른쪽 그늘, 주름, 단추, 깃)
  const jH = avShade(u.j, 0.12);
  const jS = avShade(u.j, -0.2);
  const jD = avShade(u.j, -0.35);
  const sh = { 36: [14, 33], 37: [10, 37], 38: [7, 40], 39: [5, 42], 40: [4, 43] };
  for (let y = 36; y <= 47; y++) {
    const [a, b] = sh[y] || [3, 44];
    row(y, a, b, u.j);
    for (let x = a; x <= b; x++) {
      if (x >= b - 6) px(x, y, jS); // 오른쪽 그늘
      if (x <= a + 2 && y > 37) px(x, y, jH); // 왼쪽 빛
      if (u.pin && (x - 3) % 5 === 0 && y > 38) px(x, y, avMix(x >= b - 6 ? jS : u.j, u.c, 0.5)); // 핀스트라이프
    }
    px(a, y, K);
    px(b, y, K);
  }
  row(35, 15, 32, K);
  row(36, 10, 13, K);
  row(36, 34, 37, K);
  row(37, 7, 9, K);
  row(37, 38, 40, K);
  row(38, 5, 6, K);
  row(38, 41, 42, K);
  // 겨드랑이·소매 주름
  for (const [x, y] of [
    [11, 41],
    [12, 42],
    [12, 43],
    [13, 44],
    [36, 41],
    [35, 42],
    [35, 43],
    [34, 44],
  ])
    px(x, y, jD);
  for (const [x, y] of [
    [16, 43],
    [17, 44],
    [31, 43],
    [30, 44],
  ])
    px(x, y, jS);
  // 깃 (V넥 + 팀 포인트색 테두리)
  for (let i = 0; i <= 5; i++) {
    px(19 + i, 36 + i, u.t);
    px(28 - i, 36 + i, u.t);
    for (let x = 20 + i; x <= 27 - i; x++) px(x, 36 + i, i < 2 ? P.skinS : skinD);
  }
  if (u.suit) {
    // 정장 (기사 사진용): 흰 셔츠 깃 + 넥타이, 글씨 없음
    for (let y = 37; y <= 47; y++) {
      px(23, y, u.tie || "#8a1c2b");
      px(24, y, y % 3 ? u.tie || "#8a1c2b" : avShade(u.tie || "#8a1c2b", -0.25));
    }
  } else {
    // 단추 줄
    for (let y = 42; y <= 47; y++) px(24, y, jD);
    px(23, 43, "#f4f4f4");
    px(23, 46, "#f4f4f4");
    // 가슴 글씨 (로고 대신 흘림체 느낌 막대)
    for (const [x, y] of [
      [28, 41],
      [29, 40],
      [30, 40],
      [31, 41],
      [32, 41],
      [33, 40],
      [34, 40],
      [35, 41],
      [36, 41],
      [37, 40],
      [29, 42],
      [33, 42],
      [36, 42],
    ])
      px(x, y, u.t);
    for (const [x, y] of [
      [29, 43],
      [30, 43],
      [31, 43],
      [32, 43],
      [33, 43],
      [34, 43],
      [35, 43],
    ])
      px(x, y, avMix(u.j, u.t, 0.45));
  }

  // --- 목 (턱 밑 그늘)
  for (let y = 30; y <= 35; y++) {
    row(y, 19, 28, P.skin);
    px(27, y, P.skinS);
    px(28, y, P.skinS);
    px(18, y, K);
    px(29, y, K);
  }
  row(30, 19, 28, skinD);
  row(31, 19, 28, P.skinS);

  // --- 얼굴 (계란형, 턱 좁아짐)
  const face = { 10: [14, 33], 11: [13, 34] };
  for (let y = 12; y <= 25; y++) face[y] = [12, 35];
  Object.assign(face, { 26: [13, 34], 27: [14, 33], 28: [15, 32], 29: [17, 30], 30: [19, 28] });
  if (eth === "kr" || eth === "tw") Object.assign(face, { 24: [12, 35], 25: [13, 34], 26: [13, 34], 27: [14, 33], 28: [16, 31] }); // 광대 조금 넓고 턱 둥글게
  if (eth === "jp") Object.assign(face, { 26: [13, 34], 27: [14, 33], 28: [16, 31], 29: [17, 30] }); // 갸름한 달걀형
  if (eth === "b") Object.assign(face, { 26: [12, 35], 27: [13, 34], 28: [15, 32], 29: [17, 30] }); // 턱선 넓고 각짐
  if (eth === "w") Object.assign(face, { 27: [14, 33], 28: [15, 32], 29: [18, 29] }); // 턱 끝 좁고 뾰족
  for (const y in face) {
    const [a, b] = face[y];
    row(+y, a, b, P.skin);
    for (let x = b - 3; x <= b; x++) px(x, +y, P.skinS); // 오른쪽 그늘
    px(a + 1, +y, skinH);
    px(a - 1, +y, K);
    px(b + 1, +y, K);
  }
  row(31, 20, 27, K);
  px(18, 30, K);
  px(29, 30, K);
  px(16, 29, K);
  px(31, 29, K);
  // 볼 (살짝 붉게)
  for (const [x, y] of [
    [15, 25],
    [16, 25],
    [31, 25],
    [32, 25],
  ])
    px(x, y, x > 24 ? avMix(P.skinS, "#e0786a", 0.2) : cheek);

  // --- 귀 (안쪽 그늘)
  for (const [e, o, inn] of [
    [11, 10, 12],
    [36, 37, 36],
  ]) {
    for (let y = 18; y <= 25; y++) {
      px(e, y, e < 24 ? P.skin : P.skinS);
      px(o, y, K);
    }
    for (let y = 20; y <= 23; y++) px(inn === 12 ? 11 : 36, y, skinD);
    px(e, 17, K);
    px(e, 26, K);
  }

  // --- 머리카락 (모자 밑, 구레나룻·뒷머리)
  const hair = (x, y) => px(x, y, y >= 19 ? P.side : P.hair);
  const hairS = avShade(P.hair, -0.25);
  const H = look.hair;
  const burns = H === 1 || eth === "b" ? 17 : 20;
  const coil = avShade(P.hair, 0.22); // 곱슬 결 (흑인 머리)
  for (let y = 16; y <= burns; y++) {
    hair(12, y);
    hair(13, y);
    hair(34, y);
    hair(35, y);
    if (eth === "b" && y % 2) {
      px(12, y, coil);
      px(35, y, coil);
    }
  }
  if (H === 2 && eth === "b") {
    // 드레드락: 굵은 가닥이 어깨까지, 가닥 사이 그늘
    for (let y = 15; y <= 32; y++) {
      for (const x of [8, 9, 10, 11, 36, 37, 38, 39]) if (y > 16 || x === 10 || x === 37) px(x, y, x % 2 ? P.hair : (y + x) % 3 ? coil : hairS);
      px(7, y, K);
      px(40, y, K);
    }
    for (const x of [7, 9, 11, 36, 38, 40]) px(x, 33, K);
  } else if (H === 2) {
    // 장발: 귀 덮고 어깨까지
    for (let y = 15; y <= 33; y++) {
      for (const x of [8, 9, 10, 11, 36, 37, 38, 39]) if (y > 16 || x === 10 || x === 37) hair(x, y);
      px(7, y, K);
      px(40, y, K);
    }
    for (let y = 18; y <= 33; y += 3) {
      px(9, y, hairS);
      px(38, y, hairS);
    }
  }
  if (H === 3 && eth === "b")
    // 짧은 아프로: 모자 옆으로 부풀어 나온 곱슬
    for (let y = 11; y <= 22; y++)
      for (const x of [9, 10, 11, 36, 37, 38]) if ((x !== 9 && x !== 38) || (y > 12 && y < 21)) px(x, y, (x + y) % 2 ? P.hair : coil);
  if (H === 3 && eth !== "b")
    for (const [x, y] of [
      [10, 15],
      [11, 14],
      [9, 16],
      [10, 17],
      [11, 18],
      [36, 14],
      [37, 15],
      [38, 16],
      [37, 17],
      [36, 18],
      [12, 15],
      [35, 15],
    ])
      hair(x, y);
  if (H === 4)
    for (const [x, y] of [
      [12, 26],
      [12, 27],
      [11, 27],
      [12, 28],
      [13, 29],
      [35, 26],
      [35, 27],
      [36, 27],
      [35, 28],
      [34, 29],
      [11, 25],
      [36, 25],
    ])
      hair(x, y);

  // --- 모자 (박음질·위 단추·빛·마크·챙 그늘). 정장이면 모자 대신 윗머리
  if (u.suit) avBustTopHair(px, P, H);
  else {
    const cH = avShade(u.c, 0.2);
    const cS = avShade(u.c, -0.2);
    const capRows = { 3: [19, 28], 4: [16, 31], 5: [14, 33], 6: [13, 34] };
    for (let y = 7; y <= 14; y++) capRows[y] = [12, 35];
    for (const y in capRows) {
      const [a, b] = capRows[y];
      row(+y, a, b, u.c);
      for (let x = b - 4; x <= b; x++) px(x, +y, cS);
      px(a - 1, +y, K);
      px(b + 1, +y, K);
    }
    row(2, 19, 28, K);
    px(23, 2, u.t);
    px(24, 2, u.t); // 위 단추
    for (let y = 4; y <= 14; y++) px(23, y, cS); // 가운데 박음질
    for (const [x, y] of [
      [17, 4],
      [15, 5],
      [14, 6],
      [13, 7],
      [13, 8],
      [13, 9],
    ])
      px(x, y, cH); // 빛
    // 마크: 실제 구단 모자 이니셜 (u.m, v1.15.4). 없으면 (아마추어 등) 포인트색 네모
    if (u.m) avCapMark(px, u.m, u.mc || u.t, cS, 23.5, 6);
    else {
      for (let y = 7; y <= 11; y++) for (let x = 21; x <= 26; x++) px(x, y, u.t);
      for (const [x, y] of [
        [21, 7],
        [26, 7],
        [21, 11],
        [26, 11],
      ])
        px(x, y, u.c);
      row(12, 22, 26, avMix(u.t, u.c, 0.6));
    }
    // 챙
    const br = avShade(u.c, -0.35);
    row(15, 10, 37, br);
    row(16, 9, 38, br);
    row(15, 14, 33, avShade(u.c, -0.1));
    px(9, 15, K);
    px(38, 15, K);
    px(8, 16, K);
    px(39, 16, K);
    row(17, 9, 38, K);
    row(18, 14, 33, skinD); // 챙 그늘
    row(19, 14, 33, P.skinS);
  }

  // --- 수염 (외국인만, 입보다 먼저)
  const bt = P.st.beard;
  const kind = look.beard;
  const jaw = [];
  for (const y in face) if (+y >= 25) for (let x = face[y][0]; x <= face[y][1]; x++) jaw.push([x, +y]);
  if (bt === 1) for (const [x, y] of jaw) if ((x + y) % 2 === 0 && y >= 26) px(x, y, P.stub);
  if (bt === 2) {
    if (kind === 1 || kind === 3)
      for (const [x, y] of jaw) if (y >= 26) px(x, y, kind === 3 ? ((x + y) % 3 ? P.beard : avShade(P.beard, -0.2)) : (x + y) % 2 ? P.stub : P.beard);
    if (kind === 2)
      for (const [x, y] of [
        [21, 30],
        [22, 30],
        [23, 30],
        [24, 30],
        [25, 30],
        [26, 30],
        [22, 31],
        [23, 31],
        [24, 31],
        [25, 31],
        [23, 32],
        [24, 32],
      ])
        px(x, y, P.beard);
    if (kind >= 2) row(26, 20, 27, P.beard);
    if (kind === 4) {
      px(19, 27, P.beard);
      px(28, 27, P.beard);
    }
  }

  // --- 눈썹·눈
  const W = "#f4f4f4";
  const IR = AV_IRIS[look.ic || 0] || AV_IRIS[0];
  const E = look.eye;
  const L = P.skinS;
  const brow = (x0, x1, y, thick) => {
    row(y, x0, x1, P.brow);
    if (thick) row(y + 1, x0 + 1, x1 - 1, P.brow);
  };
  if (E === 2) {
    // 날카로운: 눈썹 치켜 올림
    for (let i = 0; i < 5; i++) {
      px(15 + i, 21 - Math.floor(i / 2), P.brow);
      px(32 - i, 21 - Math.floor(i / 2), P.brow);
    }
  } else brow(15, 20, E === 3 ? 20 : 19, E === 0 || E === 1 || eth === "b" || eth === "l");
  if (E !== 2) brow(27, 32, E === 3 ? 20 : 19, E === 0 || E === 1 || eth === "b" || eth === "l");
  if ((eth === "w" || eth === "l") && E !== 3) {
    // 눈두덩 그늘 (눈이 깊어 보임)
    row(20, 16, 19, skinD);
    row(20, 28, 31, skinD);
  }
  const eye = (x0, mirror) => {
    // x0: 눈 왼쪽 끝. mirror 오른쪽 눈
    const X = (i) => (mirror ? x0 + 4 - i : x0 + i);
    if (asian) {
      // 동양인 눈 (v1.15.4): 눈꼬리(i=0)가 살짝 올라가고 앞트임 쪽(i=4)이 낮음. 흰자·홍채·눈동자 빛까지
      const WS = avMix(W, P.skinS, 0.25); // 그늘진 흰자
      const HL = "#e9e4de";
      if (E === 0 || E === 1) {
        if (E === 1) for (let i = 0; i < 5; i++) px(X(i), 20, L); // 쌍꺼풀 선
        for (let i = 0; i < 4; i++) px(X(i), 21, K);
        px(X(4), 22, K);
        px(X(0), 22, K);
        px(X(1), 22, IR);
        px(X(2), 22, K);
        px(X(3), 22, WS);
        px(X(1), 22, HL); // 눈동자 빛
        px(X(1), 23, L);
        px(X(2), 23, E === 1 ? IR : L);
        px(X(3), 23, L);
        if (E === 1) px(X(3), 22, W);
      } else if (E === 2) {
        // 날카로운: 눈꼬리 길게 치켜 올라감
        px(X(0), 20, K);
        for (let i = 1; i < 4; i++) px(X(i), 21, K);
        px(X(4), 22, K);
        px(X(1), 22, K);
        px(X(2), 22, IR);
        px(X(3), 22, WS);
        for (let i = 1; i < 4; i++) px(X(i), 23, L);
      } else if (E === 3) {
        // 졸린: 눈꺼풀이 덮어 홍채 아래쪽만
        for (let i = 0; i < 5; i++) px(X(i), 21, L);
        for (let i = 0; i < 5; i++) px(X(i), 22, K);
        px(X(2), 23, IR);
        px(X(1), 23, L);
        px(X(3), 23, L);
      } else {
        // 작은 눈: 홍채 한 점
        for (let i = 1; i < 4; i++) px(X(i), 22, K);
        px(X(2), 23, IR);
        px(X(0), 22, L);
        px(X(4), 23, L);
      }
    } else {
      // 외국인: 흰자 + 홍채
      for (let i = 0; i < 5; i++) px(X(i), 21 + (E === 3 ? 1 : 0), E === 2 ? P.brow : K);
      if (eth === "w") px(X(0), 22 + (E === 3 ? 1 : 0), K); // 바깥 눈꼬리
      const top = E === 3 ? 23 : 22;
      const h = E === 1 ? 3 : E === 4 ? 1 : 2;
      for (let y = top; y < top + h; y++) {
        px(X(0), y, W);
        px(X(1), y, IR);
        px(X(2), y, K);
        px(X(3), y, IR);
        px(X(4), y, W);
      }
      px(X(1), top, W);
      for (let i = 1; i < 4; i++) px(X(i), top + h, L);
    }
  };
  eye(15, false);
  eye(28, true);
  if (P.st.wrinkle) {
    for (const [x, y] of [
      [13, 22],
      [13, 24],
      [34, 22],
      [34, 24],
      [19, 27],
      [28, 27],
    ])
      px(x, y, skinD);
  }

  // --- 코 (콧대 빛·그늘, 콧망울). 출신마다 콧대 높이·콧볼 넓이 다름 (v1.15.4)
  if (eth === "w" || eth === "l") {
    // 콧대 높고 길게: 오른쪽 그늘 + 왼쪽 빛 줄, 코끝 빛, 코 밑 그늘
    for (let y = 21; y <= 25; y++) {
      px(25, y, P.skinS);
      px(24, y, skinH);
    }
    px(25, 26, skinD);
    row(26, 23, 24, skinH);
    px(22, 26, skinD);
    px(26, 26, skinD);
    row(27, 23, 25, skinD);
    if (eth === "w") px(25, 20, P.skinS);
  } else if (eth === "b") {
    // 콧대 짧고 콧볼 넓게
    for (let y = 23; y <= 25; y++) px(24, y, P.skinS);
    px(23, 24, skinH);
    px(21, 25, P.skinS);
    px(27, 25, P.skinS);
    px(20, 26, P.skinS);
    px(21, 26, skinD);
    px(22, 26, avShade(skinD, -0.2));
    row(26, 23, 25, skinH);
    px(26, 26, avShade(skinD, -0.2));
    px(27, 26, skinD);
    px(28, 26, P.skinS);
    row(27, 22, 26, P.skinS);
  } else {
    // 동양인: 콧대 낮고 코끝 둥글게
    for (let y = 23; y <= 25; y++) px(25, y, P.skinS);
    px(24, 24, skinH);
    px(24, 25, skinH);
    px(22, 26, P.skinS);
    px(23, 26, avShade(skinD, -0.1));
    px(24, 26, skinH);
    px(25, 26, avShade(skinD, -0.1));
    px(26, 26, P.skinS);
    row(27, 23, 25, P.skinS);
  }

  // --- 입 (입술 색·그늘)
  const M = eth === "b" ? "#3a1c16" : "#8a4b3a";
  const lip = eth === "b" ? avMix(P.skinS, "#6a2e2a", 0.35) : eth === "w" ? avMix(P.skin, "#c0706a", 0.35) : avMix(P.skin, "#b5544a", 0.45);
  if (eth === "b") {
    // 도톰한 입술: 윗입술 한 줄 더, 아랫입술 한 줄 더
    row(27, 21, 26, avShade(lip, -0.15));
    row(look.mouth === 0 ? 30 : 31, 22, 25, lip);
  }
  if (look.mouth === 0) {
    row(28, 21, 26, M);
    row(29, 22, 25, lip);
  } else if (look.mouth === 1) {
    row(29, 21, 26, M);
    px(20, 28, M);
    px(27, 28, M);
    row(30, 22, 25, lip);
  } else {
    row(28, 20, 27, M);
    row(29, 21, 26, W);
    px(20, 29, M);
    px(27, 29, M);
    row(30, 21, 26, M);
    px(24, 29, "#dcdcdc");
  }
}

// ---------------------------------------------
// 2. 전신 (16x26). 글자 한 칸 = 한 점
// K 테두리 C 모자 c 챙 T 포인트색 S 피부 s 피부 그늘 H 머리 E 눈 Z 수염(없으면 피부 그늘)
// J 상의 j 상의 그늘 P 바지 p 바지 그늘 O 신발 B 배트 G 장갑·글러브 W 공
// ---------------------------------------------
const AV_POSE = {
  bat: [
    "...........KBK..",
    "..........KBBK..",
    "....KKKK..KBK...",
    "...KCCCCK.KBK...",
    "...KCCTCCKKBK...",
    "..KccccccKKBK...",
    "...KHSESSKGG....",
    "...KSSSSsKGGK...",
    "....KZZsKJJK....",
    "..KKJJJJJJJK....",
    ".KJJJJTJJJK.....",
    ".KJjJJTJJjK.....",
    ".KJjJJTJJjK.....",
    "..KKJJTJJK......",
    "....KTTTTK......",
    "....KPPPPK......",
    "...KPPpPPPK.....",
    "...KPPKKPPK.....",
    "..KPPK..KPPK....",
    "..KPpK..KPpK....",
    ".KPPK....KPPK...",
    ".KPpK....KPpK...",
    ".KTTK....KTTK...",
    ".KTTK....KTTK...",
    "KOOOK...KOOOOK..",
    "KKKKK...KKKKKK..",
  ],
  swing: [
    "................",
    "................",
    "....KKKK........",
    "...KCCCCK.......",
    "..KCCTCCCK......",
    "..KcccccccK.....",
    "...KSSESHK......",
    "...KsSSSSK......",
    "....KsZZK.......",
    "KKKKKGGJJJK.....",
    "BBBBBGGJJJJK....",
    "KKKKKJJTJJJK....",
    "....KJJTJJjK....",
    "....KJJTJJK.....",
    "....KTTTTK......",
    "....KPPPPK......",
    "...KPPpPPPK.....",
    "...KPPKKPPK.....",
    "..KPPK..KPPK....",
    "..KPpK...KPPK...",
    ".KPPK.....KPPK..",
    ".KPpK.....KPpK..",
    ".KTTK.....KTTK..",
    ".KTTK.....KTTK..",
    "KOOOK.....KOOOK.",
    "KKKKK.....KKKKK.",
  ],
  set: [
    "................",
    "................",
    "....KKKK........",
    "...KCCCCK.......",
    "...KCCTCCK......",
    "..KccccccK......",
    "...KHSESSK......",
    "...KSSSSsK......",
    "....KZZsK.......",
    "..KKJJJJJJKK....",
    ".KJJJGGGJJJJK...",
    ".KJjKGGGKJJjK...",
    ".KJjJGGGJJJjK...",
    ".KSKJJJJJJKSK...",
    "..K.KTTTTK.K....",
    "....KPPPPK......",
    "...KPPpPPPK.....",
    "...KPPKKPPK.....",
    "...KPPK.KPPK....",
    "...KPpK.KPpK....",
    "...KPPK.KPPK....",
    "...KPpK.KPpK....",
    "...KTTK.KTTK....",
    "...KTTK.KTTK....",
    "..KOOOK.KOOOK...",
    "..KKKKK.KKKKK...",
  ],
  throw: [
    "...........KWK..",
    "..........KSSK..",
    "....KKKK..KJK...",
    "...KCCCCK.KJK...",
    "...KCCTCCKKJK...",
    "..KccccccKJJK...",
    "...KHSESSKJK....",
    "...KSSSSsKK.....",
    "....KZZsK.......",
    "..KKJJJJJJK.....",
    "KGGJJJTJJJK.....",
    "KGGKJJTJJjK.....",
    ".KK.KJTJJjK.....",
    "....KJJJJK......",
    "....KTTTTK......",
    "....KPPPPPK.....",
    "...KPPpKPPPK....",
    "..KPPK..KPPPK...",
    ".KPPK....KPPK...",
    ".KPpK.....KPPK..",
    "KPPK......KPpK..",
    "KPpK.......KPK..",
    "KTTK.......KTK..",
    "KTTK.......KTTK.",
    "OOOK......KOOOOK",
    "KKKK......KKKKKK",
  ],
  // v2.2 중계 시점용 뒷모습 (투수 등 + 등번호 자리). 다리는 set·throw 와 같음
  back: [
    "................",
    "................",
    "....KKKKK.......",
    "...KCCCCCK......",
    "...KCCCCCK......",
    "...KcCCCcK......",
    "...KHHHHHK......",
    "....KSSSK.......",
    "..KKJJJJJKK.....",
    ".KJJJJJJJJJK....",
    ".KJjJTTTJjJK....",
    ".KJjJJJTJjJK....",
    ".KJjJTTTJjJK....",
    ".KSKJTJJJKSK....",
    "..K.KTTTTK.K....",
    "....KPPPPK......",
    "...KPPpPPPK.....",
    "...KPPKKPPK.....",
    "...KPPK.KPPK....",
    "...KPpK.KPpK....",
    "...KPPK.KPPK....",
    "...KPpK.KPpK....",
    "...KTTK.KTTK....",
    "...KTTK.KTTK....",
    "..KOOOK.KOOOK...",
    "..KKKKK.KKKKK...",
  ],
  backthrow: [
    "...........KWK..",
    "..........KSSK..",
    "....KKKKK.KJK...",
    "...KCCCCCKKJK...",
    "...KCCCCCKJJK...",
    "...KcCCCcKJK....",
    "...KHHHHHKK.....",
    "....KSSSK.......",
    "..KKJJJJJK......",
    "KGGJJJJJJJK.....",
    "KGGKJTTTJjK.....",
    ".KK.KJJTJjK.....",
    "....KJTTTJK.....",
    "....KJJJJK......",
    "....KTTTTK......",
    "....KPPPPPK.....",
    "...KPPpKPPPK....",
    "..KPPK..KPPPK...",
    ".KPPK....KPPK...",
    ".KPpK.....KPPK..",
    "KPPK......KPpK..",
    "KPpK.......KPK..",
    "KTTK.......KTK..",
    "KTTK.......KTTK.",
    "OOOK......KOOOOK",
    "KKKK......KKKKKK",
  ],
  // v2.2 중계 시점 포수 (앞모습, 앉음, 마스크·프로텍터·미트)
  crouch: [
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    ".....KKKKK......",
    "....KCCCCCK.....",
    "....KKSKSKK.....",
    "....KSKSKSK.....",
    ".....KKKKK......",
    "...KKcccccKK....",
    "..KJKcccccKJK...",
    ".KSJKcccccKJGGK.",
    ".KK.KcccccKKGGGK",
    "....KTTTTTK.KKK.",
    "...KPPPPPPPK....",
    "..KPPpKKKpPPK...",
    "..KccK...KccK...",
    "..KccK...KccK...",
    ".KOOOK...KOOOK..",
    ".KKKKK...KKKKK..",
  ],
  // v2.2 중계 시점 구심 (앞모습, 마스크, 무릎 짚고 숙임)
  ump: [
    "................",
    "................",
    "................",
    "................",
    ".....KKKKK......",
    "....KCCCCCK.....",
    "....KKSKSKK.....",
    "....KSKSKSK.....",
    ".....KKKKK......",
    "...KKJJJJJKK....",
    "..KJJJJJJJJJK...",
    "..KJjJJJJJjJK...",
    "..KJjJJJJJjJK...",
    "..KJjJJJJJjJK...",
    "..KSKJJJJJKSK...",
    "...K.KTTTK.K....",
    "....KPPPPPK.....",
    "...KPPpKpPPK....",
    "..KPPK...KPPK...",
    "..KPpK...KpPK...",
    "..KPPK...KPPK...",
    "..KPPK...KPPK...",
    "..KPPK...KPPK...",
    "..KTTK...KTTK...",
    ".KOOOK...KOOOK..",
    ".KKKKK...KKKKK..",
  ],
  cheer: [
    ".KK.........KK..",
    ".KSK.......KSK..",
    ".KJK.KKKK..KJK..",
    ".KJKKCCCCK.KJK..",
    "..KJKCTCCCKJK...",
    "..KJcccccccJK...",
    "...KKHSESSKK....",
    "....KSSSSsK.....",
    ".....KZZsK......",
    "....KJJJJJK.....",
    "...KJJJTJJJK....",
    "...KJjJTJJjK....",
    "...KJjJTJJjK....",
    "....KJJTJJK.....",
    "....KTTTTTK.....",
    "....KPPPPPK.....",
    "...KPPpKPPPK....",
    "...KPPK.KPPK....",
    "...KPPK.KPPK....",
    "...KPpK.KPpK....",
    "...KPPK.KPPK....",
    "...KPpK.KPpK....",
    "...KTTK.KTTK....",
    "...KTTK.KTTK....",
    "..KOOOK.KOOOK...",
    "..KKKKK.KKKKK...",
  ],
  // v1.15.4 비디오 판독 리플레이용 (manager-replay.js): 달리기 두 동작, 슬라이딩, 1루수 뻗기, 태그, 세이프 신호
  run1: [
    "................",
    "................",
    "................",
    ".....KKKK.......",
    "....KCCCCK......",
    "....KCCTCCK.....",
    "...KccccccccK...",
    "....KHSESSK.....",
    "....KSSSSsK.....",
    ".....KZZsK......",
    "...KKJJJJJK.....",
    "..KSJJJTJJJK....",
    ".KSKJJJTJJJKSK..",
    "....KJJTJJKKSK..",
    "....KJJTJJK.KK..",
    "....KTTTTTK.....",
    "....KPPPPPPK....",
    "...KPPpKKPPPK...",
    "..KPPK...KPPPK..",
    ".KPPK.....KPPK..",
    "KPpK.......KPK..",
    "KPK........KTK..",
    "KTK........KTTK.",
    "KTTK.......KOOOK",
    "KOOOK......KKKKK",
    "KKKKK...........",
  ],
  run2: [
    "................",
    "................",
    "................",
    "................",
    ".....KKKK.......",
    "....KCCCCK......",
    "....KCCTCCK.....",
    "...KccccccccK...",
    "....KHSESSK.....",
    "....KSSSSsK.....",
    ".....KZZsK......",
    "...KKJJJJJK.....",
    "..KJJJJTJJJK....",
    "..KSKJJTJJKSK...",
    "..KSKJJTJJKSK...",
    "....KTTTTTK.....",
    "....KPPPPPK.....",
    "....KPPpPPK.....",
    "....KPPKPPK.....",
    "...KPPK.KPPK....",
    "...KPpK..KPPK...",
    "..KPPK....KPK...",
    "..KPpK...KTTK...",
    "..KTTK..KOOOK...",
    ".KOOOK..KKKKK...",
    ".KKKKK..........",
  ],
  slide: [
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "..KKKK..........",
    ".KCCTCK.........",
    "KccccccK........",
    ".KHSESK.........",
    "..KSSsK.........",
    "..KJJJJK..KK....",
    ".KJJTJJJKKSSK...",
    "KJJJTJJPPPPPKK..",
    "KJJTTTPPPPPpPPKK",
    ".KKKKPPPKKKKTTOK",
    ".....KKK....KKKK",
    "................",
  ],
  reach: [
    "................",
    "................",
    "................",
    "................",
    "...KKKK.........",
    "..KCCCCK........",
    "..KCCTCCK.......",
    ".KccccccccK.....",
    "..KHSESSK.......",
    "..KSSSSsK.......",
    "...KZZsKKKKKKK..",
    ".KKJJJJJJJJJGGK.",
    "KJJJJTJJJKKKGGGK",
    "KJjJJTJJjK..KGGK",
    ".KJJJTJJK....KK.",
    "..KTTTTTK.......",
    "..KPPPPPPK......",
    ".KPPpKKPPPK.....",
    ".KPPK..KPPPK....",
    "KPPK....KPPPK...",
    "KPpK.....KPPPK..",
    "KPPK......KPPK..",
    "KPpK.......KPPK.",
    "KTTK.......KTTK.",
    "KOOOK......KOOOK",
    "KKKKK......KKKKK",
  ],
  tag: [
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "....KKKK........",
    "...KCCCCK.......",
    "...KCCTCCK......",
    "..KcccccccK.....",
    "...KHSESSK......",
    "...KSSSSsK......",
    "....KZZsK.......",
    "..KKJJJJJJK.....",
    ".KJJJJTJJJJKK...",
    ".KJjJJTJJjJJKK..",
    "..KJJJTJJK.KJJK.",
    "..KTTTTTK...KGGK",
    ".KPPPPPPPK..KGGK",
    "KPPpKKKPPPK..KK.",
    "KPPK...KPPK.....",
    "KPpK....KPPK....",
    "KTTK....KPpK....",
    "KTTK....KTTK....",
    "KOOOK...KTTK....",
    "KKKKK..KOOOOK...",
  ],
  safe: [
    "................",
    "................",
    "....KKKK........",
    "...KCCCCK.......",
    "...KCCTCCK......",
    "..KccccccK......",
    "...KHSESSK......",
    "...KSSSSsK......",
    "....KZZsK.......",
    "KKKKJJJJJJKKKKK.",
    "SJJJJJTJJJJJJJS.",
    "KKKKJJTJJJKKKKK.",
    "...KJJTJJjK.....",
    "....KJJTJK......",
    "....KTTTTK......",
    "....KPPPPK......",
    "...KPPpPPPK.....",
    "...KPPKKPPK.....",
    "...KPPK.KPPK....",
    "...KPpK.KPpK....",
    "...KPPK.KPPK....",
    "...KPpK.KPpK....",
    "...KTTK.KTTK....",
    "...KTTK.KTTK....",
    "..KOOOK.KOOOK...",
    "..KKKKK.KKKKK...",
  ],
};

// 전신 그리기 (아무 칸 판에나). set(x, y, 색) / rot: 옆으로 눕힘 (헹가래)
function avSpriteDraw(set, ox, oy, look, age, uni, pose, flip, rot) {
  const rows = AV_POSE[pose] || AV_POSE.bat;
  const P = avPal(look, age);
  const u = uni || UNI_POOL[0];
  const pitch = pose === "set" || pose === "throw" || pose === "back" || pose === "backthrow" || pose === "crouch";
  const col = {
    K: AV_INK,
    C: u.c,
    c: avShade(u.c, -0.3),
    T: u.t,
    S: P.skin,
    s: P.skinS,
    H: P.side,
    E: AV_INK,
    Z: P.st.beard === 2 ? P.beard : P.st.beard === 1 ? P.stub : P.skinS,
    J: u.j,
    j: avShade(u.j, -0.22),
    P: "#e9e9ef",
    p: "#b9bccb",
    O: "#111111",
    B: "#c99a5b",
    G: pitch ? "#8b5a2b" : u.t,
    W: "#ffffff",
  };
  rows.forEach((line, y) => {
    for (let x = 0; x < 16; x++) {
      const ch = line[x] || ".";
      if (ch === ".") continue;
      const fx = flip ? 15 - x : x;
      if (rot) set(ox + y, oy + 15 - fx, col[ch]);
      else set(ox + fx, oy + y, col[ch]);
    }
  });
}

// 전신 한 장 (v1.15c: 16x26 을 Scale2x 로 32x52 로 늘려서 계단 진 모서리를 부드럽게)
function avSprite(canvas, look, age, uni, pose, flip) {
  const src = Array.from({ length: 26 }, () => Array(16).fill(""));
  avSpriteDraw(
    (x, y, c) => {
      if (src[y] && x >= 0 && x < 16) src[y][x] = c || "";
    },
    0,
    0,
    look,
    age,
    uni,
    pose,
    flip,
  );
  const g = avCtx(canvas, 32, 52);
  if (!g) return;
  const at = (x, y) => (y >= 0 && y < 26 && x >= 0 && x < 16 ? src[y][x] : "");
  for (let y = 0; y < 26; y++)
    for (let x = 0; x < 16; x++) {
      const P = src[y][x];
      if (!P) continue;
      const A = at(x, y - 1);
      const B = at(x + 1, y);
      const C = at(x - 1, y);
      const D = at(x, y + 1);
      // EPX: 이웃 둘이 같은 색이면 그 모서리를 그 색으로 (빈칸이면 깎음 → 둥글게)
      const e1 = C === A && C !== D && A !== B ? A : P;
      const e2 = A === B && A !== C && B !== D ? B : P;
      const e3 = D === C && D !== B && C !== A ? C : P;
      const e4 = B === D && B !== A && D !== C ? D : P;
      g.px(x * 2, y * 2, e1 || null);
      g.px(x * 2 + 1, y * 2, e2 || null);
      g.px(x * 2, y * 2 + 1, e3 || null);
      g.px(x * 2 + 1, y * 2 + 1, e4 || null);
    }
}

// 선수 화면 머리글 등에 넣는 캔버스 글. 그린 뒤 avPaint(root) 로 칠함
const avCanvasHtml = (cls, size) => `<canvas class="av ${cls || ""}" width="${size || 96}" height="${size || 96}" aria-hidden="true"></canvas>`;

function avPaintPlayer(canvas, player) {
  if (!canvas || !player) return;
  avBust(canvas, avLook(player), player.age, avPlayerUni(player), { team: player.team || player.school, league: player.league });
}

// 이미지 주소로 (표·목록에 여러 개 넣을 때). 같은 얼굴·나이·팀이면 다시 안 그림
const avUrlCache = new Map();
function avBustUrl(look, age, uni, size) {
  const key = `${JSON.stringify(look)}|${age}|${uni.c}${uni.j}${uni.t}|${size || 48}`;
  if (avUrlCache.has(key)) return avUrlCache.get(key);
  let url = "";
  try {
    const c = document.createElement("canvas");
    c.width = c.height = size || 48;
    avBust(c, look, age, uni);
    url = c.toDataURL();
  } catch {
    url = "";
  }
  if (avUrlCache.size > 600) avUrlCache.clear();
  avUrlCache.set(key, url);
  return url;
}
const avImg = (look, age, uni, cls, size) => {
  const url = avBustUrl(look, age, uni, size);
  return url ? `<img class="av-img${cls ? ` ${cls}` : ""}" src="${url}" alt="">` : "";
};

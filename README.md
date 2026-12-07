# 야구선수 키우기

야구선수 한 명을 고교부터 은퇴까지 키우는 웹 게임. 빌드 없이 `index.html`만 열면 돌아감.
저장은 브라우저 localStorage.

v1.01 부터 감독 모드가 있음. 구단을 맡아 라인업을 짜고 한 시즌씩 이끄는 모드. 선수 모드와 저장이 따로임 (아래 '감독 모드' 참고).

v1.03 에서 화면을 새로 꾸밈 (밤 경기장 느낌 남색 + 금색). 색은 전부 `css/style.css` 맨 위 '0. 테마 색'의 변수(`--gold`, `--panel` 같은 것)로 모아 둠. 색을 바꾸고 싶으면 거기 값만 고치면 화면 전체가 같이 바뀜. 글꼴은 Pretendard (index.html에서 불러옴, 인터넷이 안 되면 기본 글꼴로 나옴). 커뮤니티 게시판, 뉴스 기사처럼 게임 속 사이트 화면은 일부러 밝은 색 그대로 둠.

## 폴더 구조

파일 하나 = 주제 하나. 뭘 고치고 싶은지 정해지면 아래 표에서 파일을 찾으면 됨.

```
index.html          화면 뼈대 + 스크립트 읽는 순서
css/style.css       화면 꾸밈 전부 (맨 위에 구역 목차, 0번이 테마 색)
js/
  core/util.js      랜덤·숫자·저장 같은 공통 함수. 제일 먼저 읽힘

  data/             고정 데이터. 숫자·이름만 있고 계산하는 코드는 없음
    basics.js       능력치 이름, 포지션, 플레이 스타일, 시작 연도·물가
    schools.js      고등학교·대학교 야구부, 권역, 아마추어 대회
    leagues.js      리그 수준·경기 수, 팀, 지구 편성, 우승 이름, 팬덤 크기
    managers.js     감독 이름·스타일, 역대 감독, 새 감독 후보
    manager-data.js 감독 모드 고정 데이터 (규정 숫자, 구단 정보, 선수 이름, 기사·댓글 문구)
    real-players.js 실제 선수 (2026 기준 KBO·NPB·MLB)·해설위원·캐스터. 구단별 "이름/자리/태어난 해/능력" 한 줄. 틀리면 여기만 고치면 됨
    uniforms.js     도트 캐릭터 색: 팀 유니폼(TEAM_UNI, 로고 없이 색·줄무늬만), 피부·머리색, 생김새 고르는 칸 목록 (v1.15)
    economy.js      최저연봉·계약금, 쇼핑 목록
    events.js       국가대표 대회, 인터뷰·사생활 이벤트, 별명 규칙
    text.js         기사 제목, 팬 댓글 기본 묶음

  core/             시즌을 돌리는 규칙 (화면 없음)
    real.js         실제 선수 읽기 (realList, realName). 나이 차면 은퇴(realActive)하고 그 자리는 가상 이름이 채움
    sim.js          타석·투구를 굴려서 시즌 기록을 만드는 시뮬레이션
    player.js       선수 만들기, OVR 계산, 예전 저장 데이터 채우기
    growth.js       성장유형 (비공개)
    traits.js       숨은 특성: 늦깎이·해외 체질·계절 체질 (비공개)
    money.js        연봉, 계약, FA 제안 금액, 돈 들어오기
    rules.js        실제 규정: KBO FA 등록일수, 포스팅, MLB 서비스타임
    draft.js        신인 드래프트, 대학 진학
    choices.js      선택지(메일) 대기열. 메일 상한도 여기
    career.js       시즌 하나 진행하는 본체 + 커리어 이동 + 은퇴
    standings.js    팀 순위, 포스트시즌 진출, 우승 판정, 월별 순위
    postseason.js   포스트시즌 기록
    splits.js       월별 성적
    awards.js       시상식 (MVP·골든글러브 등), 올스타
    achievements.js 업적 도감
    hof.js          명예의 전당 투표

  media/            기사·댓글·중계 (성적을 글로 바꾸는 쪽)
    feed.js         기사 제목, 커뮤니티 댓글 만들기
    news.js         뉴스 탭, 기사 본문, 성적별 댓글 묶음
    broadcast.js    트래킹 데이터, 신기록, 텍스트 중계
    press.js        기자회견
    saber.js        세이버 지표, 스카우트 리포트
    almanac.js      기록 연감 탭
    mail.js         메일함 + 메일 탭

  systems/          콘텐츠 (한 파일 = 한 기능)
    national.js     국가대표 (대회, 기록, 대표팀 은퇴)
    military.js     병역 (상무·사회복무·메달 특례)
    rival.js        동갑내기 라이벌
    nickname.js     별명
    life.js         팬 여론(fame), 인터뷰·사생활 이벤트
    franchise.js    프랜차이즈 스타, 영구결번
    position.js     포지션 변경
    cups.js         고교 주말리그·전국대회, 대학 대회
    clutch.js       결정적 순간
    boxscore.js     수싸움 + 결정적 순간 박스스코어
    shop.js         쇼핑, 전담 스태프 계약
    minors.js       고졸 MLB 직행, 마이너리그
    manager.js      감독 면담, 감독 교체
    historic.js     역사적 시즌
    trade.js        강제 트레이드
    fa.js           FA 협상 테이블 (팀 사정, 더 기다리기, 직접 협상)
    late-career.js  커리어 말년 (은퇴 조건, 입단 테스트)
    nemesis.js      숙적
    agent.js        FA 에이전트
    dilemma.js      딜레마 선택지
    body.js         몸의 이야기, 코치 새 구종
    locker.js       팀 동료와 라커룸
    living.js       살아 있는 세계 (옛 선수가 감독으로)
    era.js          시대 변화, 신생구단
    ceremony.js     마일스톤 세레머니, 기념구 앨범
    cards.js        서포트 카드 덱
    fanfare.js      등번호, 응원가
    fandom.js       팀별 팬심
    meme.js         밈
    sns.js          SNS·인터뷰 논란 대응
    contract.js     계약 조항·역할 약속·에이전트 성향·연봉조정 청문회
    clubhouse.js    라커룸 그룹 + 감독이 보는 점수
    analysis.js     분석실 (코스별 히트맵·구종 약점)
    gala.js         연말 시상식 수상 소감
    injury.js       부상 (부위·IL·재활 단계·재발·가을야구 진통제)
    roster.js       1군·2군 오르내리기
    slump.js        슬럼프 면담
    streak.js       연속 기록 + 루틴·징크스
    matchup.js      상대 전적 + 천적·킬러
    extension.js    비FA 다년계약·연장 계약
    compensation.js FA 보상선수
    amateur.js      고교·대학 이벤트 (혹사·최저학력제·전학·하이라이트 영상·동기 라이벌)
    phases.js       프로 시즌 4구간 (캠프·전반기·후반기·가을야구)
    duel.js         숙적 투수 맞대결 서사 (시즌별 상대 전적 표, 큰 경기 맞대결 이벤트)
    endorse.js      광고(CF) 계약, 품위 조항, 에이전트 사고

  flow.js           콘텐츠들을 시즌 흐름에 꽂는 곳

  manager/          감독 모드 규칙 (화면 없음). 선수 모드 코드는 sim.js 같은 공통 함수만 빌려 씀
    roster.js       선수·구단 만들기, 1군 등록과 말소, 코치 추천 라인업
    team-sim.js     팀 시뮬레이션: 선수별 한 달 기록 → 팀 승률 → 일정대로 경기 결과
    state.js        감독 저장 데이터 (만들기, 저장·불러오기, 메일, 결정 대기열)
    season.js       한 시즌 진행 (캠프 → 4~6월 → 올스타 휴식기 → 7~9월 → 가을야구)
    people.js       선수 기분과 면담, 결정적 순간, 월간 보고서, 기자회견, 시즌 중 경질 (경고 → 최후통첩 → 경질)
    stages.js       단장 신뢰·팬심 단계 (5단계씩)와 단계마다 생기는 이벤트 (단장의 선물, 트럭 시위 등)
    paper.js        스포츠신문 1면 (뉴스 탭), 개막 미디어데이, 전반기 결산·경질설 기자회견
    pundit.js       해설위원 4명 패널 (처음엔 실제 해설위원, 나중엔 은퇴 선수·가상 인물): 개막 전 순위 예측, 가을야구 시리즈 몇 대 몇 예측, 시즌 끝 채점, 몇 년마다 교체 (은퇴한 이름난 선수가 새 해설위원 후보)
    front.js        구단 제안과 계약, 경질, 단장 면담, 트레이드, 시즌 결산, 감독 은퇴
    frn-temp.js     외국인 장기 부상 → 대체 외국인 (v1.15.4, 성적 좋으면 정식 교체)
    offseason.js    비시즌: 성장과 노쇠, 은퇴, FA, 외국인, 신인 드래프트, 선수단 정리
    trade.js        감독이 거는 트레이드 (상대 단장 판단, 역제안, 마감), 다른 구단끼리 트레이드, 트레이드 기록
    develop.js      유망주 육성: 매달 성장, 집중 육성, 상무·현역 입대, 아시안게임 병역 혜택
    legacy.js       인생 2막: 은퇴한 선수 기록 읽기, 코치 시절, 라이벌 감독
    coach.js        코치진 6자리 (수석·타격·투수·배터리·트레이닝, 2군 감독): 컨디션·성장·부상 보정, 시즌 중 개편, 겨울 코치 시장, 다른 구단이 빼 감
    abroad.js       포스팅 MLB 진출 (이적료, 보류권 복귀), 국가대표 차출 (WBC·올림픽·프리미어12)
    salary.js       연봉 규정: 샐러리캡 상한·하한, 초과 제재, 프랜차이즈 예외, 외국인 몸값 상한, 연봉 협상·연봉조정, 육성선수
    futures.js      퓨처스리그 12팀 (북부·남부), 2군 운영 방침, 울산 웨일즈 영입, 재활 경기
    waiver.js       웨이버 공시 (순위 역순 클레임, 연봉 승계, 단장에게 방출 요청)
    live.js         경기 중 개입 (한 달 한 경기를 타석 단위로 작전, 비디오 판독)
    winter.js       1군 등록일수 (FA 145일), 마무리 캠프, 미야자키 교육리그
    outfield.js     외야 포지션 전환 훈련 (좌·중·우, 달마다 익힘), 예전 저장 실제 선수 외야 자리 맞추기 (v2.2)
    challenge.js    도전 시나리오 6종 (목표 판정, 등급, 최고 기록)
    dugout.js       우천 취소·더블헤더, 주장, 사건사고 징계
    team-korea.js   국가대표 감독 (제의, 명단 뽑기, 대회 경기)
    draft-room.js   신인 드래프트 직접 지명 (스카우트 ★, 라운드별 지명, 순번 내리기), 지명권 주인 장부
    protest.js      판정 항의·퇴장, 빈볼 뒤 벤치클리어링, KBO 상벌위원회 징계
    philosophy.js   구단 육성 철학 (데이터파·올드스쿨·육성형): 코치 궁합, 성장 방향, 팬 반응
    dataroom.js     데이터실·전력분석 미팅: 달마다 집중 분석 상대 리포트, 수비·투수 운용 선택 → 그 상대 승률 (v1.15)
    owner.js        모기업·구단주: 실적 → 예산 ±, 긴축·격려금·기용 간섭·스페셜 데이·매각설, 구단 매각과 이름 변경 (v1.15)

  ui/               화면
    effects.js      토스트, 숫자 카운트업, 빠른 진행
    dialog.js       창(모달) 포커스·Esc·Tab 가두기, 게임 안 확인창(askConfirm·showNotice), 단축키 N, 기록 용어 말풍선(term)
    talk.js         감독 면담 1대1 대화 팝업
    charts.js       선 그래프
    layout.js       PC 화면 오른쪽 피드
    backup.js       저장 파일 내보내기·불러오기 (시작 화면)
    state.js        화면 요소, 지금 키우는 선수, 저장·불러오기
    create.js       선수 만들기 화면
    player-view.js  선수 화면 (탭, 능력치, 집중 훈련, 포지션 변경)
    choice.js       선택지(메일) 화면, 고른 뒤 반응 댓글 (answerChoice)
    clutch-play.js  결정적 타석 직접 승부 미니게임 (타자: 구종 노리기·스윙 타이밍, 투수: 구종·코스·제구 게이지)
    avatar.js       도트 선수 캐릭터 (canvas): 얼굴 조합, 팀 유니폼 색, 나이 들면 수염·흰머리. 상반신 avBust · 전신 avSprite (v1.15)
    pixel-park.js   도트 구장 배경: 팀마다 홈구장 실루엣 (잠실·라팍·사직·고척 돔·펜웨이 등) (v1.15)
    park3d.js       KBO 9개 홈구장 3D (three.js, 코드로만 모델링). 프런트 홈구장 · 경기 중 개입 배경 · 판독 리플레이 배경
    pixel-scene.js  이벤트 컷신 한 장: 데뷔·끝내기·우승 헹가래·은퇴식 (v1.15)
    pixel-icons.js  수상·업적 도트 아이콘 (v1.15)
    news-photo.js   기사 대표 사진 도트 (v1.15c, 뉴스·반응 탭·감독 신문)
    season-result.js 시즌 결과 탭
    board.js        반응 탭 (댓글창)
    record.js       통산 기록 탭
    phase-ui.js     4구간 시즌 진행 버튼, 스프링캠프 창
    money-tab.js    재산 탭
    hall.js         업적 도감, 명예의 전당, 은퇴 화면, 역대 랭킹
    standings-tab.js 순위표, 역대 순위 탭
    moments.js      큰 화면 알림 (시상식·드래프트·문자중계)
    meeting.js      감독 면담 화면
    manager-start.js 감독 모드 들어가는 곳 (바로 감독으로 / 도전 시나리오 / 인생 2막 코치 시절)
    manager-view.js 감독 화면 뼈대 (머리글, 탭 바꾸기, 진행 탭, 버튼 누름 처리)
    manager-tabs.js 감독 화면 탭 내용 (선수단, 순위, 기록, 프런트, 메일, 커리어)
    manager-lineup.js 감독 화면 라인업 탭 (타자 선발·벤치, 투수 선발·불펜, 운영 성향, 끌어서 자리 바꾸기)
    manager-develop.js 감독 화면 육성 탭 (집중 육성, 유망주 표, 퓨처스 기록, 군 복무, 교육리그·마무리 캠프)
    manager-trade.js 감독 화면 트레이드 탭 (상대 구단 고르기, 카드 담기, 현금·연봉 보조, 제안·역제안)
    manager-futures.js 육성 탭 퓨처스리그 칸 (순위표, 2군 라인업·로테이션, 기록 순위, 울산 웨일즈)
    manager-waiver.js 트레이드 탭 '웨이버' 칸, 선수 상세 방출 요청 버튼
    manager-korea.js 국가대표 명단 뽑기 화면, 커리어 탭 국가대표 감독 기록
    manager-alerts.js 감독 화면 알림 탭 (지금 챙길 일, 보호선수 명단 직접 짜기)
    manager-news.js 감독 화면 뉴스 탭 (스포츠신문 1면, 지난 신문)
    manager-replay.js 비디오 판독 도트 리플레이 (v1.15.4)
    manager-club.js 프런트 탭 아래쪽 (홈구장, KBO 규정 현황, 코치진·코치 시장, 해외파)
    manager-dataroom.js 진행 탭 전력분석 미팅 상자 (v1.15)
    manager-owner.js    프런트 탭 모기업·구단주·데이터실 상자 (v1.15)
    main.js         버튼 연결 + 시작. 맨 마지막에 읽힘
```

## 스크립트 순서가 중요한 이유

- 모듈(import/export) 안 쓰고 `<script>` 여러 개로 읽음 → 함수·상수가 전부 전역
- 함수 안에서 다른 파일 함수 부르는 건 순서 상관없음 (실행될 땐 다 읽혀 있음)
- 근데 파일 맨 바깥에서 바로 실행되는 줄은 순서 타야 함
  - 예: `Object.assign(FAN, {...})` 는 `FAN` 만드는 data/text.js 뒤에 와야 함
  - 예: `ACHIEVEMENTS.push(...)` 는 core/achievements.js 뒤
  - 예: boxscore.js 는 clutch.js 의 `CLUTCH_OPTIONS` 에 덧붙여서 clutch.js 뒤
  - data 폴더 안에서도 schools.js 가 leagues.js 보다 먼저 (대학 팀 목록을 학교 목록에서 뽑음)
- 새 파일 넣을 땐 index.html 에서 쓰는 것들 뒤에 넣으면 됨
- `const`/`let` 은 그 줄 읽기 전엔 못 씀
  - ui/state.js 가 ui 쪽 맨 앞 (화면 요소, currentPlayer)
  - 저장된 선수 불러와서 화면 그리는 줄은 ui/main.js 맨 끝. 위에 두면 새로고침할 때 화면이 멈춤 (v0.20 버그)

## 시즌 한 번 도는 흐름

```
[시즌 진행] 버튼 (ui/main.js)
 → runSeason (core/career.js)
     국가대표 → 이벤트 → 컨디션 → sim.js 로 한 시즌 시뮬
     → 순위(standings) · 수상(awards) → 성장 → 연봉 → 기사·댓글 (media)
     → afterSeason (flow.js)
          몸·딜레마·라커룸·기록 사냥·시대 변화
          카드·등번호·응원가·세레머니
          팬심·밈·논란·고교/대학 이벤트
 → 선택지는 pushChoice (core/choices.js) 로 쌓였다가 메일로 옴
 → 고르면 resolveChoice (career.js) → 따로 빼둔 건 resolveSideChoice (flow.js)
 → 큰 화면 알림(report.bigMoments), 토스트(report.toasts)
```

## 프로 시즌 4구간

```
[🌴 스프링캠프 시작] → 캠프 창: 프로그램 1개 + 시즌 목표 3개
  startCamp (phases.js) = startSeason + 연습경기 → player.cur 에 진행 중 시즌 저장
[⚾ 전반기 진행] playFirstHalf = playPart(0~0.5) + 전반기 순위 + 월간 MVP
  → 트레이드 마감 / 역할 약속 / 라커룸 그룹 메일
[⚾ 후반기 진행] playSecondHalf = playPart(0.5~1) + 최종 순위
[🍂 가을야구] finishPhased = finishSeason (포스트시즌·시상·성장·afterSeason)
```
- 아마추어·사회복무는 runSeason 한 번에 끝남
- 시즌 중 기사는 report.news 에 쌓였다가 시즌 끝 총평 뒤에 붙음

## 구간마다 끼는 것 (flow.js)

```
beforeHalf  구간 시작: 부상(injury) + 2군 날짜(roster) + 콜업 + 슬럼프 휴식
            → ctx.partFactor = 이번 구간에 원래 리그에서 뛴 비율 (playPart 가 경기 수에 곱함)
afterHalf   구간 경기 직후: 연속 기록(streak), 슬럼프 탈출 기사
halfBreak   구간 사이 메일: (전반기 끝) 올스타 발표 → 재활 단계 → 2군 강등 / 콜업 → 슬럼프 → 연장 계약, 천적 예고, 징크스
            후반기 끝엔 부상 남아 있으면 가을야구 진통제 투혼 메일
```
- 올스타는 전반기 성적으로 뽑아 report.allStarPick 에 저장, 시즌 끝 allStar() 는 그걸로 상만 줌
- 슬럼프 메일은 실제로 못할 때만 (리그 평균 OPS·평균자책, 작년 성적이랑 비교)
- 2군·콜업 기록은 report.minorLine 에만 (통산 1군 기록이랑 안 섞임), history 엔 minor 로 남음
- 1군 등록일수: 186일 - 부상 - 말소 + 부상자 명단 30일 인정 → report.regDays (rules.js 가 FA 시즌 셀 때 씀)

## 밸런스·메일 규칙

- 타이틀 기준(career.js AWARD_LINE)은 실제 최근 리그 1위 수준. 1위 기준은 해마다 흔들림 (estimateRank)
- 큰 상(MVP·투수상·골든글러브 등)은 awards.js race(..., spread) 로 그해 경쟁자 수준이 바뀜
- 능력치가 리그 수준보다 24 넘게 높으면 효과가 다시 완만해짐 (sim.js diff)
- 리그마다 기록 환경이 다름: sim.js `LEAGUE_ENV` (안타·홈런·삼진·볼넷 배율, ra 실점 배율)
  - 그 리그 수준인 선수가 실제 최근 리그 평균쯤 나오게 맞춤 (v1.01 기준: KBO 타율 .266 · OPS .733 · 평균자책 4.47, NPB .245 · .665 · 3.18, MLB .248 · .721 · 4.05)
  - 숫자를 고친 뒤에는 리그별 평균을 다시 재 볼 것 (시즌 기록 수백 개를 돌려서 평균)
- 곁가지 메일(life·locker·sns 등 MAIL_PRIORITY)은 한 번에 2통까지, 넘치면 덜 중요한 것부터 빠짐 (choices.js pushChoice)
- 고교·대학 이벤트 결과: 드래프트 점수 보정 player.draftAdj (-5~+5), 다음 해 출전 정지 player.amateurBan
- 이도류 (v38에서 올림): 시작 능력치 총량 1.9배 (player.js rollStats), 출전 비중 `TWOWAY_SHARE` 타석 0.85 · 등판 0.8, 성장 0.85배, 부상 13%, 드래프트 +5 (career.js)
  - 맞춘 기준: 커리어 60개씩 돌려서 통산 WAR 평균이 타자·투수와 비슷하고 MVP 가능성은 조금 높게 (test twbal.js)

## 감독 모드 (js/manager, js/ui/manager-*.js)

- 입구 두 개, 엔진 하나
  - 바로 감독으로: 시작 화면 '감독으로 시작' → 이름과 전직 고르기
  - 인생 2막: 은퇴 화면 '지도자의 길' 또는 감독 만들기 화면의 은퇴 선수 목록 → 코치 3년(사건 3개) → 감독
  - 어느 쪽이든 `mgrCreate(info)` 로 같은 모양의 감독이 만들어짐
- 저장 칸: `baseball-manager` (진행 중인 감독), `baseball-manager-hall` (은퇴한 감독들), `baseball-mode` (마지막에 하던 모드)
  - 선수 저장(`baseball-save`)은 안 건드림. 2막은 `baseball-ranking` 을 읽기만 함
- 함수·상수 이름은 전부 `mgr` / `MGR_` 로 시작 (선수 모드 이름과 안 겹치게)
- 진행 버튼 한 번 = `mgrAdvance(mgr)` 한 번. 시즌은 한 달(24경기)씩
  - 캠프 → 4월 → 5월 → 6월 → 올스타 휴식기 → 7월 → 8월 → 9월 → 가을야구 → 결산 → 비시즌 → 캠프
- 결정 대기열 `mgr.queue`: 비어 있어야 다음으로 넘어감
  - 올릴 때 `mgrAsk(mgr, key, 제목, 글, 선택지, data)`, 고르면 `mgrResolve` 가 `MGR_HANDLERS[key]` 를 부름
  - 새 결정거리를 넣으려면 `mgrAsk` 로 올리고 `MGR_HANDLERS` 에 같은 key 로 처리 함수를 추가
- 팀 성적: 선수마다 sim.js 로 한 달 기록을 만들고(두 번 평균), 팀 WAR 합을 리그 평균과 비교해서 승률을 정함
  - `MGR_SIM_LEVEL` (team-sim.js): 리그 타율·평균자책이 실제와 비슷하게 나오도록 맞춘 기준값
  - `MGR_WAR_K`: 전력 차이가 승률에 반영되는 세기
- 보직: 불펜 6종 `MGR_PEN_ROLES`, 벤치 5종 `MGR_BENCH_ROLES` (manager-data.js). 숫자만 고치면 등판 수·홀드·중요도가 바뀜
  - 저장은 `team.roles` (선수 id → 보직). 마무리·셋업맨만 `team.closer` / `team.setup` 에 따로 있음
  - 지금 보직은 `mgrRoleKey(team, p)` 로 읽고, 바꿀 땐 `mgrSetPenRole` / `mgrSetBenchRole` / `mgrSwapSpots` (roster.js)
  - 다른 구단과 '코치 추천'은 `mgrAssignRoles(team, true)` 가 알아서 정함
- 라인업 탭 자리 바꾸기: 줄마다 `data-spot` ("L:타순 칸", "B:선수 id", "R:선발 순서", "P:선수 id")
  - 끌어다 놓기(pointer 이벤트, 손가락은 ⠿ 손잡이만)와 이름 두 번 누르기 둘 다 `mgrSwapSpots` 를 부름
- 감독은 FA를 직접 못 사 옴. 단장에게 요청 → 신뢰도·단장 성향·예산으로 성사 여부가 갈림
- 트레이드 (trade.js, 트레이드 탭): 한쪽에 3명까지. 우리 단장(`mgrTradeGM`) → 상대 단장(`mgrTradeJudge`) 순서로 봄
  - 상대는 `mgrTradeWorth` 로 값을 매김 (잠재력 포함, 단장 성향·모자란 자리 보정). 여러 명은 `mgrPackage` (1 · 0.7 · 0.5 배)
  - 받는 값이 주는 값의 1.05~1.15배면 수락, 0.55배 넘으면 내 선수 한 명을 더 달라는 역제안, 아니면 거절
  - 같은 기간(한 달, 캠프, 비시즌)에 한 구단에 3번까지 제안 가능 (`S.tq`). 다시 낼수록 상대가 깐깐해짐. 마감은 7월 31일 (`MGR_TRADE.deadline`)
  - 현금(`MGR_TRADE.cash`)과 연봉 보조(`MGR_TRADE.ret`, 25·50%)를 얹을 수 있음 (`mgrDealMoney`). 보조한 연봉은 `team.adj` 로 그해 연봉 합계에 붙음
- 선수단: 68명 (1군 29 + 2군 39). 9월부터 가을야구까지 확대 엔트리 (`mgrExpanded`), 캠프 때 다시 29명
- 비시즌 (offseason.js): 사인앤트레이드 (`mgrSignTradeIn/Out`), 홀수 해 2차 드래프트 (`mgrDraft2`, 35인 보호), FA 보상선수 20인 보호, 단장에게 FA 자금 요청 (`mgrRequestFunds`)
  - 보호 명단은 알림 탭에서 직접 짬 (`mgr.prot.p20 / p35`). 빈 자리는 코치가 가치 순으로 채움 (`mgrProtSet`)
- 외국인 교체 (front.js): 시즌 중 2번, 8월 15일 마감 (`MGR_FRN_SWAP`). 단장이 성적을 보고 들어줄지 정함
- 가을야구: 내 시리즈는 미디어데이(손가락으로 몇 차전에서 끝낼지, `mgrSeriesAsk`) 뒤 한 경기씩 선발을 고름 (`mgrPostGameAsk` → `postGame` → `mgrPostGamePlay`)
  - 등판 간격은 `P.last[선수 id]` 와 경기 번호 `P.gn` (시리즈 사이 2일). 3경기 쉬고 나오면 짧은 휴식 보정, 그보다 덜 쉬면 못 나옴
  - 다른 구단 시리즈는 예전처럼 한 번에 (`mgrSeriesEnd` 공통)
  - 기록은 `mgr.trades` (리그 전체 최근 30건)
- 육성 (develop.js, 육성 탭): 만 25세 이하는 매달 `mgrGrowTeam` 으로 큼
  - 크는 양 = 잠재력까지 남은 거리 × `MGR_DEV.rate` × 출전 비중(`p.mpt`) × 집중 육성 × 감독 육성 효과
  - 2군 선수는 퓨처스리그 한 달 20경기를 뜀 (futures.js `mgrFutMonth`, `mgrDevMonth` 에서 부름, 기록은 `p.fline`). 2군 출전은 1군의 0.8배로 침
  - 집중 육성 `p.focus` (5명까지): 1.3배 + 고른 훈련 능력치에 절반이 몰림 (`MGR_DEV_FOCUS`)
  - 그래서 비시즌 성장(`mgrAgeUp`)은 만 25세 이하만 예전보다 작게 함
  - 병역 `p.mil`: 상무(비시즌, 3명까지 지원)·현역(비시즌에 직접 보내거나, 만 28세 미필은 강제)으로 가면 `team.army` 로 빠졌다가 2년 뒤 올스타 휴식기에 2군으로 복귀
  - 아시안게임(2026년부터 4년마다) 금메달이면 대표팀 미필 선수 병역 혜택
  - 엔트리 자동 관리(`mgr.auto`)가 켜져 있으면 겨울 끝에 남은 상무 자리를 코치가 채움 (`mgrAutoSangmu`)
- 코치진 (coach.js): `team.coaches[보직] = { name, age, abil, bio, y }`. 능력 60이 평균, `mgrCoachK` = (능력-60)/20
  - 타격·투수·배터리 → `mgrMod` 컨디션, 2군 감독·타격·투수 → `mgrGrowTeam` 성장 배율, 트레이닝 → 부상 위험, 수석 → 승률 조금
  - 시즌 중 한 번 개편 (`mgrCoachShake`, 다음 달 +1). 단장 '코치 교체 요구'(stages.js t3)를 받아들이면 타격·투수 코치가 바뀜
  - 겨울 (`mgrCoachWinter`): 나이·은퇴, 다른 구단 교체, 능력 70 넘는 우리 코치는 빼 가기도 함, 코치 시장 `mgr.coachPool` (2번 요청)
  - 은퇴한 이름난 선수(`mgr.alumni`)가 코치 후보로도 나옴
- 해외 진출 (abroad.js): 1군 7시즌·병역 마침·만 31세 이하·능력 70 이상이면 겨울에 포스팅 요청
  - 계약 규모 `mgrMlbDeal`, 이적료 `mgrPostFee` (한미 협정 20/17.5/15%). 이적료는 그해 예산(`team.budget`)에 얹었다가 다음 비시즌에 뺌 (`team.feeBack`)
  - 해외파 `mgr.abroad`. 돌아올 땐 원소속 구단이 먼저 (내 구단이면 결정 카드). 두 번 막힌 선수는 FA 때 해외로 감
- 국가대표 (abroad.js `mgrIntlStart`): WBC (2026부터 3년마다, 캠프), 올림픽 (2028, 휴식기, 메달이면 병역 혜택), 프리미어12 (2027부터 3년마다, 비시즌)
  - 대표팀은 리그 전체에서 능력순 (WBC는 해외파 포함). 다녀온 투수는 피로, 일부는 다음 달 부상 위험 3배 (`p.risk`)
  - 감독이 대표팀 감독을 맡으면 (team-korea.js `mgrNatHook`, `mgr.nat`) 명단을 직접 뽑고 경기마다 선발을 고름. 기록은 `mgr.nat.hist`
- 연봉 규정 (salary.js): 샐러리캡 상한 `mgrCap(해)` (2025~2028 실제 금액, 그 뒤 해마다 5%), 하한 `mgrFloor` (2027부터)
  - 초과 1회 30% / 2회 연속 50% + 1라운드 9단계 하락 / 3회부터 100% (`MGR_CAP_PEN`, `mgrCapFine`, `mgrCapOrder`). 하한 미달도 30/50/100%
  - 프랜차이즈 예외 (`mgrFranchise`): 한 구단 7시즌 넘은 선수 1명은 연봉 절반만 캡에 셈 (`p.club`, `p.tY`)
  - 단장이 캡을 지킴: 내 구단 영입(FA·트레이드·웨이버·해외 복귀)은 예산과 캡 중 작은 쪽까지 (`mgrSpendTop`, `mgrSpendNo`)
  - 겨울 끝에 내년 캡을 넘으면 단장이 연봉 정리 (`mgrGmCapFit`: 트레이드 → 연봉 절반 보조 트레이드 → 재계약 포기). 캡 도전 시나리오 중엔 안 함 (`mgrCapChal`)
  - 외국인: 신규 100만 달러, 재계약 180만, 3명 합계 400만 달러 (`MGR_FRN_CAP`, 시즌 중 교체는 남은 달만큼)
  - 연봉 협상 (`mgrNegoAsk`): 작년 WAR 2 넘는 선수 3명까지. 버티면 캠프 지각(`p.late`, 4월 컨디션 -2.5), 끝까지 가면 연봉조정
  - 육성선수 `p.ys`: 1군 등록은 5월부터 (등록하면 정식 선수로 바뀜). 겨울에 능력 51 넘으면 정식 계약
- 외국인 교체 (`mgrSwapForeign`): 단장이 후보 3명 중 400만 달러 총액 안에 드는 제일 나은 선수를 고름 (`MGR_FRN_MARKET`, 시즌 중엔 시장이 얇아 평균 -2)
  - 내보낸 외국인은 `mgr.frnGone` 에 남김: 리그 전체에서 1년, 내보낸 구단은 4년 동안 다시 안 데려옴
  - 후보는 실제 선수부터: `REAL_FRN_POOL` (KBO를 거쳐 간 외국인), 아시아쿼터는 `REAL_ASIA_POOL` + NPB 30대 (core/real.js `realForeign`)
- 선수단 탭 '세부 기록' (`mgrDetailCols`): 타자 2루타·볼넷·삼진·출루율·장타율 등, 투수 피홈런·K/9·BB/9 등. 2군은 퓨처스 기록
- 홈구장 (`MGR_PARKS`, manager-data.js): 구장마다 홈런·득점 배율. `mgrParkLine` 이 기록만 바꾸고 WAR는 그대로
- 화면: 버튼에 `data-act="이름"` 을 달면 `MGR_ACTS[이름]` 이 실행되고, 끝나면 저장하고 다시 그림
- 잠재력은 전력분석팀·스카우트 평가(★1~5, `mgrPotSeen`)로만 보임. 선수마다 정해진 오차가 있음 (우리 선수는 덜 틀림)
- 성장유형(grow)·성격(pers)은 감독 화면에도 안 보여 줌. 다른 구단 선수 능력은 범위로만
- 퓨처스리그 (futures.js): 상무·울산 포함 12팀 120경기. 2군 운영 방침 `mgr.fut.mode`, 직접 고정 `mgr.fut.pin`, 시즌 중 울산 선수 영입
- 웨이버 (waiver.js): 내 선수 방출은 단장에게 요청 (`mgrWaiveDoubt`, 거절되면 그 기간엔 다시 못 냄 `p.wNo`). 클레임은 순위 역순, 연봉 승계
- 경기 중 개입 (live.js): 한 달 첫 대기 경기를 타석 단위로. 6회부터 접전이면 작전 결정 (`mgr.liveSet` 으로 켜고 끔)
  - 비디오 판독 `MGR_REV`: 한 경기 2번, 둘 다 번복되면 1번 더. 1루 접전·도루 태그 때 물어봄
- 1군 등록일수 (winter.js): 달 시작·끝에 1군이면 15일씩 (`p.regD`). 145일 넘으면 FA 시즌 1년 (`mgrRegFull`). FA 앞둔 선수 말소는 경고 (`mgrRegRisk`)
- 겨울 훈련 (winter.js): 마무리 캠프 (`MGR_FINCAMP`, 결정 카드 finCamp), 미야자키 교육리그 6명 만 25세 이하 (`S.off.edu`). 효과는 `mgrWinterTrain`
- 도전 시나리오 (challenge.js `MGR_CHAL`): 시작 화면에서 고름 (`mgrChalCreate`). 시즌 결산 때 `mgrChalSeason` 이 판정, 경질되면 `mgrChalFail`
  - 최고 기록은 `baseball-manager-chal` (백업에도 들어감)
- 더그아웃 (dugout.js): 우천 취소 `MGR_RAIN` (밀린 경기는 9월 더블헤더, 6번 넘으면 10월 예비일), 주장 `team.cap`, 사건사고 징계 `MGR_INCIDENTS` (`p.ban` 달 수)
- 신인 드래프트 룸 (draft-room.js, v1.14): 비시즌 드래프트를 '직접 지명'으로 고르면 라운드마다 `dpick` 결정 카드
  - 후보는 스카우트 ★(`mgrPotSeen`, 오차 있음)와 한 줄 메모만. 진짜 잠재력·성장유형은 안 보임
  - 지명권 주인 `mgr.picks["해|원래 구단|라운드"]` (`mgrPickOwner`). 1~4라운드 지명권은 트레이드 탭에서 주고받음 (`mgrPickWorth`)
  - '순번 내리기'(`mgrDraftDown`): 지금 픽을 넘기고 다른 구단의 2라운드 뒤 지명권을 받음
- 항의·퇴장·벤치클리어링 (protest.js `MGR_PRO`, v1.14): 경기 중 개입 경기에서만
  - ABS라 볼·스트라이크는 항의 못 함. 보크·주루방해 같은 심판 재량 판정, 비디오 판독 결과에 항의 (판독 결과 항의 = 바로 퇴장)
  - 세게 항의하면 퇴장 확률 높고 남은 이닝 타선 분위기 상승(`fire`). 시즌 퇴장 3번이면 다음 달 첫 경기 감독 출장정지
  - 몸에 맞는 공 뒤 벤치클리어링 → 상벌위원회: 선수 출장정지(`mgrBan`)·벌금, 구단 제재금. 보복구는 5경기 정지
- 육성 철학 (philosophy.js `MGR_PHIL`, v1.14): 첫 캠프에 고름 (`mgr.phil`), 2년 뒤부터 겨울에 바꿀 수 있음 (신뢰·기분 비용)
  - 코치마다 성향 `sty` → 철학과 맞으면 효과 +30%, 안 맞으면 -15% (`mgrPhilFit`). 코치 시장에도 맞는 코치가 더 나옴
  - 성장 방향 `mgrPhilLean` (데이터파: 선구안·컨택/제구·변화구, 올드스쿨: 파워·수비/구속·체력, 육성형: 만 23세 이하 성장 배율), 부상 위험 `mgrPhilSafe`, 매달 팬 반응 `mgrPhilMonth`
- 이어지는 결정 (경기 중 다음 작전, 대표팀 다음 경기)은 `mgrAsk` 뒤 `mgrAskFirst(mgr)` 로 대기열 맨 앞에 둠

## 선수 모드 v1.14 추가

- 숙적 맞대결 서사 (duel.js): 같은 리그 숙적(nemesis.js) 중 맞대결 15타석 넘게 쌓인 상대 하나를 라이벌로 정함 (`player.duelId`)
  - 시즌마다 맞대결 타석 기록이 쌓이고 (nemesis.js 기록 탭 표), 가을야구·순위 싸움 같은 큰 경기에서 맞대결 이벤트 (`duel` 선택지)
  - 결정적 순간에 숙적이 나올 확률이 올라감 (`clutchNemesis`)
- 광고 계약 (endorse.js `CF_BRANDS`): 팬 여론이 오르면 CF 제의. 품위 조항이 있어서 사고 나면 계약 해지
  - 에이전트를 안 두거나 위험한 에이전트(1인 에이전트 `AGENCIES.solo` 등)는 사고 확률 `risk`: 이중 계약, 정보 유출, 돈 빼돌리기, SNS
- 결정적 타석 직접 승부 (ui/clutch-play.js `CP`): 끝내기·가을야구 9회·연장 같은 결정적 순간 선택지에 '🎮 직접 승부' 버튼
  - 타자: 직구/변화구 노리기 → 공이 오면 스윙 타이밍. 컨택·클러치가 판정 폭, 선구안이 구종 보이는 시점
  - 투수: 구종·코스 고르고 게이지 멈추기. 제구·멘탈이 성공 폭
  - 결과는 원래 선택지 결과로 바뀌어 기존 결정적 순간 처리(clutch.js `choice.forced`)를 그대로 탐. 버튼 안 누르면 예전처럼 자동

## 화면 크기 (css 맨 아래 @media)

- 폰 (759px 이하): 한 줄 세로, 탭 5칸 2줄
- 태블릿 (760px~): 가운데 760px
- PC (1100px~): 왼쪽 메뉴 · 가운데 내용 · 오른쪽 피드 3단 (index.html 의 #side-nav · #main-col · #side-col)
- 감독 화면은 css 27번 구역 안에 화면 크기별 규칙이 같이 있음 (폰: 탭 4칸 3줄, PC: 왼쪽 메뉴 · 가운데)

## 새 기능 넣는 순서 (예: 새 시스템 `xxx.js`)

1. `js/systems/xxx.js` 만들고 시즌 끝 함수 하나 만듦: `xxxSeason(player, report)`
2. `flow.js` 의 `afterSeason` 에 한 줄 추가
3. 선택지가 있으면 `pushChoice(player, { key: "xxx", ... })` 로 보내고
   `SIDE_CHOICE_KEYS` 에 key 추가, `resolveSideChoice` 에 case 추가
4. 팬 반응 댓글은 그 파일 맨 아래에 `Object.assign(FAN, { xxx: [...] })` 로 넣고 `sidePool` 에 연결
5. `index.html` 에 `<script src="js/systems/xxx.js">` 추가 (flow.js 앞)

## 지키는 규칙

- 성장유형·숨은 특성은 화면에 절대 안 보여줌
- 실제 언론사·커뮤니티 이름 안 씀 (가상)
- 고정 데이터는 data 폴더에 처음부터 완성된 모양으로 적음. 다른 파일에서 나중에 고치지 않음
  - 기능에 딸린 문구·업적만 그 기능 파일 맨 아래에서 추가
- 랜덤 섞기는 `shuffle()` 씀. `sort(() => Math.random() - 0.5)` 는 앞쪽이 덜 섞임
- localStorage 는 `loadJSON` / `saveJSON` 으로만. 깨진 저장 데이터가 있어도 게임이 안 멈춤
- 같은 이름의 댓글 묶음(`FAN.xxx`)을 두 파일에서 만들면 뒤에 읽힌 게 앞을 덮어씀 → 이름 겹치지 않게
- 코드 모양은 Prettier 로 맞춤 (`.prettierrc`: 한 줄 160자). 손으로 줄 맞출 필요 없음

## 혼자 확인하는 법

- `index.html` 더블클릭 → 브라우저에서 바로 실행
- 문제 생기면 F12 → Console 탭에 빨간 글씨 확인
- 저장 지우기: Console 에 `localStorage.clear()`

## v1.15 추가 (도트 · 전력분석 · 모기업)

- 도트 캐릭터 (ui/avatar.js): 선수 만들 때 피부·머리·머리색·눈·입을 고름 (`player.look`, 옛 저장은 이름으로 정해진 얼굴). 유니폼은 지금 소속팀 색 (data/uniforms.js). 수염은 외국인만 (반쯤, 이름으로 정해짐), 45세부터 귀밑 흰머리, 55세부터 반백(머리 절반이 셈), 35세부터 눈가 주름. Math.random 안 씀 (옛 저장 동작 그대로)
- 결정적 타석 미니게임: 뒤에 우리 홈구장, 위에 투수, 옆에 타자 (우타 왼쪽·좌타 오른쪽). 공 던질 때·스윙할 때 자세가 바뀜
- 컷신 (ui/pixel-scene.js): 큰 화면 알림에 `scene` (debut 신인 개막 엔트리·1군 콜업 / walkoff 끝내기 성공 / champ 우승 / retire 은퇴 화면)
- 구장 (ui/pixel-park.js `PARK_KIND`): KBO 10구장 + 도쿄돔·고시엔·돔·펜웨이·리글리·양키·다저·개폐식 지붕. 아마추어·2군·마이너는 작은 낮 구장
- 도트 아이콘 (ui/pixel-icons.js): 수상 칩(`awardChip`)과 업적 도감
- 감독 모드 얼굴: 머리글(감독, 인생 2막이면 선수 때 얼굴), 선수 상세, 라인업 카드, 드래프트 후보. 감독 모드 선수 얼굴은 이름+번호로 정해짐 (저장 안 함)
- 전력분석 미팅 (manager/dataroom.js `MGR_DR`): 그 달 제일 많이 만나는 상대 리포트(`S.dr`)·가을야구 시리즈 상대(`P.dr`). 수비(평소/당겨치기 대비/전진·견제)·투수 운용(평소/유인구/정면 승부/불펜 총력) 고름. 정답이면 그 상대 경기마다 +2.5%p, 엉뚱하면 -1.2%p. 리포트 신뢰도 = 데이터실 단계(`team.lab` 0~3) + 분석가 출신 + data 특성. 달이 끝나면 실제 답 공개
- 모기업·구단주 (manager/owner.js `team.own`): 겨울마다 실적(biz) → 예산 ±6%, 구단주 만족(boss)이 낮으면 단장 신뢰 ↓. 시즌 중 한 해 한 번쯤 `own` 결정 (긴축·격려금·기용 간섭·스페셜 데이·매각설). 매각설 난 구단은 겨울에 가상 기업에 팔리고 이름이 바뀜 (`own.alias`, 화면 글자만 바꿈: mgrShort + manager-view.js mgrAliasDom). 데이터실 투자는 겨울 프런트 탭
- 테스트: baseball-game-tools/v115-engine.js (전력분석 정답·평소·오답 승률, 모기업 이벤트 수), v115-ui.js (스크린샷)

## v1.15b 버그 수정
- 단장 면담에서 다친 외국인 선수 교체되면 새 선수가 바로 1군이라 엔트리 초과 → 진행 버튼 막히던 것. 교체 뒤 넘치면 코치가 말소함 (front.js gmtalk)
- 자동 관리 켜져 있는데 라인업 문제 있으면 진행 전에 코치가 엔트리·라인업 정리 (season.js mgrAdvance)
- '코치 추천 라인업'이 1군 초과·타자/투수 부족(타자 10, 투수 9 미만)까지 고침 (roster.js mgrCoachMix)
- 테스트: baseball-game-tools/scen-mgr.js (감독 시나리오), scen-player.js (선수 시나리오), monkey.js (막 누르기)

## v1.15c (얼굴 · 선수단 · 직접 플레이 · 기사 사진)
- 한국 선수 얼굴: 피부 AV_SKIN_KR (노란 기 도는 5단계), 눈 모양 따로. 외국인(look.fb)만 AV_SKIN
- 도트 2배: avBust 48칸 (옛 24칸은 avBust24), 전신 avSprite 는 16x26 을 Scale2x 로 32x52. 정장(uni.suit)이면 모자 대신 윗머리+넥타이
- 감독 모드 외모: 시작 화면에서 고름 → mgr.look (고른 경우만 저장, mgrLook 이 먼저 봄)
- 선수단: 삼성·롯데·키움·NC 를 2026-12-06 나무위키 선수단(1·2군+육성)으로. 나머지 6개는 헌영이 캡처 다시 주면 (감독 모드 기획서에 체크리스트). REAL_DEALS 이름 겹치는 유망주는 큰 계약 안 받음
- 직접 플레이 (ui/clutch-play.js 새로 씀): 피치클락 18/23초, ABS 존 5x5 칸, 구종별 속도·꺾임, 실투, 타구 속도·발사각
- 기사 사진 (ui/news-photo.js): 기사 종류 → 장면 22개 (NP_SCENE). 뉴스 탭 포털 목록(썸네일·언론사·댓글 수), 반응 탭 커뮤 글 목록+본문 짤, 감독 신문 사진은 사진 설명 글로 장면 고름 (mgrPhotoScene). 그림은 저장 안 함, 나이는 얼굴 바뀌는 구간만 (npAge) → 캐시
- 확인: det.js 상태 해시는 선수단 파일만 옛것으로 돌리면 v1.15b 와 같음 (dc4c02c4dece). 선수단 바뀐 탓만 있음

## v1.15.4 (인종별 얼굴 · 모자 로고 · 판독 리플레이 · 대체 외인)
- 얼굴: 이름으로 출신 추정 (avatar.js avEth → look.eth kr/jp/tw/w/b/l). 피부 AV_SKIN_ETH, 머리색 AV_HAIR_ETH, 눈동자 AV_IRIS (look.ic). 얼굴형·눈·코·입술·머리결이 출신별로 다름. 옛 저장은 look.eth 없으면 fb 로 kr/w
- 모자 로고: TEAM_UNI 에 m(글자)·mc(색) → avCapMark 가 5x7 글자 도트로 찍음 (AV_GLYPH). 실제 구단 모자 이니셜 기준
- 비디오 판독 리플레이 (ui/manager-replay.js): 판독 물을 때 느린 화면, 결과 나오면 SAFE/OUT 도장까지 gif 처럼 반복. 저장 안 함 (L.rp 는 경기 중에만)
- 3D 홈구장 (ui/park3d.js): 펜스 거리·높이, 관중석 구역, 지붕, 조명탑, 주변(강·경기장·아파트·산)을 구장마다 `P3D_PARKS` 숫자 + build 함수로 짓고, 공통 함수(sec·canopy·tower·board·dome·city·hills)로 만듦
  - three.js r186 을 처음 쓸 때 CDN 에서 불러옴. 못 불러오거나 WebGL 이 없으면 도트 구장(pixel-park.js) 그대로
  - 렌더러 하나를 같이 쓰고 2D 캔버스로 복사. 구장은 최근 3개, 그림은 24장까지 기억
  - 프런트 탭: 낮, 드래그·좌우 화살표로 돌림, 가만두면 천천히 돎 (움직임 줄이기 설정이면 안 돎)
  - 경기 중 개입: 밤 경기, 홈 뒤 높은 시점, 주자 있는 베이스에 금색 표시 / 비디오 판독: 1루 쪽·우중간 쪽 낮은 카메라
- 대체 외국인 (manager/frn-temp.js): 외국인 2달↑ 부상이면 프런트가 대체 선수 데려옴 (한 달 10만 달러, KBO 2024 규정). 원래 선수 돌아오면 '복귀 / 대체 선수 정식 계약' 물음, 정식 계약은 외국인 교체 1회로 셈. 시즌 끝나면 대체 선수는 나감 (겨울에 정식 계약 물음)
- 테스트: v1154-replay.js, v1154-frntemp.js <dir> [sign|back] [auto 0|1], v1154-live.js

## v2.2 (외야 세분화 · 판독 신청 후 리플레이 · 직접 플레이 시점)
- 감독 모드 외야: 라인업 자리 좌익수·중견수·우익수 (MGR_FIELD). 선수 p.pos 는 "외야수" 그대로 두고 주 포지션은 p.of
  - mgrPos(p) 화면 표기, mgrPosGroup(pos) 좌·중·우 → 외야수 (시뮬·인원 계산), mgrSamePos, mgrPickOF (능력치로 정함, 무작위 없음)
  - 수비 적합도: 코너 → 중견 6, 중견 → 코너 1, 좌 → 우 3, 우 → 좌 2. 가치 비중 중견 .32 · 우익 .24 · 좌익 .2 (중견은 발, 우익은 어깨)
  - 실제 선수 데이터에 좌익수/중견수/우익수로 적을 수 있음 (KBO 주전급 외야수 대략 넣음). "외야수"면 능력치로 정함
  - 옛 저장: mgrLoad 에서 p.of 채우고 라인업 "외야수" 세 칸을 좌·중·우로 (mgrOfSlots)
- 비디오 판독: 신청 물을 땐 느린 화면 없음 (전력분석팀 말만). 신청한 뒤 결과 화면에서만 리플레이
- 선수 모드 직접 승부 시점 (ui/clutch-play.js): 타석 = 포수 뒤 시점, 마운드 = 중계 시점. 카메라 숫자는 park3d.js P3D_CP 하나로 같이 씀
  - 선수·존·홈플레이트·공 위치를 구장 좌표(m)로 정하고 cpProj 로 찍음. 공은 가까울수록 커짐. 투수 뒷모습 도트 (avatar.js back·backthrow)
  - KBO 구장은 3D 구장(cpb·cpp)을 같은 카메라로 찍어 배경. 고교·해외·3D 못 불러오면 도트 관중석 + 원근 그라운드 (cpGround)
- (v2.2 추가) 외야 포지션 전환 훈련 (manager/outfield.js): 선수 상세 버튼 → p.ofT {to, prog}. 1군 그 자리 선발 1 · 1군 다른 자리 0.5 · 2군 0.75 · 겨울 1, 중견 4달 · 코너 3달, 발·어깨 모자라면 느림. 끝나면 예전 자리는 p.ofx (감점 1)
- (v2.2 추가) 예전 저장 실제 선수 외야 자리를 real-players.js 기준으로 한 번 맞춤 (mgr.ofReal)
- (v2.2 추가) 중계 시점 포수·구심 도트 (avatar.js crouch·ump), 맞으면 타구 카메라 (P3D_CP.cpw, cpHitShow): 결과 종류로 거리·높이, 타이밍으로 방향, 아웃이면 가까운 수비수에게. 그림용 값은 avHash 라 결과 난수 안 건드림

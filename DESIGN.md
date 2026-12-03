---
name: 야구선수 키우기
description: 밤 경기 전광판처럼 어두운 남색 위에 금색 숫자가 켜지는, 한국어 야구 육성 시뮬레이션
colors:
  night-deeper: "#070b14"
  night-deep: "#0b111d"
  dugout-panel: "#121a2a"
  dugout-panel-2: "#172134"
  bench-raise: "#1f2b42"
  bench-raise-2: "#283752"
  chalk-line: "#22304a"
  edge-line: "rgba(255, 255, 255, 0.07)"
  floodlight-text: "#e8ecf4"
  soft-text: "#c3cbdb"
  soft-text-2: "#a9b3c7"
  muted-text: "#8a95ab"
  scoreboard-gold: "#f0b83c"
  scoreboard-gold-bright: "#ffd978"
  scoreboard-gold-deep: "#c98a16"
  gold-tint-bg: "#1f1b12"
  turf-good: "#3ad98b"
  turf-good-2: "#62e2a6"
  error-red: "#ff7b72"
  error-red-2: "#ff5d5d"
  error-red-deep: "#d2534f"
  sky-blue: "#5aa9ff"
  badge-red: "#c43c38"
  paper: "#f2ede1"
  paper-ink: "#1b1b1b"
  paper-soft: "#4a4740"
  paper-red: "#b3261e"
  paper-line: "#c9c1ad"
typography:
  display:
    fontFamily: "Pretendard Variable, Pretendard, -apple-system, Apple SD Gothic Neo, Malgun Gothic, Noto Sans KR, sans-serif"
    fontSize: "36px"
    fontWeight: 900
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "Pretendard Variable, Pretendard, sans-serif"
    fontSize: "26px"
    fontWeight: 900
    letterSpacing: "-0.02em"
  scoreboard-number:
    fontFamily: "Pretendard Variable, Pretendard, sans-serif"
    fontSize: "28px"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-0.02em"
    fontFeature: "tnum"
  title:
    fontFamily: "Pretendard Variable, Pretendard, sans-serif"
    fontSize: "16px"
    fontWeight: 800
  body:
    fontFamily: "Pretendard Variable, Pretendard, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Pretendard Variable, Pretendard, sans-serif"
    fontSize: "12px"
    fontWeight: 600
  newspaper:
    fontFamily: "Batang, Nanum Myeongjo, Noto Serif KR, serif"
    fontSize: "30px"
    fontWeight: 900
    lineHeight: 1.25
rounded:
  xs: "4px"
  sm: "6px"
  md: "8px"
  field: "10px"
  lg: "12px"
  xl: "16px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.scoreboard-gold}"
    textColor: "{colors.night-deep}"
    rounded: "{rounded.lg}"
    padding: "11px 10px"
    typography: "{typography.title}"
  button-secondary:
    backgroundColor: "{colors.bench-raise}"
    textColor: "{colors.floodlight-text}"
    rounded: "{rounded.lg}"
    padding: "11px 10px"
  button-danger:
    backgroundColor: "{colors.badge-red}"
    textColor: "{colors.floodlight-text}"
    rounded: "{rounded.lg}"
  tab:
    backgroundColor: "{colors.night-deep}"
    textColor: "{colors.muted-text}"
    rounded: "{rounded.lg}"
    padding: "8px 4px"
    height: "44px"
  tab-active:
    backgroundColor: "{colors.scoreboard-gold}"
    textColor: "{colors.night-deep}"
  chip:
    backgroundColor: "{colors.bench-raise}"
    textColor: "{colors.floodlight-text}"
    rounded: "{rounded.pill}"
    padding: "2px 9px"
  chip-award:
    backgroundColor: "{colors.scoreboard-gold}"
    textColor: "{colors.night-deep}"
    rounded: "{rounded.pill}"
  input:
    backgroundColor: "{colors.night-deep}"
    textColor: "{colors.floodlight-text}"
    rounded: "{rounded.field}"
    padding: "8px 10px"
  scoreboard-band:
    backgroundColor: "{colors.night-deeper}"
    textColor: "{colors.scoreboard-gold-bright}"
    typography: "{typography.scoreboard-number}"
    padding: "10px 4px"
  mail-letter:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.paper-ink}"
    rounded: "{rounded.md}"
---

# Design System: 야구선수 키우기

## Overview

**Creative North Star: "야간 경기 전광판"**

화면은 불 켜진 밤 야구장이에요. 바탕은 밤하늘 같은 깊은 남색이고, 위쪽에서 조명 두 개가 은은하게 내려와요. 그 위에서 정말 중요한 것만 전광판처럼 금색으로 켜져요. 다음 진행 버튼, 지금 고른 탭, 수상, 시즌의 핵심 숫자가 그래요. 나머지는 흐린 분필선과 한 단계 밝은 남색 칸으로 조용히 정리해요.

밀도는 높아요. 기록·뉴스·메일·반응이 한 화면에 계속 쌓이는 게임이라서, 세상이 반응하는 양을 줄이지 않고 위계로 정리해요. 맨 위에는 1면(성적, 수상, 핵심 숫자 4개)을 두고, 자세한 건 접는 칸에 넣어요. 게임 속 매체(뉴스 포털, 커뮤니티 게시판, 메일 편지지, 신문)만 밝은 종이 톤을 써서 "다른 세상의 화면"처럼 보이게 해요.

장식은 빛 번짐이 아니라 구조로 해요. 금색 줄, 전광판 띠, 고정폭 숫자, 둥근 모서리의 단단한 버튼을 써요. 폰에서 엄지로 누르는 게 기본이고, PC에서는 세 칸(메뉴·본문·피드)으로 넓어져요.

**Key Characteristics:**
- 깊은 남색 바탕, 강조는 금색 하나 (좋음 초록·나쁨 빨강은 상태 표시에만)
- 핵심 숫자는 전광판 띠: 가장 어두운 판 + 위아래 금색 줄 + 밝은 금색 고정폭 숫자
- 금색 버튼·탭은 또렷하고 손에 잡히는 판, 그림자는 아래로만
- 게임 속 매체는 밝은 종이 톤, 그 안의 흐린 글씨도 4.5:1 이상
- 글씨는 Pretendard 한 가족, 굵기 차이로 위계 (최소 12px)

## Colors

밤 경기장 남색 계단 위에 금색 하나를 아껴 켜는 팔레트예요.

### Primary
- **전광판 금색** (scoreboard-gold): 다음 진행 버튼, 고른 탭, 수상 칩, 순위 숫자, 확인 버튼처럼 "지금 이걸 보라"는 곳에만 써요. 금색 버튼의 바탕은 밝은 금색 → 전광판 금색 → 짙은 금색으로 비스듬히 흐르는 그라데이션이에요(글자가 아니라 판에만).
- **밝은 전광판 금색** (scoreboard-gold-bright): 전광판 띠의 숫자, 시즌 목표 달성, OVR 60 이상, 말풍선 용어 제목. 금색보다 한 단계 더 켜진 상태예요.
- **짙은 금색** (scoreboard-gold-deep): 전광판 띠의 위아래 줄, 답할 메일 칸의 윗선, 선택지에 마우스를 올렸을 때의 테두리.

### Secondary
- **잔디 초록** (turf-good / turf-good-2): 좋아진 능력치, 포스트시즌 진출, 리그 상위권 칩, 능력치 막대.
- **경고 빨강** (error-red 계열): 떨어진 능력치, 탈락, 실패. 좋은 일에는 절대 안 써요.
- **배지 빨강** (badge-red): 안 읽은 메일 수, 새 소식 점, 지우기 같은 위험한 버튼. 흰 글씨와 5:1.

### Tertiary
- **밤하늘 파랑** (sky-blue): 배경 왼쪽 위 조명과 그래프의 경쟁자 선. 글자 강조에는 안 써요.

### Neutral
- **가장 깊은 밤** (night-deeper): 페이지 맨 바닥, 전광판 띠, 말풍선 바탕.
- **깊은 밤** (night-deep): 입력칸, 탭 바탕, 금색 판 위의 글자색.
- **더그아웃 판** (dugout-panel / dugout-panel-2): 가운데 본문 칸과 피드 칸의 바탕.
- **벤치 칸** (bench-raise / bench-raise-2): 보조 버튼, 일반 칩, 선택지 버튼처럼 한 단계 떠 있는 칸.
- **분필선** (chalk-line): 표 줄, 접는 칸 구분선, 전광판 띠 안의 칸 나눔.
- **판 가장자리** (edge-line): 판·탭·보조 버튼 둘레의 아주 옅은 흰 테두리.
- **조명 아래 글씨** (floodlight-text): 본문. **흐린 글씨** (soft-text, soft-text-2, muted-text): 설명, 날짜, 표 머리. muted-text가 어두운 판 위 최저선이에요.
- **종이** (paper 계열): 메일 편지지, 감독 모드 신문, 게임 속 포털·게시판. 종이 위 흐린 글씨는 #666보다 밝게 하지 않아요.

### Named Rules
**The One Light Rule.** 한 화면에서 금색 판은 "지금 할 일" 하나와 "지금 있는 곳" 하나까지예요. 금색이 많아지면 전광판이 아니라 간판 거리가 돼요.

**The Red Means Bad Rule.** 빨강은 나쁜 소식과 위험한 버튼에만 써요. 높은 OVR, 좋은 기록은 금색 계단(금색 → 밝은 금색 굵게 → 금색 판)으로 올라가요.

## Typography

**Display Font:** Pretendard Variable (Apple SD Gothic Neo, Malgun Gothic, Noto Sans KR로 대체)
**Body Font:** 같은 가족
**Newspaper Font:** Batang (Nanum Myeongjo, Noto Serif KR로 대체), 감독 모드 신문 제호와 1면 제목에만

**Character:** 한 가족으로 굵기만 바꿔 써요. 900의 굵은 제목은 전광판 글씨, 400 본문은 중계 자막처럼 담담해요. 숫자는 고정폭(tabular)이라 기록이 줄을 맞춰요.

### Hierarchy
- **Display** (900, 36–42px, 자간 -0.03em): 큰 화면 알림 제목(수상, 결정적 순간). 가장 큰 상은 42px에 밝은 금색.
- **Headline** (900, 26px, PC 22px): 게임 이름. 단색 밝은 금색, 그라데이션이나 빛 번짐 없음.
- **Scoreboard Number** (700, 28px, 행간 1.1, 고정폭): 시즌 1면의 핵심 숫자 4개.
- **Title** (800, 16px): 버튼 글씨, 접는 칸 제목, 선수 이름 옆 정보.
- **Body** (400, 14px, 행간 1.5): 뉴스, 댓글, 메일 본문, 설명.
- **Label** (600, 12px): 표 머리, 칩 안 작은 글씨, 날짜. 12px이 최소예요.
- **Newspaper** (Batang 900, 30px, 제호 24px): 감독 모드 신문의 제호와 1면 제목. 종이 위에서만 쓰는 게임 속 매체 글씨예요.

### Named Rules
**The 12px Floor Rule.** 어떤 글씨도 12px보다 작게 쓰지 않아요. 좁으면 글씨를 줄이지 말고 줄을 나누거나 접어요.

**The Solid Letters Rule.** 글자에는 그라데이션·빛 번짐을 쓰지 않아요. 강조는 크기, 굵기, 금색 단색으로만 해요.

## Layout

폰 우선 한 줄 구성이에요. 본문 폭은 최대 480px이고, 760px 아래에서는 탭 줄이 위에 붙고(가로로 밀어서 넘김) 다음 진행 버튼은 화면 아래에 떠 있는 진행 바가 맡아요. 누르는 것은 모두 44px 이상이에요.

760px부터는 넓은 폰·태블릿 배치, 1100px부터는 PC 세 칸(왼쪽 메뉴 170px · 가운데 본문 · 오른쪽 피드 320px, 최대 1440px)이에요. 오른쪽 피드에는 메일·뉴스·팬 반응 요약만 두고, 가운데에 이미 있는 것은 되풀이하지 않아요.

간격은 4px 계단이에요. 묶음 안은 4–8px, 묶음 사이는 12–16px, 큰 칸 사이는 16–24px. 긴 화면은 "1면 + 접는 칸"으로 나눠요. 1면에는 결과와 핵심 숫자만, 세부는 접는 칸(줄로 구분, 44px 제목 줄, 오른쪽에 "열기/접기")에 넣어요.

## Elevation & Depth

판은 평평해요. 깊이는 남색 계단(night-deeper → dugout-panel → bench-raise)과 분필선으로 만들어요. 그림자는 "손에 잡히는 것"에만 아래로 떨어뜨려요. 금색 버튼, 고른 탭, 떠 있는 진행 바, 큰 화면 알림 창이 그래요. 색이 번지는 빛(글로우)은 쓰지 않아요.

### Shadow Vocabulary
- **lift** (`box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4)`): 금색 버튼, 고른 탭, 고른 훈련 칩.
- **shadow-sm** (`box-shadow: 0 4px 14px rgba(0, 0, 0, 0.3)`): 보조 버튼, 선택지 버튼, 신문·포털 같은 게임 속 매체 판.
- **shadow** (`box-shadow: 0 12px 32px rgba(0, 0, 0, 0.38), 0 2px 6px rgba(0, 0, 0, 0.25)`): PC 가운데 본문 칸, 큰 화면 알림, 토스트.

### Named Rules
**The No Halo Rule.** 그림자는 늘 아래로 떨어지고 어두워요. 0 오프셋의 색 그림자(금색 후광)는 쓰지 않아요. 조명은 배경의 은은한 두 빛으로 충분해요.

## Shapes

또렷하게 둥근 모서리예요. 버튼과 탭은 12px, 큰 판은 16px, 작은 칸과 입력칸은 8–10px, 배지·표식은 4–6px, 칩은 완전히 둥근 알약이에요. 카드 안에 카드를 또 넣지 않아요. 안쪽 구분은 줄, 띠, 들여쓴 옆선으로 해요. 전광판 띠처럼 의미 있는 판만 모서리 없이 가로로 꽉 채워요.

## Components

### Buttons
- **Shape:** 또렷하게 둥근 판 (12px)
- **Primary:** 금색 그라데이션 판에 깊은 남색 굵은 글씨(800, 16px), 위쪽에 얇은 하이라이트, 아래로 lift 그림자. 한 화면에 하나가 원칙이에요(다음 진행, 확인).
- **Hover / Focus:** 살짝 밝아지고 1px 떠요. 누르면 제자리로 내려와요. 키보드 포커스는 밝은 금색 2px 바깥선.
- **Secondary:** 벤치 칸 남색 판에 밝은 글씨, 얇은 테두리선.
- **Danger:** 배지 빨강 판. 되돌릴 수 없는 일에만 쓰고, 확인창에서는 "취소"에 먼저 포커스.
- **Choice (메일 답장·선택지):** 벤치 칸 판에 전체 테두리. 마우스를 올리면 테두리가 짙은 금색이 돼요. 고르면 금색 판. 옆줄무늬는 쓰지 않아요.

### Chips
- **Style:** 알약 모양, 벤치 칸 바탕, 13px.
- **State:** 리그 상위권은 잔디 초록 판, 수상·선정은 금색 판에 굵은 남색 글씨.

### Cards / Containers
- **Corner Style:** 16px (PC 가운데 본문 칸, 오른쪽 피드 상자)
- **Background:** 더그아웃 판 + 위쪽에 아주 옅은 빛 그라데이션
- **Shadow Strategy:** PC 가운데 칸만 shadow, 나머지는 평평
- **Border:** 흰색 7% 테두리
- **Internal Padding:** 18px (PC)

### Inputs / Fields
- **Style:** 깊은 밤 바탕, 분필선 테두리, 10px 모서리. 안내 글씨는 muted-text.
- **Focus:** 테두리가 금색이 되고 바깥에 옅은 금색 3px 띠.
- **Checkbox·Radio:** 진짜 입력은 화면에서만 숨기고, 둘러싼 칸이 고른 상태(금색 판)와 키보드 포커스(밝은 금색 바깥선)를 보여 줘요.

### Navigation
- **탭:** 거의 투명한 판(흰색 3%)에 흐린 글씨(700, 14px). 고른 탭은 금색 판에 남색 글씨 + lift. 안 읽은 메일은 빨간 숫자 배지, 새 소식은 빨간 점.
- **폰:** 탭 줄이 화면 위에 붙고 가로로 밀어 넘겨요. 고른 탭은 가운데로 와요.
- **PC:** 왼쪽 세로 메뉴.

### Scoreboard Band (signature)
시즌 1면의 핵심 숫자 4개예요. 가장 깊은 밤 바탕, 위아래 짙은 금색 2px 줄, 칸 사이는 분필선이에요. 숫자는 밝은 금색 28px 고정폭이고, 위에 흐린 12px 이름, 아래에 "리그 N위"가 붙어요(3위 안이면 밝은 금색). 결정적 순간의 LIVE 중계판(어두운 판 + 금색 2px 테두리 + 빨간 LIVE 표시)과 같은 말투예요.

### Phase Steps (signature)
시즌 진행 단계는 점과 선으로 이은 길이에요. 끝난 단계는 채운 점, 다음 단계는 금색 점과 "다음", 탈락하면 "가을야구 탈락"으로 막혀요.

### In-game Media (signature)
뉴스 포털(진한 초록 띠), 커뮤니티 게시판(파란 띠), 메일 편지지, 신문은 밝은 종이 톤이에요. 감독 모드 신문만 제호와 1면 제목에 명조(Batang)를 써요. 실제 매체 이름이나 로고는 쓰지 않아요. 종이 위 흐린 글씨는 #666, 띠 위 글씨는 흰색(4.5:1 이상)이에요.

## Do's and Don'ts

### Do:
- **Do** 강조가 필요하면 금색 계단(scoreboard-gold → scoreboard-gold-bright 굵게 → 금색 판)으로 올려요.
- **Do** 핵심 숫자는 전광판 띠에 고정폭 숫자로 보여 줘요.
- **Do** 긴 화면은 1면 + 접는 칸으로 나누고, 접은 칸 제목에 안에 든 것을 작게 적어요.
- **Do** 누르는 것은 모두 44px 이상, 글씨는 12px 이상으로 해요.
- **Do** 기록 용어(wRC+, FIP 등)는 점선 밑줄 + 말풍선으로 설명해요.

### Don't:
- **Don't** 금색 후광, 0 오프셋 색 그림자 같은 빛 번짐을 쓰지 마세요.
- **Don't** 글자에 그라데이션(background-clip: text)을 쓰지 마세요.
- **Don't** 둥근 칸 한쪽에만 색 줄무늬를 붙이지 마세요. 전체 테두리나 옅은 바탕색으로 해요.
- **Don't** 카드 안에 카드를 넣지 마세요. 안쪽은 줄과 띠로 나눠요.
- **Don't** 좋은 일(높은 OVR, 좋은 기록)에 빨강을 쓰지 마세요.
- **Don't** 12px보다 작은 글씨를 쓰지 마세요.

// =============================================
// real.js : 실제 선수 데이터 읽기 (데이터는 js/data/real-players.js)
// 실제 선수는 나이 차면 사라지고(realActive), 그 자리는 원래 쓰던 가상 이름이 채움
// =============================================

const REAL_BAT = (pos) => pos !== "선발" && pos !== "불펜";

// 한 줄 → [{ name, team, pos, born, ovr, frn, bat }]
function realParse(team, line) {
  return line.split(";").map((s) => {
    const [raw, pos, born, ovr] = s.split("/");
    const frn = raw[0] === "*" ? 1 : raw[0] === "+" ? 2 : 0;
    const ys = raw[0] === "~" ? 1 : 0; // 육성선수
    return { name: frn || ys ? raw.slice(1) : raw, team, pos, born: Number(born), ovr: Number(ovr) || 0, frn, ys, bat: REAL_BAT(pos) };
  });
}

const REAL_ALL = { KBO: REAL_KBO, NPB: REAL_NPB, MLB: REAL_MLB };
const REAL_CACHE = {};
function realList(league) {
  if (!REAL_CACHE[league]) REAL_CACHE[league] = Object.entries(REAL_ALL[league] || {}).flatMap(([team, line]) => realParse(team, line));
  return REAL_CACHE[league];
}

// 은퇴 나이: 선수마다 36~41세 (이름으로 정해서 볼 때마다 같음). 능력 좋은 KBO 선수는 1년 더
function realRetireAge(r) {
  let h = 0;
  for (const c of r.name) h = (h * 31 + c.charCodeAt(0)) % 997;
  return 36 + (h % 6) + (r.ovr >= 68 ? 1 : 0);
}
const realActive = (r, year) => year - r.born <= realRetireAge(r) && year - r.born >= 18;

// 그해 뛰는 실제 선수 이름 하나 (없으면 ""). team 주면 그 구단 선수 먼저, bat 주면 타자/투수만
function realName(league, year, team, bat) {
  const all = realList(league).filter((r) => realActive(r, year) && (bat === undefined || r.bat === bat));
  if (!all.length) return "";
  const mine = team ? all.filter((r) => r.team === team) : [];
  return pick(mine.length ? mine : all).name;
}

// 외국인·아시아쿼터 교체 후보 (감독 모드 front.js mgrSwapForeign). 아시아쿼터는 NPB 30대 선수도 후보
// taken: 지금 리그에 있는 이름들. 같은 자리 먼저, 없으면 타자·투수만 맞춤. 없으면 null
function realForeign(frn, year, bat, pos, taken) {
  const pool = realParse("", frn === 2 ? REAL_ASIA_POOL : REAL_FRN_POOL);
  if (frn === 2)
    pool.push(
      ...realList("NPB")
        .filter((r) => year - r.born >= 30)
        .map((r) => ({ ...r, ovr: 60 })),
    );
  const kbo = new Set(realList("KBO").map((r) => r.name));
  const ok = pool.filter((r) => r.bat === bat && realActive(r, year) && year - r.born <= 35 && !kbo.has(r.name) && !taken.has(r.name));
  if (!ok.length) return null;
  const same = ok.filter((r) => r.pos === pos);
  return pick(same.length ? same : ok);
}

// 가상 이름이 실제 선수와 겹치지 않게 (manager roster.js mgrFreshName)
const REAL_NAME_SET = new Set(Object.keys(REAL_ALL).flatMap((lg) => realList(lg).map((r) => r.name)));

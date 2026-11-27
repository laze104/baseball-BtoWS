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
    return { name: frn ? raw.slice(1) : raw, team, pos, born: Number(born), ovr: Number(ovr) || 0, frn, bat: REAL_BAT(pos) };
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

// 가상 이름이 실제 선수와 겹치지 않게 (manager roster.js mgrFreshName)
const REAL_NAME_SET = new Set(Object.keys(REAL_ALL).flatMap((lg) => realList(lg).map((r) => r.name)));

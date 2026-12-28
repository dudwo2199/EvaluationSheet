// 저장 데이터. 모든 정보는 이 브라우저(localStorage)에만 저장된다.
const KEY = 'judging-app-v1';

export const uid = () => Math.random().toString(36).slice(2, 10);

const group = (name, max, names) => ({ id: uid(), name, max, items: names.map((n) => ({ id: uid(), name: n })) });

// 방과후게임제작심사표 2학기.hwp 의 항목
const fresh = () => ({
  title: '2026학년도 2학기 학교장배 지식재산활용 문화(게임)콘텐츠제작 발표 심사표',
  judges: [],
  teams: [],
  groups: [
    group('발표', 25, ['태도', '구성']),
    group('게임제작', 50, ['기능 완성도', '기술성', '비주얼 완성도', '기획·게임성']),
    group('참여도', 25, ['KGStore', '방과후 출결']),
  ],
  bonusMax: 5,
  grades: 'A,B,C,D,E,F',
});

export function normalize(data) {
  const base = fresh();
  return {
    title: data.title ?? base.title,
    judges: data.judges ?? base.judges,
    teams: data.teams ?? base.teams,
    groups: (data.groups ?? base.groups).map((g) => ({ ...g, max: g.max ?? g.items.reduce((s, i) => s + (i.max ?? 0), 0) })),
    bonusMax: data.bonusMax ?? base.bonusMax,
    grades: typeof data.grades === 'string' ? data.grades : base.grades,
  };
}

export function load() {
  const raw = localStorage.getItem(KEY);
  if (!raw) return fresh();
  try {
    return normalize(JSON.parse(raw));
  } catch {
    // 읽을 수 없는 저장본은 덮어쓰기 전에 따로 보관한다
    localStorage.setItem(KEY + '-broken', raw);
    return fresh();
  }
}

export const save = (state) => localStorage.setItem(KEY, JSON.stringify(state));

export const allItems = (state) => state.groups.flatMap((g) => g.items);
export const totalMax = (state) => state.groups.reduce((s, g) => s + g.max, 0);

export const memberText = (team) => team.members.map((m) => `${m.name}(${m.sid})`).join(',');
export const presenterText = (team) => team.members.filter((m) => m.presenter).map((m) => m.name || m.sid).join(',');

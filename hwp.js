// 심사표 HWP 만들기. 원본 심사표처럼 A4 가로, 심사위원마다 한 쪽에 10팀.
import { allItems, totalMax, memberText, presenterText } from './data.js';

const CDN = 'https://cdn.jsdelivr.net/npm/@rhwp/core@0.9.3/';
const TEAMS_PER_PAGE = 10;
const GRAY = '#d9d9d9';
const LINE = { type: 1, width: 4, color: '#000000' }; // 검정 실선, 기본보다 굵게
const BORDERS = { borderLeft: LINE, borderRight: LINE, borderTop: LINE, borderBottom: LINE };

let library;
function loadLibrary() {
  library ??= (async () => {
    const lib = await import(CDN + 'rhwp.js');
    await lib.default({ module_or_path: CDN + 'rhwp_bg.wasm' });
    const ctx = document.createElement('canvas').getContext('2d');
    globalThis.measureTextWidth = (font, text) => { ctx.font = font; return ctx.measureText(text).width; };
    return lib;
  })().catch((e) => { library = undefined; throw e; });
  return library;
}

const chunk = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

function writer(doc) {
  const last = () => doc.getParagraphCount(0) - 1;
  let started = false;

  return {
    newPage() {
      if (started) doc.insertPageBreak(0, last(), 0);
      started = true;
    },

    line(text, { align = 'left', size = 10, bold = false } = {}) {
      const p = last();
      doc.insertText(0, p, 0, text);
      doc.applyCharFormat(0, p, 0, text.length, JSON.stringify({ fontSize: size * 100, bold }));
      doc.applyParaFormat(0, p, JSON.stringify({ alignment: align }));
      doc.splitParagraph(0, p, text.length);
    },

    // cells: { row, col, rowSpan?, colSpan?, text, bold?, shade? }  — 병합된 칸은 왼쪽 위만 적는다
    table(widths, heights, cells) {
      const made = JSON.parse(doc.createTableEx(JSON.stringify({
        sectionIdx: 0, paraIdx: last(), charOffset: 0, treatAsChar: true,
        rowCount: heights.length, colCount: widths.length, colWidths: widths, rowHeights: heights,
      })));
      const { paraIdx, controlIdx } = made;
      for (const c of cells) {
        if ((c.rowSpan ?? 1) === 1 && (c.colSpan ?? 1) === 1) continue;
        doc.mergeTableCells(0, paraIdx, controlIdx, c.row, c.col, c.row + (c.rowSpan ?? 1) - 1, c.col + (c.colSpan ?? 1) - 1);
      }
      // 병합 뒤 칸 번호는 남은 칸을 행 우선으로 센 순서다
      [...cells].sort((a, b) => a.row - b.row || a.col - b.col).forEach((c, index) => {
        const fill = c.shade ? { fillType: 'solid', fillColor: GRAY } : {};
        doc.setCellProperties(0, paraIdx, controlIdx, index, JSON.stringify({ ...BORDERS, ...fill }));
        const text = String(c.text ?? '');
        if (!text) return;
        // '|' 를 적은 곳에서 줄을 바꾼다. 칸 안의 한 줄이 문단 하나다.
        text.split('|').forEach((part, p) => {
          if (p > 0) doc.splitParagraphInCell(0, paraIdx, controlIdx, index, p - 1, doc.getCellParagraphLength(0, paraIdx, controlIdx, index, p - 1));
          if (part) {
            doc.insertTextInCell(0, paraIdx, controlIdx, index, p, 0, part);
            doc.applyCharFormatInCell(0, paraIdx, controlIdx, index, p, 0, part.length, JSON.stringify({ fontSize: 900, bold: !!c.bold }));
          }
          doc.applyParaFormatInCell(0, paraIdx, controlIdx, index, p, JSON.stringify({ alignment: 'center' }));
        });
      });
      // splitParagraph 는 표까지 다음 문단으로 옮기므로 새 문단을 뒤에 붙인다
      if (last() === paraIdx) doc.insertParagraph(0, paraIdx + 1);
    },
  };
}

function judgeSheet(out, state, judge) {
  const items = allItems(state);
  const groups = state.groups.filter((g) => g.items.length);
  const itemWidth = Math.floor(31614 / Math.max(items.length, 1));
  const widths = [3929, 6425, 8322, 13075, 5152, ...items.map(() => itemWidth), 4215, 5347];
  const numbered = state.teams.map((team, i) => ({ team, no: i + 1 }));

  for (const page of chunk(numbered, TEAMS_PER_PAGE)) {
    out.newPage();
    // 원본처럼 제목과 심사위원 확인란은 심사위원마다 첫 쪽에만 넣는다
    if (page[0].no === 1) {
      out.line(state.title, { align: 'center', size: 16, bold: true });
      out.line(`심사위원:  ${judge.name} (인)`, { align: 'right', size: 12 });
    }
    out.line(`배점: ${state.grades}`);

    const cells = [];
    const tall = (col, text) => cells.push({ row: 0, col, rowSpan: 2, text, bold: true });
    ['연번', '프로젝트명', '팀명', '팀원', '발표자'].forEach((t, col) => tall(col, t));
    let col = 5;
    for (const g of groups) {
      cells.push({ row: 0, col, colSpan: g.items.length, text: `${g.name} (총: ${g.max})`, bold: true });
      for (const item of g.items) cells.push({ row: 1, col: col++, text: item.name, bold: true });
    }
    tall(col, `가산점 (${state.bonusMax})`);
    tall(col + 1, `총점 (${totalMax(state)}+${state.bonusMax})`);

    page.forEach(({ team, no }, i) => {
      // 점수·가산점·총점 칸은 심사위원이 적도록 비워 둔다
      const values = [no, team.project, team.name, memberText(team), presenterText(team),
        ...items.map(() => ''), '', ''];
      values.forEach((text, c) => cells.push({ row: i + 2, col: c, text }));
    });

    // 머리글 두 줄과 총점 열은 회색
    for (const c of cells) c.shade = c.row < 2 || c.col === widths.length - 1;

    out.table(widths, [2200, 2600, ...page.map(() => 3800)], cells);
  }
}

export async function buildHwp(state, judgeId) {
  if (!state.judges.length || !state.teams.length) throw new Error('심사원과 참가팀을 먼저 등록해 주세요.');
  const lib = await loadLibrary();
  const doc = lib.HwpDocument.createEmpty();
  try {
    doc.createBlankDocument();
    doc.setPageDef(0, JSON.stringify({
      width: 59528, height: 84188, landscape: true,
      marginLeft: 2835, marginRight: 2835, marginTop: 1417, marginBottom: 1417,
      marginHeader: 0, marginFooter: 0, marginGutter: 0,
    }));
    doc.beginBatch(); // 칸마다 쪽 배치를 다시 계산하지 않는다
    const out = writer(doc);
    for (const judge of state.judges) {
      if (!judgeId || judge.id === judgeId) judgeSheet(out, state, judge);
    }
    doc.endBatch();
    return doc.exportHwp();
  } finally {
    doc.free();
  }
}

// 저장할 파일을 그대로 그려 쪽마다 SVG 문자열로 돌려준다
export async function previewHwp(state, judgeId) {
  const bytes = await buildHwp(state, judgeId);
  const lib = await loadLibrary();
  const doc = new lib.HwpDocument(bytes);
  try {
    return Array.from({ length: doc.pageCount() }, (_, i) => doc.renderPageSvg(i));
  } finally {
    doc.free();
  }
}

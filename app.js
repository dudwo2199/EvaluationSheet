import { buildHwp, previewHwp } from './hwp.js';
import { uid, load, save, normalize, allItems, totalMax, memberText, presenterText } from './data.js';

let state = load();
let tab = 'judges';
let judgeEdit = null; // 수정 중인 심사원 id
let draft = null;     // 등록·수정 중인 팀

const $ = (sel) => document.querySelector(sel);
const view = $('#view');
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const newDraft = () => ({ id: null, project: '', name: '', members: [{ sid: '', name: '', presenter: true }] });

function commit() {
  save(state);
  render();
}

const views = {
  judges() {
    const editing = state.judges.find((j) => j.id === judgeEdit);
    return `<section><h2>심사원 ${editing ? '수정' : '등록'}</h2>
      <form data-form="judge" class="row">
        <input name="name" placeholder="이름" required value="${esc(editing?.name)}">
        <button class="primary">${editing ? '저장' : '등록'}</button>
        ${editing ? '<button type="button" data-act="cancelJudge">취소</button>' : ''}
      </form></section>
      <section><h2>심사원 목록 (${state.judges.length}명)</h2>
      <table><tr><th>이름</th><th>관리</th></tr>${state.judges.map((j) => `<tr><td>${esc(j.name)}</td><td>
        <button data-act="editJudge" data-id="${j.id}">수정</button>
        <button class="danger" data-act="delJudge" data-id="${j.id}">삭제</button></td></tr>`).join('')}</table></section>`;
  },

  teams() {
    draft ??= newDraft();
    return `<section><h2>참가팀 ${draft.id ? '수정' : '등록'}</h2>
      <form data-form="team">
        <div class="row">
          <input data-draft="project" placeholder="프로젝트명" required value="${esc(draft.project)}">
          <input data-draft="name" placeholder="팀명" required value="${esc(draft.name)}">
        </div>
        ${draft.members.map((m, i) => `<div class="row">
          <input class="short" data-member="sid" data-i="${i}" placeholder="학번 (필수)" required inputmode="numeric" value="${esc(m.sid)}">
          <input class="short" data-member="name" data-i="${i}" placeholder="이름" required value="${esc(m.name)}">
          <label><input type="radio" name="presenter" data-i="${i}" ${m.presenter ? 'checked' : ''}> 발표자</label>
          ${draft.members.length > 1 ? `<button type="button" class="danger" data-act="delMember" data-i="${i}">팀원 삭제</button>` : ''}
        </div>`).join('')}
        <div class="row">
          <button type="button" data-act="addMember">팀원 추가</button>
          <button class="primary">${draft.id ? '저장' : '팀 등록'}</button>
          ${draft.id ? '<button type="button" data-act="cancelTeam">취소</button>' : ''}
        </div>
      </form></section>
      <section><h2>참가팀 목록 (${state.teams.length}팀)</h2><div class="scroll">
      <table><tr><th>연번</th><th>프로젝트명</th><th>팀명</th><th>팀원</th><th>발표자</th><th>관리</th></tr>
      ${state.teams.map((t, i) => `<tr><td>${i + 1}</td><td>${esc(t.project)}</td><td>${esc(t.name)}</td><td>${esc(memberText(t))}</td><td>${esc(presenterText(t))}</td><td>
        <button data-act="editTeam" data-id="${t.id}">수정</button>
        <button class="danger" data-act="delTeam" data-id="${t.id}">삭제</button></td></tr>`).join('')}</table></div></section>`;
  },

  criteria() {
    return `<p class="muted">이름에 | 를 넣으면 HWP 표에서 그 자리에 줄이 바뀝니다. 예: KG|Store</p>
      ${state.groups.map((g) => `<section>
        <div class="row"><input data-change="groupName" data-group="${g.id}" value="${esc(g.name)}" aria-label="분류 이름">
          총 <input class="num" type="number" min="0" data-change="groupMax" data-group="${g.id}" value="${g.max}" aria-label="분류 배점">점
          <button class="danger" data-act="delGroup" data-group="${g.id}">분류 삭제</button></div>
        ${g.items.map((i) => `<div class="row">
          <input data-change="itemName" data-item="${i.id}" value="${esc(i.name)}" aria-label="항목 이름">
          <button class="danger" data-act="delItem" data-item="${i.id}">삭제</button></div>`).join('')}
        <button data-act="addItem" data-group="${g.id}">항목 추가</button></section>`).join('')}
      <section><div class="row"><button data-act="addGroup">분류 추가</button><strong>전체 배점 ${totalMax(state)}점</strong></div>
        <div class="row">가산점 <input class="num" type="number" min="0" data-change="bonusMax" value="${state.bonusMax}">점</div>
        <div class="row">배점 등급 <input data-change="grades" value="${esc(state.grades)}" aria-label="배점 등급"></div></section>`;
  },

  result() {
    return `<section><h2>HWP 저장</h2>
        <p>참가팀 ${state.teams.length}팀, 심사원 ${state.judges.length}명의 심사표를 만듭니다. 점수 칸은 비워 둡니다.</p>
        <div class="row">
        <select id="exportJudge" data-change="exportJudge"><option value="">전체 심사원</option>${state.judges.map((j) => `<option value="${j.id}">${esc(j.name)}</option>`).join('')}</select>
        <button class="primary" data-act="exportHwp">HWP 저장</button>
        <button data-act="preview">미리보기</button></div>
        <div id="preview"></div></section>
      <section><h2>백업</h2><div class="row">
        <button data-act="backup">백업 파일 저장</button>
        <label>백업 불러오기 <input type="file" accept=".json" data-change="restore"></label></div>
        <p class="muted">데이터는 이 브라우저에만 저장됩니다. 다른 PC로 옮길 때 백업 파일을 사용하세요.</p></section>`;
  },
};

function render() {
  $('#title').textContent = state.title;
  document.title = state.title;
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  view.innerHTML = views[tab]();
}

export function download(bytes, name, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([bytes], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const findItem = (id) => allItems(state).find((i) => i.id === id);

const actions = {
  editTitle() {
    const title = prompt('제목', state.title)?.trim();
    if (title) { state.title = title; commit(); }
  },
  editJudge({ id }) { judgeEdit = id; render(); },
  cancelJudge() { judgeEdit = null; render(); },
  delJudge({ id }) {
    if (!confirm('이 심사원을 삭제할까요?')) return;
    state.judges = state.judges.filter((j) => j.id !== id);
    if (judgeEdit === id) judgeEdit = null;
    commit();
  },
  addMember() { draft.members.push({ sid: '', name: '', presenter: false }); render(); },
  delMember({ i }) {
    draft.members.splice(Number(i), 1);
    if (!draft.members.some((m) => m.presenter)) draft.members[0].presenter = true;
    render();
  },
  editTeam({ id }) { draft = structuredClone(state.teams.find((t) => t.id === id)); render(); scrollTo(0, 0); },
  cancelTeam() { draft = null; render(); },
  delTeam({ id }) {
    if (!confirm('이 팀을 삭제할까요?')) return;
    state.teams = state.teams.filter((t) => t.id !== id);
    if (draft?.id === id) draft = null;
    commit();
  },
  addGroup() { state.groups.push({ id: uid(), name: '새 분류', max: 0, items: [] }); commit(); },
  delGroup({ group }) {
    if (!confirm('이 분류와 안의 항목을 삭제할까요?')) return;
    state.groups = state.groups.filter((g) => g.id !== group);
    commit();
  },
  addItem({ group }) { state.groups.find((g) => g.id === group).items.push({ id: uid(), name: '새 항목' }); commit(); },
  delItem({ item }) {
    if (!confirm('이 항목을 삭제할까요?')) return;
    for (const g of state.groups) g.items = g.items.filter((i) => i.id !== item);
    commit();
  },
  backup() {
    download(JSON.stringify(state, null, 2), '심사데이터.json', 'application/json');
  },
  async preview(_, button) {
    const box = $('#preview');
    const judgeId = $('#exportJudge').value;
    button.disabled = true;
    box.textContent = '미리보기를 만드는 중입니다…';
    try {
      const pages = await previewHwp(state, judgeId || null);
      // 만드는 사이에 선택이 바뀌었으면 버린다
      if (!box.isConnected || $('#exportJudge').value !== judgeId) return;
      // 쪽마다 img 로 넣어야 SVG 안의 id 가 서로 겹치지 않는다
      box.innerHTML = `<p class="muted">총 ${pages.length}쪽. 한글에서 여는 모양과 글꼴·줄바꿈이 조금 다를 수 있습니다.</p>`
        + pages.map((svg, i) => `<img class="page" alt="${i + 1}쪽" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}">`).join('');
    } catch (e) {
      console.error(e);
      box.textContent = '미리보기를 만들지 못했습니다: ' + (e.message ?? e);
    } finally {
      button.disabled = false;
    }
  },
  async exportHwp(_, button) {
    const judgeId = $('#exportJudge').value;
    button.disabled = true;
    try {
      download(await buildHwp(state, judgeId || null), '심사표.hwp', 'application/x-hwp');
    } catch (e) {
      console.error(e);
      alert('HWP 파일을 만들지 못했습니다: ' + (e.message ?? e));
    } finally {
      button.disabled = false;
    }
  },
};

const changes = {
  exportJudge() { $('#preview').textContent = ''; },
  groupName(el) { state.groups.find((g) => g.id === el.dataset.group).name = el.value.trim(); commit(); },
  groupMax(el) { state.groups.find((g) => g.id === el.dataset.group).max = Math.max(Number(el.value) || 0, 0); commit(); },
  itemName(el) { findItem(el.dataset.item).name = el.value.trim(); commit(); },
  bonusMax(el) { state.bonusMax = Math.max(Number(el.value) || 0, 0); commit(); },
  grades(el) { state.grades = el.value.trim(); commit(); },
  async restore(el) {
    const file = el.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!Array.isArray(data.judges) || !Array.isArray(data.teams)) throw new Error('심사데이터 파일이 아닙니다.');
      if (!confirm('지금 저장된 데이터를 이 파일 내용으로 바꿀까요?')) return;
      state = normalize(data);
      draft = judgeEdit = null;
      commit();
    } catch (e) {
      alert('불러오지 못했습니다: ' + e.message);
    }
  },
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('button');
  if (!el) return;
  if (el.dataset.tab) { tab = el.dataset.tab; render(); }
  else if (el.dataset.act) actions[el.dataset.act](el.dataset, el);
});

view.addEventListener('input', (e) => {
  const { draft: field, member, i } = e.target.dataset;
  if (field) draft[field] = e.target.value;
  if (member) draft.members[i][member] = e.target.value;
});

view.addEventListener('change', (e) => {
  const el = e.target;
  if (el.name === 'presenter') draft.members.forEach((m, i) => { m.presenter = i === Number(el.dataset.i); });
  if (el.dataset.change) changes[el.dataset.change](el);
});

view.addEventListener('submit', (e) => {
  e.preventDefault();
  if (e.target.dataset.form === 'judge') {
    const name = e.target.elements.name.value.trim();
    if (!name) return;
    const editing = state.judges.find((j) => j.id === judgeEdit);
    if (editing) editing.name = name;
    else state.judges.push({ id: uid(), name });
    judgeEdit = null;
  } else {
    const team = {
      id: draft.id ?? uid(),
      project: draft.project.trim(),
      name: draft.name.trim(),
      members: draft.members.map((m) => ({ sid: m.sid.trim(), name: m.name.trim(), presenter: m.presenter })),
    };
    if (!team.project || !team.name || team.members.some((m) => !m.sid || !m.name)) {
      alert('프로젝트명, 팀명, 팀원의 학번과 이름을 모두 입력해 주세요.');
      return;
    }
    const at = state.teams.findIndex((t) => t.id === team.id);
    if (at < 0) state.teams.push(team);
    else state.teams[at] = team;
    draft = null;
  }
  commit();
});

render();

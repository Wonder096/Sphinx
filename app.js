let tabs = [];
let activeTabId = null;
let landingPage = 0;
let state = null;

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

const show = (selector) => $(selector).classList.remove("hidden");
const hide = (selector) => $(selector).classList.add("hidden");

function safeInt(value, fallback = 0) {
  const parsed = parseInt(value, 10);
  return isNaN(parsed) ? fallback : parsed;
}

function escapeHTML(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function nowText() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  const date = [d.getFullYear(), p(d.getMonth() + 1), p(d.getDate())].join("-");
  const time = [p(d.getHours()), p(d.getMinutes()), p(d.getSeconds())].join(":");
  return `${date} ${time}`;
}

const isDarkTheme = () => document.documentElement.dataset.theme === "dark";

function renderThemeToggle() {
  const isDark = isDarkTheme();
  $("#themeToggle").setAttribute("aria-checked", isDark);
  $("#themeToggle .theme-state").textContent = isDark ? "ON" : "OFF";
}

function toggleTheme() {
  const theme = isDarkTheme() ? "light" : "dark";
  document.documentElement.dataset.theme = theme;
  localStorage.setItem(THEME_KEY, theme);
  renderThemeToggle();
}

async function copyText(text, successMessage) {
  try {
    await navigator.clipboard.writeText(text);
    alert(successMessage);
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.className = "copy-helper";
    document.body.appendChild(area);
    area.select();
    const copied = document.execCommand("copy");
    area.remove();
    alert(copied ? successMessage : "복사에 실패했습니다.");
  }
}

function downloadFile(href, filename) {
  const link = document.createElement("a");
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function parseToken(token) {
  const text = token.toLowerCase().replace(/\s+/g, "");
  if (!text) throw new Error("입력이 비어 있어요");

  const match = text.match(/^(\d+)(.*)$/);
  if (!match) throw new Error("등수 숫자가 필요해요");

  const rank = safeInt(match[1]);
  if (rank < 1 || rank > 8) throw new Error("등수는 1~8만 가능해요");

  const suffix = match[2];
  return {
    rank,
    re: suffix.includes("ㄹ") || suffix.includes("리"),
    x: suffix.includes("ㅊ") || suffix.includes("초"),
  };
}

function scoreFrom({ rank, re, x }) {
  const { goalPoints, retaPoints, xPoints } = state.settings;
  if (x) return safeInt(xPoints);
  return safeInt((re ? retaPoints : goalPoints)[rank]);
}

function rankLabel({ rank, re, x }) {
  if (x) return `${rank}등 초사`;
  if (re) return `${rank}등 리타`;
  return `${rank}등`;
}

const isRedSlot = (index) => index < TEAM_SIZE;

function sumScores(players, scores) {
  return players.reduce((sum, name) => sum + safeInt(scores[name]), 0);
}

function getTeamTotals(scores) {
  return {
    red: sumScores(state.players.slice(0, TEAM_SIZE), scores),
    blue: sumScores(state.players.slice(TEAM_SIZE), scores),
  };
}

function getRanking() {
  return state.players
    .map((name, i) => ({ name, score: safeInt(state.totals[name]), isRed: isRedSlot(i) }))
    .sort((a, b) => b.score - a.score);
}

function recalculateHistory() {
  const totals = Object.fromEntries(state.players.map((name) => [name, 0]));

  state.history.forEach((round) => {
    round.delta = {};
    state.players.forEach((name, i) => {
      const score = scoreFrom(round.parsed[i]);
      round.delta[name] = score;
      totals[name] += score;
    });
  });

  state.totals = totals;
  saveState();
  render();
}

const getMode = () => MODES[state.mode];

function copyPointSettings() {
  return {
    goalPoints: { ...SETTINGS.goalPoints },
    retaPoints: { ...SETTINGS.retaPoints },
    xPoints: SETTINGS.xPoints,
  };
}

function createState(mode, players = Array(MODES[mode].rosterSize).fill("")) {
  return { mode, players, totals: {}, history: [], mapGroup: DEFAULT_MAP_GROUP, settings: copyPointSettings() };
}

function normalizeState(data, mode) {
  const result = createState(mode);
  if (Array.isArray(data?.players)) {
    result.players = result.players.map((_, i) => String(data.players[i] ?? ""));
  }
  if (data?.totals && typeof data.totals === "object") result.totals = data.totals;
  if (Array.isArray(data?.history)) result.history = data.history;
  if (data?.settings?.goalPoints && data.settings.retaPoints) result.settings = data.settings;
  if (MAP_GROUPS[data?.mapGroup]) result.mapGroup = data.mapGroup;
  return result;
}

function saveState() {
  if (activeTabId) localStorage.setItem(STATE_PREFIX + activeTabId, JSON.stringify(state));
}

function isRegistered() {
  const names = state.players.map((name) => name.trim());
  return names.every(Boolean) && new Set(names).size === names.length;
}

const isFinished = () => state.history.length >= SETTINGS.totalGames;
const getRemainingGames = () => Math.max(0, SETTINGS.totalGames - state.history.length);

function syncTotals() {
  state.totals = Object.fromEntries(
    state.players.map((name) => [name, safeInt(state.totals[name])])
  );
}

const getActiveTab = () => tabs.find((tab) => tab.id === activeTabId);
const getActiveTabName = () => getActiveTab()?.name || "점수판";

function showLanding() {
  renderLandingTabs();
  show("#landingView");
  hide("#mainAppView");
  document.body.classList.remove("in-app");
}

function showApp() {
  hide("#landingView");
  show("#mainAppView");
  document.body.classList.add("in-app");
}

function initTabs() {
  try {
    const saved = JSON.parse(localStorage.getItem(TABS_KEY));
    tabs = Array.isArray(saved) ? saved : [];
  } catch {
    tabs = [];
  }

  activeTabId = localStorage.getItem(ACTIVE_TAB_KEY);
  if (!getActiveTab()) activeTabId = null;
  openActiveTab();
}

function saveTabs() {
  localStorage.setItem(TABS_KEY, JSON.stringify(tabs));
  if (activeTabId) localStorage.setItem(ACTIVE_TAB_KEY, activeTabId);
  else localStorage.removeItem(ACTIVE_TAB_KEY);
}

function openActiveTab() {
  renderTabs();
  if (!activeTabId) return showLanding();

  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(STATE_PREFIX + activeTabId));
  } catch {}
  state = normalizeState(saved, getActiveTab().mode || "occ");
  showApp();
  render();
}

function selectTab(id) {
  activeTabId = id;
  saveTabs();
  openActiveTab();
}

function createTab(mode, players) {
  const id = `tab_${Date.now()}`;
  tabs.push({ id, name: `${tabs.length + 1}번째 ${MODES[mode].tabTitle}`, mode });
  activeTabId = id;
  saveTabs();

  state = createState(mode, players);
  saveState();

  showApp();
  renderTabs();
  render();
}

function renameTab(tab) {
  const name = prompt("새로운 점수판 이름을 입력해주세요:", tab.name)?.trim();
  if (!name) return;
  tab.name = name;
  saveTabs();
  renderTabs();
}

function deleteTab(tab) {
  if (!confirm(`'${tab.name}' 탭을 정말 삭제하시겠습니까?\n삭제된 데이터는 복구할 수 없습니다.`)) return;

  localStorage.removeItem(STATE_PREFIX + tab.id);
  tabs = tabs.filter((t) => t.id !== tab.id);
  selectTab(activeTabId === tab.id ? tabs[0]?.id ?? null : activeTabId);
}

function createElement(tag, className, text = "") {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
}

function createTabElement(tab) {
  const el = createElement("div", `tab ${tab.id === activeTabId ? "active" : ""}`);

  const name = createElement("span", "tab-name", tab.name);
  name.title = "더블클릭하여 이름 변경";
  name.onclick = () => { if (tab.id !== activeTabId) selectTab(tab.id); };
  name.ondblclick = () => renameTab(tab);

  const close = createElement("button", "tab-close", "×");
  close.onclick = () => deleteTab(tab);

  el.append(name, close);
  return el;
}

function renderLandingTabs() {
  const pageCount = Math.max(1, Math.ceil(tabs.length / LANDING_TABS_PER_PAGE));
  landingPage = Math.min(Math.max(landingPage, 0), pageCount - 1);

  const start = landingPage * LANDING_TABS_PER_PAGE;
  const tabButtons = tabs.slice(start, start + LANDING_TABS_PER_PAGE).map((tab) => {
    const button = createElement("button", "ghost landing-tab", tab.name);
    button.title = tab.name;
    button.onclick = () => selectTab(tab.id);
    return button;
  });

  const pageButtons = Array.from({ length: pageCount }, (_, page) => {
    const isActive = page === landingPage;
    const button = createElement("button", `ghost pager-number ${isActive ? "active" : ""}`, page + 1);
    if (isActive) button.setAttribute("aria-current", "page");
    button.onclick = () => goToLandingPage(page);
    return button;
  });

  $("#landingTabs").classList.toggle("hidden", !tabs.length);
  $("#landingTabs").classList.toggle("has-pages", pageCount > 1);
  $("#landingTabList").replaceChildren(...tabButtons);
  $("#landingPages").replaceChildren(...pageButtons);
  $("#landingPrev").disabled = landingPage === 0;
  $("#landingNext").disabled = landingPage === pageCount - 1;
}

function goToLandingPage(page) {
  landingPage = page;
  renderLandingTabs();
}

function renderTabs() {
  const home = createElement("button", "tab-home", "🏠 처음으로");
  home.onclick = showLanding;

  const add = createElement("button", "tab-add", "➕ 추가");
  add.onclick = () => selectTab(null);

  $("#tabsContainer").replaceChildren(home, ...tabs.map(createTabElement), add);
}

function registerPlayers() {
  const names = $$("#playerInputs input").map((input) => input.value.trim());

  if (names.some((name) => !name)) return alert("닉네임을 모두 입력해주세요.");
  if (new Set(names).size !== names.length) {
    return alert("중복된 닉네임이 있습니다. 다르게 설정해주세요.");
  }

  const oldNames = state.players;
  const renameKeys = (scores) =>
    Object.fromEntries(names.map((name, i) => [name, safeInt(scores?.[oldNames[i]])]));

  state.totals = renameKeys(state.totals);
  state.history = state.history.map((round) => ({ ...round, delta: renameKeys(round.delta) }));
  state.players = names;
  saveState();
  render();
}

function editPlayers() {
  show("#registerCard");
  hide("#mainBoard");
  hide("#editPlayers");
  $("#playerInputs input").focus();
}

function getSelectedMap() {
  const map = $("#mapSelect").value;
  if (map !== RANDOM_MAP) return map;

  const randomMap = $("#randomMapSelect").value;
  return randomMap && `${RANDOM_MAP} - ${randomMap}`;
}

function selectMapGroup(group) {
  if (group === state.mapGroup) return;
  state.mapGroup = group;
  saveState();
  renderMapPicker();
}

function fillMapSelect(selector, maps) {
  const select = $(selector);
  const selected = select.value;
  select.replaceChildren(select.options[0], ...maps.map((map) => new Option(map, map)));
  select.value = maps.includes(selected) ? selected : "";
}

function renderMapPicker() {
  const { mapGroupSuffix, hasRandomMap } = getMode();
  const { maps, hasRandomMap: groupHasRandomMap } = MAP_GROUPS[state.mapGroup];
  const canUseRandom = hasRandomMap && groupHasRandomMap;

  const buttons = Object.entries(MAP_GROUPS).map(([group, { label }]) => {
    const isActive = group === state.mapGroup;
    const button = createElement(
      "button",
      `map-group-btn map-group-${group} ${isActive ? "active" : ""}`,
      label + mapGroupSuffix
    );
    button.setAttribute("aria-pressed", isActive);
    button.onclick = () => selectMapGroup(group);
    return button;
  });
  $("#mapGroups").replaceChildren(...buttons);

  fillMapSelect("#mapSelect", canUseRandom ? [RANDOM_MAP, ...maps] : maps);
  fillMapSelect("#randomMapSelect", canUseRandom ? maps : []);
  onMapChange();
}

function onMapChange() {
  const isRandom = $("#mapSelect").value === RANDOM_MAP;
  $("#randomMapSelect").classList.toggle("hidden", !isRandom);
  if (!isRandom) $("#randomMapSelect").value = "";
  updateAddButton();
}

function updateAddButton() {
  const allFilled = $$("#scoreInputs input").every((input) => input.value.trim());
  $("#addRound").disabled = !isRegistered() || isFinished() || !allFilled || !getSelectedMap();
}

function clearScoreInputs() {
  const inputs = $$("#scoreInputs input");
  inputs.forEach((input) => { input.value = ""; });
  inputs[0]?.focus();
  updateAddButton();
}

function findDuplicateRanks(parsed) {
  const namesByRank = {};
  parsed.forEach(({ rank }, i) => {
    (namesByRank[rank] ??= []).push(state.players[i]);
  });
  return Object.entries(namesByRank)
    .filter(([, names]) => names.length > 1)
    .map(([rank, names]) => `${rank}등: ${names.join(", ")}`)
    .join("\n");
}

function addRound() {
  const tokens = $$("#scoreInputs input").map((input) => input.value.trim());

  let parsed;
  try {
    parsed = tokens.map(parseToken);
  } catch (e) {
    return alert(`입력값을 확인해주세요: ${e.message}`);
  }

  const duplicates = findDuplicateRanks(parsed);
  if (duplicates) return alert(`등수가 중복되었습니다!\n${duplicates}`);

  const delta = {};
  state.players.forEach((name, i) => {
    delta[name] = scoreFrom(parsed[i]);
    state.totals[name] = safeInt(state.totals[name]) + delta[name];
  });
  state.history.push({ ts: nowText(), map: getSelectedMap(), tokens, parsed, delta });
  saveState();

  $("#mapSelect").value = "";
  onMapChange();
  render();
}

function undoRound() {
  if (!state.history.length) return alert("되돌릴 기록이 없습니다.");
  if (!confirm("마지막 1판의 기록을 삭제하시겠습니까?")) return;

  const { delta } = state.history.pop();
  state.players.forEach((name) => {
    state.totals[name] = safeInt(state.totals[name]) - safeInt(delta?.[name]);
  });
  saveState();
  render();
}

function deleteRound(index) {
  if (!confirm(`${index + 1}판 기록을 삭제하시겠습니까?`)) return;
  state.history.splice(index, 1);
  recalculateHistory();
}

function resetAll() {
  if (!confirm("현재 점수판의 모든 데이터를 초기화하시겠습니까?")) return;
  state = createState(state.mode);
  saveState();
  render();
}

function render() {
  if (!activeTabId) return;
  const registered = isRegistered();

  $("#registerHint").textContent = getMode().registerHint;
  $("#registerCard").classList.toggle("hidden", registered);
  $("#mainBoard").classList.toggle("hidden", !registered);
  $("#editPlayers").classList.toggle("hidden", !registered);

  renderInputs($("#playerInputs"), createPlayerInput);
  renderInputs($("#scoreInputs"), createScoreInput);
  if (!registered) return;

  syncTotals();
  $("#board").innerHTML = buildKpiHTML() + buildRankingHTML();
  $("#gameLog").innerHTML = buildLogHTML();
  renderMapPicker();
  renderStatus();
  updateAddButton();
}

function renderStatus() {
  const finished = isFinished();

  $("#playStatus").className = finished ? "pill success-pill" : "pill";
  $("#playStatus").textContent = finished
    ? `${SETTINGS.totalGames}판 완료했어요 🎉`
    : `진행: ${state.history.length}판 · 남은 판 ${getRemainingGames()}판`;

  $$("#scoreInputs input, #clearInputs, #mapGroups button, #mapSelect, #randomMapSelect").forEach((el) => {
    el.disabled = finished;
  });
}

function createPlayerInput(index) {
  const wrap = createElement("div", "input-wrap");
  const input = document.createElement("input");
  input.placeholder = `${getMode().slots[index]} 닉네임`;
  input.value = state.players[index];
  wrap.append(input);
  return wrap;
}

function createScoreInput(index) {
  const wrap = createElement("div", "input-wrap");
  const label = createElement("div", "label big-label", state.players[index] || getMode().slots[index]);
  const input = document.createElement("input");
  input.oninput = updateAddButton;
  input.onkeydown = (e) => onScoreKeydown(e, index);
  wrap.append(label, input);
  return wrap;
}

function onScoreKeydown(e, index) {
  if (e.key === "Enter") {
    e.preventDefault();
    const next = $$("#scoreInputs input")[index + 1];
    if (next) next.focus();
    else if (!$("#addRound").disabled) addRound();
  } else if (e.key === "Escape") {
    e.preventDefault();
    clearScoreInputs();
  }
}

function renderInputs(container, createInput) {
  const inputs = state.players.map((_, i) => createInput(i));

  if (!getMode().isTeam) {
    container.className = "grid";
    container.replaceChildren(...inputs);
    return;
  }

  const createGroup = (color, title, children) => {
    const group = createElement("div", `team-group team-${color}`);
    group.append(createElement("div", "team-title", title), ...children);
    return group;
  };
  container.className = "grid-team";
  container.replaceChildren(
    createGroup("red", "레드팀", inputs.slice(0, TEAM_SIZE)),
    createGroup("blue", "블루팀", inputs.slice(TEAM_SIZE))
  );
}

function buildKpiBox(title, value, { boxClass = "", note = "" } = {}) {
  return `
    <div class="box ${boxClass}">
      <div class="t">${title}</div>
      <div class="v"><span class="v-main">${value}</span>${note}</div>
    </div>`;
}

function buildKpiHTML() {
  const remain = getRemainingGames();

  if (getMode().isTeam) {
    const { red, blue } = getTeamTotals(state.totals);
    return `
      <div class="kpi team-kpi">
        ${buildKpiBox("레드팀 점수", `${red}점`, { boxClass: "red-box" })}
        ${buildKpiBox("남은 판 수", `${remain}판`, { boxClass: "vs-box" })}
        ${buildKpiBox("블루팀 점수", `${blue}점`, { boxClass: "blue-box" })}
      </div>`;
  }

  const current = sumScores(state.players, state.totals);
  const maxPerGame = state.players.reduce((sum, _, i) => sum + safeInt(state.settings.goalPoints[i + 1]), 0);
  const maxPossible = current + remain * maxPerGame;
  const diff = maxPossible - SETTINGS.totalGames * maxPerGame;
  const diffText = diff === 0 ? "±0점" : `${diff > 0 ? "+" : ""}${diff}점`;
  return `
    <div class="kpi">
      ${buildKpiBox("현재 점령 점수", `${current}점`)}
      ${buildKpiBox("남은 판 수", `${remain}판`)}
      ${buildKpiBox("최대 가능 점수", `${maxPossible}점`, { note: `<span class="diff">(${diffText})</span>` })}
    </div>`;
}

function buildRankingHTML() {
  const rowClass = (isRed) => {
    if (!getMode().isTeam) return "";
    return isRed ? "row-red" : "row-blue";
  };
  const rows = getRanking().map(({ name, score, isRed }, i) => `
    <tr class="${rowClass(isRed)}">
      <td>${i + 1}</td>
      <td><span class="player-link" data-player="${escapeHTML(name)}">${escapeHTML(name)}</span></td>
      <td class="score-cell">${score}</td>
    </tr>`);

  return `
    <table class="table">
      <thead><tr><th>순위</th><th>이름</th><th>점수</th></tr></thead>
      <tbody>${rows.join("")}</tbody>
    </table>`;
}

function buildLogHTML() {
  if (!state.history.length) return `<div class="empty-log">아직 기록이 없습니다.</div>`;
  return state.history.map(buildLogEntry).reverse().join("");
}

function buildLogEntry(round, index) {
  const { isTeam } = getMode();

  let teamScore = "";
  if (isTeam) {
    const { red, blue } = getTeamTotals(round.delta);
    teamScore = `
      <div class="log-vs">
        <span class="log-red">🔴 ${red}</span>
        <span class="log-vs-sep">vs</span>
        <span class="log-blue">🔵 ${blue}</span>
      </div>`;
  }

  const lines = state.players
    .map((name, i) => ({ name, isRed: isRedSlot(i), result: round.parsed[i] }))
    .sort((a, b) => a.result.rank - b.result.rank)
    .map(({ name, isRed, result }) => {
      const color = isTeam ? (isRed ? "log-red" : "log-blue") : "";
      const failMark = result.re || result.x ? ` <span class="log-fail">❌</span>` : "";
      return `<span class="${color}">${escapeHTML(name)} ㅣ ${rankLabel(result)} ㅣ ${round.delta[name]}점${failMark}</span>`;
    });

  return `
    <div class="log-entry">
      <div class="log-head">
        <div class="log-title-group">
          <div class="log-badge">${index + 1}판 [ ${escapeHTML(round.map || "맵 미지정")} ]</div>
          ${teamScore}
        </div>
        <button class="del-btn" data-round="${index}">삭제</button>
      </div>
      <div class="log-body">${lines.join("<br>")}</div>
    </div>`;
}

function getMatches(name) {
  const index = state.players.indexOf(name);
  return state.history.map((round, i) => ({
    matchNum: i + 1,
    map: round.map,
    ...round.parsed[index],
  }));
}

const getRecentMatches = (name) => getMatches(name).slice(-30);
const matchText = (m) => `${m.matchNum}번째 판 - (${m.map}) - ${rankLabel(m)}`;

function showPlayerProfile(name) {
  const matches = getMatches(name);
  const finished = matches.filter((m) => !m.x && !m.re);
  const xCount = matches.filter((m) => m.x).length;
  const reCount = matches.length - finished.length - xCount;
  const firstCount = matches.filter((m) => m.rank === 1).length;
  const avgRank = finished.length
    ? (finished.reduce((sum, m) => sum + m.rank, 0) / finished.length).toFixed(1)
    : "-";

  const score = safeInt(state.totals[name]);
  const isMvp = score === getRanking()[0].score;

  const recent = getRecentMatches(name).reverse();
  const recentHTML = recent.length
    ? `<ul class="profile-match-list">${recent.map((m) => `<li>${escapeHTML(matchText(m))}</li>`).join("")}</ul>`
    : `<div class="profile-empty">기록 없음</div>`;

  const buildItem = (title, value, valueClass = "") => `
    <div class="profile-item">
      <div class="profile-t">${title}</div>
      <div class="profile-v ${valueClass}">${value}</div>
    </div>`;

  $("#profileContent").innerHTML = `
    <div class="profile-header">
      <h2 class="profile-name">${escapeHTML(name)} ${isMvp ? '<span class="mvp-badge">👑 MVP</span>' : ""}</h2>
    </div>
    <div class="profile-grid">
      ${buildItem("총 획득 점수", `${score}점`, "text-soft")}
      ${buildItem("평균 순위", `${avgRank}등`)}
      ${buildItem("1등 횟수", `${firstCount}회`)}
      ${buildItem("완주 / 리타 / 초사", `${finished.length} / <span class="text-red">${reCount}</span> / ${xCount}`)}
    </div>
    <div class="profile-recent">
      <div class="profile-recent-head">
        <div class="profile-t">최근 경기 폼 (최대 30판)</div>
        <button class="ghost btn-sm" data-copy-player="${escapeHTML(name)}">📋 전체 복사</button>
      </div>
      ${recentHTML}
    </div>`;
  show("#profileModal");
}

function copyPlayerProfile(name) {
  const recent = getRecentMatches(name);
  if (!recent.length) return alert("복사할 기록이 없습니다.");

  const mapStats = {};
  recent.forEach((m) => {
    const stats = (mapStats[m.map] ??= {});
    const key = m.x ? "x" : m.re ? "re" : m.rank;
    stats[key] = (stats[key] || 0) + 1;
  });

  const mapLines = Object.entries(mapStats).map(([map, { re, x, ...ranks }]) => {
    const parts = Object.entries(ranks).map(([rank, count]) => `${rank}등 : ${count}번`);
    if (re) parts.push(`리타 : ${re}번`);
    if (x) parts.push(`초사 : ${x}번`);
    return `[${map}] ${parts.join(", ")}`;
  });

  const text = [
    `[ ${name} 님의 최근 경기 폼 ]`,
    "",
    "■ 경기 기록",
    ...recent.map(matchText),
    "",
    "■ 맵별 등수 통계",
    ...mapLines,
  ].join("\n");

  copyText(text, "프로필 기록이 복사되었습니다!");
}

function settle() {
  if (!isRegistered()) return alert("선수 등록을 먼저 진행해주세요.");
  if (!state.history.length) return alert("기록이 최소 1판 이상 있어야 합니다.");

  $("#receiptArea").innerHTML = buildReceiptHTML();
  show("#resultModal");
  $(".result-scroll").scrollTop = 0;
}

function buildReceiptRow({ name, score }, index, { isMvp, highlight = false }) {
  return `
    <div class="r-row ${highlight ? "r-first" : ""}">
      <div class="r-rank">${index + 1}</div>
      <div class="r-name">${escapeHTML(name)}${isMvp ? '<span class="r-mvp">MVP</span>' : ""}</div>
      <div class="r-score">${score}</div>
    </div>`;
}

function buildSoloReceipt(ranking) {
  const rows = ranking.map((row, i) =>
    buildReceiptRow(row, i, { isMvp: i === 0, highlight: i === 0 })
  );
  return `<div class="receipt-list">${rows.join("")}</div>`;
}

function buildTeamReceipt(ranking) {
  const { red, blue } = getTeamTotals(state.totals);
  const topScore = ranking[0].score;

  const buildTeam = (title, colorClass, score, isWin) => `
    <div class="r-team ${isWin ? "win" : ""}">
      <div class="r-team-name ${colorClass}">${title}</div>
      <div class="r-team-val">${score}</div>
    </div>`;
  const buildColumn = (rows) => `
    <div class="r-col">
      ${rows.map((row, i) => buildReceiptRow(row, i, { isMvp: row.score === topScore })).join("")}
    </div>`;

  return `
    <div class="receipt-team-score">
      ${buildTeam("RED TEAM", "text-red", red, red > blue)}
      <div class="r-vs">VS</div>
      ${buildTeam("BLUE TEAM", "text-blue", blue, blue > red)}
    </div>
    <div class="receipt-grid-team">
      ${buildColumn(ranking.filter((row) => row.isRed))}
      ${buildColumn(ranking.filter((row) => !row.isRed))}
    </div>`;
}

function buildReceiptHTML() {
  const ranking = getRanking();
  const dateText = nowText().slice(0, 16).replaceAll("-", ".");
  return `
    <div class="receipt-inner">
      <div class="receipt-header">
        <div class="r-title">Match Result</div>
        <div class="r-subtitle">${escapeHTML(getActiveTabName())} · ${dateText}</div>
      </div>
      ${getMode().isTeam ? buildTeamReceipt(ranking) : buildSoloReceipt(ranking)}
      <div class="receipt-footer">Generated by Hall of Glory · 제작 : 찬뽀</div>
    </div>`;
}

function copyReceiptText() {
  const { isTeam } = getMode();
  const ranking = getRanking();
  const topScore = ranking[0].score;

  let text = `[ Hall of Glory - ${getActiveTabName()} ]\n\n`;
  if (isTeam) {
    const { red, blue } = getTeamTotals(state.totals);
    text += `🔴 RED TEAM : ${red}점 ${red > blue ? "👑" : ""}\n`;
    text += `🔵 BLUE TEAM : ${blue}점 ${blue > red ? "👑" : ""}\n\n`;
    text += `[ 개인 점수 ]\n`;
  } else {
    text += `[ 개인전 점수 ]\n`;
  }

  ranking.forEach(({ name, score, isRed }, i) => {
    const team = isTeam ? (isRed ? "🔴 " : "🔵 ") : "";
    const mvp = score === topScore ? " 👑 MVP" : "";
    text += `${i + 1}위. ${team}${name} (${score}점)${mvp}\n`;
  });

  copyText(text, "결과가 복사되었습니다!\n디스코드나 카카오톡에 바로 붙여넣기(Ctrl+V) 하세요.");
}

async function exportReceiptImage() {
  $(".result-scroll").scrollTop = 0;
  const canvas = await html2canvas($("#receiptArea"), { backgroundColor: isDarkTheme() ? "#212e59" : "#ffffff", scale: 2 });
  downloadFile(canvas.toDataURL("image/png"), `HallOfGlory_Result_${Date.now()}.png`);
}

function exportData() {
  const tabName = getActiveTabName();
  const savedAt = nowText();
  const pack = {
    app: "Hall of Glory",
    tabName,
    savedAt,
    state,
    settlePhoto: localStorage.getItem(PHOTO_KEY) || "",
  };

  const url = URL.createObjectURL(new Blob([JSON.stringify(pack)], { type: "application/json" }));
  const timestamp = savedAt.replaceAll(":", "").replaceAll(" ", "_");
  downloadFile(url, `hall_of_glory_${tabName}_${timestamp}.json`);
  URL.revokeObjectURL(url);
}

async function onImportFileChange(e) {
  const file = e.target.files[0];
  if (!file) return;
  try {
    importPack(JSON.parse(await file.text()));
  } catch {
    alert("데이터 불러오기에 실패했습니다.");
  }
  e.target.value = "";
}

function importPack(pack) {
  const data = pack?.state;
  const isValid = data && Array.isArray(data.players) && Array.isArray(data.history)
    && typeof data.totals === "object";
  if (!isValid) return alert("잘못된 형식의 파일입니다.");

  const fileMode = MODES[data.mode || "occ"];
  if (fileMode !== getMode()) {
    return alert(
      `불러오기 실패!\n현재 탭은 [${getMode().label}] 모드인데, 불러오려는 파일은 [${fileMode.label}] 모드입니다.\n`
      + "알맞은 모드의 탭에서 불러와주세요."
    );
  }

  if (typeof pack.settlePhoto === "string") localStorage.setItem(PHOTO_KEY, pack.settlePhoto);
  else localStorage.removeItem(PHOTO_KEY);

  state = normalizeState(data, state.mode);
  saveState();
  render();
  alert("데이터를 성공적으로 불러왔습니다.");
}

const ADMIN_PASSWORD = "010814";

function checkAdminAuth() {
  const input = prompt("임시 비밀번호를 입력해주세요.");
  if (input === ADMIN_PASSWORD) return true;
  if (input !== null) alert("비밀번호가 일치하지 않습니다.");
  return false;
}

function loadCustomSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(CUSTOM_SETTINGS_KEY));
    SETTINGS.goalPoints = saved?.goalPoints || SETTINGS.goalPoints;
    SETTINGS.retaPoints = saved?.retaPoints || SETTINGS.retaPoints;
    SETTINGS.xPoints = saved?.xPoints ?? SETTINGS.xPoints;
  } catch {}
}

function openSettingsModal() {
  $("#setTbody").innerHTML = Object.keys(SETTINGS.goalPoints).map((rank) => `
    <tr>
      <td class="set-rank">${rank}등</td>
      <td><input type="number" id="setG_${rank}" value="${SETTINGS.goalPoints[rank]}" class="set-inp" /></td>
      <td><input type="number" id="setR_${rank}" value="${SETTINGS.retaPoints[rank]}" class="set-inp" /></td>
    </tr>`).join("");
  $("#setXPoints").value = SETTINGS.xPoints;
  show("#settingsModal");
}

function keepSettingsOfExistingTabs() {
  tabs.forEach((tab) => {
    const key = STATE_PREFIX + tab.id;
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (!saved || saved.settings) return;
      localStorage.setItem(key, JSON.stringify({ ...saved, settings: copyPointSettings() }));
    } catch {}
  });
}

function saveSettings() {
  keepSettingsOfExistingTabs();
  const custom = { goalPoints: {}, retaPoints: {}, xPoints: safeInt($("#setXPoints").value) };
  Object.keys(SETTINGS.goalPoints).forEach((rank) => {
    custom.goalPoints[rank] = safeInt($(`#setG_${rank}`).value);
    custom.retaPoints[rank] = safeInt($(`#setR_${rank}`).value);
  });

  localStorage.setItem(CUSTOM_SETTINGS_KEY, JSON.stringify(custom));
  Object.assign(SETTINGS, custom);

  alert("설정이 저장되었습니다.\n새로 만드는 점수판부터 적용되며, 기존 점수판은 그대로 유지됩니다.");
  hide("#settingsModal");
}

function bindEvents() {
  const clickHandlers = {
    "#btnOccMode": () => createTab("occ"),
    "#btnCivilMode": () => createTab("civil"),
    "#themeToggle": toggleTheme,
    "#landingPrev": () => goToLandingPage(landingPage - 1),
    "#landingNext": () => goToLandingPage(landingPage + 1),
    "#btnLandingSettings": () => { if (checkAdminAuth()) openSettingsModal(); },
    "#btnLandingPinball": () => { if (checkAdminAuth()) openPinballModal(); },

    "#savePlayers": registerPlayers,
    "#editPlayers": editPlayers,
    "#addRound": addRound,
    "#clearInputs": clearScoreInputs,
    "#undoRound": undoRound,
    "#resetAll": resetAll,
    "#settle": settle,
    "#exportData": exportData,
    "#importData": () => $("#importFile").click(),

    "#openTermsBtn": (e) => { e.preventDefault(); show("#termsModal"); },
    "#closeTermsBtn": () => hide("#termsModal"),
    "#btnExportImage": exportReceiptImage,
    "#btnCopyText": copyReceiptText,
    "#closeResult": () => hide("#resultModal"),
    "#closeProfile": () => hide("#profileModal"),
    "#saveSettingsBtn": saveSettings,
    "#closeSettingsBtn": () => hide("#settingsModal"),

    "#runPinballBtn": runPinball,
    "#speedPinballAnim": cyclePinballSpeed,
    "#skipPinballAnim": finishPinball,
    "#applyPinballBtn": applyPinballResult,
    "#copyPinballBtn": copyPinballResult,
    "#closePinballBtn1": () => hide("#pinballModal"),
    "#closePinballBtn2": () => hide("#pinballModal"),
  };
  Object.entries(clickHandlers).forEach(([selector, handler]) => {
    $(selector).onclick = handler;
  });

  $("#importFile").onchange = onImportFileChange;
  $("#mapSelect").onchange = onMapChange;
  $("#randomMapSelect").onchange = updateAddButton;

  $("#board").onclick = (e) => {
    const link = e.target.closest("[data-player]");
    if (link) showPlayerProfile(link.dataset.player);
  };
  $("#gameLog").onclick = (e) => {
    const button = e.target.closest("[data-round]");
    if (button) deleteRound(Number(button.dataset.round));
  };
  $("#profileContent").onclick = (e) => {
    const button = e.target.closest("[data-copy-player]");
    if (button) copyPlayerProfile(button.dataset.copyPlayer);
  };
}

document.addEventListener("DOMContentLoaded", () => {
  loadCustomSettings();
  bindEvents();
  renderThemeToggle();
  $("#btnCivilMode").classList.toggle("hidden", !CIVIL_ENABLED);
  $("#btnLandingPinball").classList.toggle("hidden", !CIVIL_ENABLED);
  document.addEventListener("touchstart", () => {}, { passive: true });
  initTabs();
});

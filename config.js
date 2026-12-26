const THEME_KEY = "hog_theme_v1";
const PHOTO_KEY = "talse_runner_settle_photo_v1";
const TABS_KEY = "tr_tabs_v2";
const ACTIVE_TAB_KEY = "tr_active_tab_v2";
const STATE_PREFIX = "tr_state_v2_";
const CUSTOM_SETTINGS_KEY = "tr_custom_settings_v1";

const SETTINGS = {
  totalGames: 30,
  goalPoints: { 1: 288, 2: 270, 3: 252, 4: 234, 5: 216, 6: 198, 7: 180, 8: 162 },
  retaPoints: { 1: 144, 2: 135, 3: 126, 4: 117, 5: 108, 6: 99, 7: 90, 8: 81 },
  xPoints: 0,
};

const TEAM_SIZE = 4;

const CIVIL_ENABLED = false;

const LANDING_TABS_PER_PAGE = 4;

const MODES = {
  occ: {
    rosterSize: 4,
    isTeam: false,
    tabTitle: "점령 점수판",
    label: "점령(4인)",
    mapGroupSuffix: " 점령전",
    hasRandomMap: false,
    registerHint: "인원 4명 고정 · 닉네임 중복 불가",
    slots: ["첫번째", "두번째", "세번째", "네번째"],
  },
  civil: {
    rosterSize: 8,
    isTeam: true,
    tabTitle: "내전 점수판",
    label: "내전(8인)",
    mapGroupSuffix: "",
    hasRandomMap: true,
    registerHint: "레드팀 4명, 블루팀 4명 · 닉네임 중복 불가",
    slots: ["레드 1", "레드 2", "레드 3", "레드 4", "블루 1", "블루 2", "블루 3", "블루 4"],
  },
};

const RANDOM_MAP = "랜덤";

const BEGINNER_MAPS = [
  "피터팬-시계탑의 거리",
  "미지의 섬으로",
  "진격의 삐에로",
  "흥부와 놀부1",
  "흥부와 놀부2",
  "피노키오의 모험",
  "인어공주",
  "복숭아 동자",
  "알라딘(E)",
  "설녀를 찾아서",
  "피리부는 사나이",
  "해와 달",
  "슈퍼점프 EASY",
];

const HARDCORE_MAPS = [
  "(HC) 트레이닝 허들",
  "(HC) 닥터헬 연구소",
  "(HC) 트레이닝 MIX",
  "(HC) 트레이닝 스피드",
  "(HC) 박스 위를 샤샤샤",
  "(HC) 초초초스피드",
  "(HC) 바람의 나라",
  "(HC) 앙리성 지하감옥",
  "(HC) 이세계 아누비스",
  "(HC) 이세계 아누비스EX",
  "(HC) 디멘션 : RSP",
  "내 다리 내놔!",
];

const DEFAULT_MAP_GROUP = "beginner";

const MAP_GROUPS = {
  beginner: { label: "초심", maps: BEGINNER_MAPS, hasRandomMap: true },
  hardcore: { label: "지혜", maps: HARDCORE_MAPS, hasRandomMap: false },
};

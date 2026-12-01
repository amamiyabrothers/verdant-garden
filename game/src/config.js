// VERDANT — A Gardener's Year: every tuning number, colour and layout rect in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the window,
// so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Seconds of play in one garden day; each season is DAYS_PER_SEASON days. */
export const DAY_SECONDS = 4;
export const DAYS_PER_SEASON = 8;

/** Watering can: pours per full can, seconds for one pour to refill on its own. */
export const CAN_POURS = 10;
export const CAN_REFILL_SECONDS = 4;

/** Seconds a poured bed stays wet; growth ticks happen every GROW_TICK_SECONDS. */
export const WET_SECONDS = 6;
export const GROW_TICK_SECONDS = 1.2;

/** Combo: harvests of the same crop inside this window build the multiplier. */
export const COMBO_WINDOW = 5;
export const COMBO_CAP = 9;

/** Coins paid when a season's goal is met; coins and seeds the gardener starts with. */
export const GOAL_BONUS = 25;
export const START_COINS = 20;
export const START_SEEDS = 3;

/** Aphids eat one growth tick off a crop every PEST_EAT_SECONDS until shooed. */
export const PEST_EAT_SECONDS = 3;

/** The garden grid: 6 columns by 4 rows of beds. */
export const COLS = 6;
export const ROWS = 4;
export const BED = { x: 48, y: 128, w: 150, h: 92, gapX: 18, gapY: 14 };

/** The pond, bottom-right of the garden: click it to refill the can instantly. */
export const POND = { x: 1072, y: 148, w: 184, h: 158 };

/** The four crops. seasons lists the season indexes a crop loves (0 Spring, 1 Summer, 2 Autumn, 3 Winter). */
export const CROPS = {
  tomato: {
    key: 'tomato', name: 'Tomato', keyHint: '1', ticks: 3, value: 6, seedCost: 2,
    seasons: [1], plant: '#3f9e4d', fruit: '#e5484d', packet: '#f6d7d7',
  },
  carrot: {
    key: 'carrot', name: 'Carrot', keyHint: '2', ticks: 2, value: 4, seedCost: 1,
    seasons: [0, 2], plant: '#4d9e57', fruit: '#f08c2e', packet: '#fbe3c8',
  },
  pumpkin: {
    key: 'pumpkin', name: 'Pumpkin', keyHint: '3', ticks: 5, value: 15, seedCost: 4,
    seasons: [2], plant: '#3d8b45', fruit: '#f59e0b', packet: '#fbefc8',
  },
  sunflower: {
    key: 'sunflower', name: 'Sunflower', keyHint: '4', ticks: 3, value: 5, seedCost: 2,
    seasons: [1], plant: '#4d8b3f', fruit: '#ffd23f', packet: '#fdf6c8',
  },
};
export const CROP_ORDER = ['tomato', 'carrot', 'pumpkin', 'sunflower'];

/** The four seasons: sky, grass, how often it rains, and the season's goal. */
export const SEASONS = [
  {
    name: 'SPRING', skyTop: '#a8d8a0', skyBottom: '#e9f4d6', grass: '#7cb35a',
    rainChance: 0.35, goal: { crop: 'carrot', target: 6 },
  },
  {
    name: 'SUMMER', skyTop: '#ffcf6e', skyBottom: '#fff3c4', grass: '#69a84f',
    rainChance: 0.15, goal: { crop: 'tomato', target: 8 },
  },
  {
    name: 'AUTUMN', skyTop: '#eda24f', skyBottom: '#fbe3b0', grass: '#8a9a4b',
    rainChance: 0.25, goal: { crop: 'pumpkin', target: 4 },
  },
  {
    name: 'WINTER', skyTop: '#aebfd2', skyBottom: '#e6ecf2', grass: '#9aa78f',
    rainChance: 0.1, goal: { crop: 'sunflower', target: 3 },
  },
];

/** Layout of the bottom HUD strip: seed packets, watering can, harvest tally. */
export const PACKETS = { x: 20, y: 584, w: 104, h: 116, gap: 10 };
export const CAN_PANEL = { x: 500, y: 584, w: 280, h: 116 };
export const HARVEST_PANEL = { x: 812, y: 584, w: 448, h: 116 };
export const CALENDAR = { x: 884, y: 10, w: 380, h: 104 };

export const PALETTE = {
  soil: '#6b4226',
  soilDark: '#54331d',
  soilWet: '#4a2c17',
  soilLine: '#3d2412',
  grassLine: '#5d8a3c',
  panel: 'rgba(255, 255, 255, 0.88)',
  panelEdge: 'rgba(60, 60, 40, 0.25)',
  text: '#2b2b22',
  muted: '#6b6b58',
  gold: '#f2c94c',
  goldDark: '#b8860b',
  water: '#3fa7d6',
  waterDark: '#1f7fb0',
  danger: '#d43d2a',
  bee: '#ffcf3f',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best final score is kept between visits (this browser only). */
export const BEST_KEY = 'verdant.best';

/** Pixel rect of bed `index` (0..23, row-major). */
export function bedRect(index) {
  const col = index % COLS;
  const row = Math.floor(index / COLS);
  return {
    x: BED.x + col * (BED.w + BED.gapX),
    y: BED.y + row * (BED.h + BED.gapY),
    w: BED.w,
    h: BED.h,
  };
}

/** Pixel rect of seed packet `index` (0..3, in CROP_ORDER). */
export function packetRect(index) {
  return {
    x: PACKETS.x + index * (PACKETS.w + PACKETS.gap),
    y: PACKETS.y,
    w: PACKETS.w,
    h: PACKETS.h,
  };
}

/** True when point (x, y) lies inside rect r. */
export function inside(r, x, y) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

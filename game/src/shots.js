// The screenshot scenes behind ?shot=play|rain|harvest|end (with &seed=N). Each one plays
// the real rules forward from a fresh world with a fixed seed, steered by a simple
// autopilot (harvest what is ripe, water what is thirsty, plant what is empty), then
// stages the frame the brief asks for — beds at several growth stages, the can in hand,
// the inventories and the calendar — so the picture is what a real game looks like at
// that moment, and the same seed always gives the same frame. No step runs after the
// staging, so the painted frame is exactly the staged state.

import { COLS, CROP_ORDER, CROPS, ROWS, STEP, bedRect } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Seconds the autopilot plays before each scene is staged. */
const SIM_SECONDS = { play: 20, rain: 12, harvest: 16 };

/** One autopilot beat: harvest ripe beds, water thirsty ones, plant empty ones. */
function autopilotBeat(world) {
  const state = world.state;
  for (let index = 0; index < COLS * ROWS; index += 1) {
    const bed = state.beds[index];
    if (bed.crop !== null && world.isRipe(bed)) world.harvestBed(index);
    else if (bed.crop !== null && bed.wet <= 0.5 && state.can.pours > 0) world.waterBed(index);
  }
  const loved = CROP_ORDER.filter((key) => CROPS[key].seasons.includes(state.season));
  for (let index = 0; index < COLS * ROWS; index += 1) {
    if (state.beds[index].crop === null) {
      world.plantBed(index, loved[index % loved.length]);
    }
  }
  if (state.can.pours === 0) world.refillCan();
}

/** Play the real rules forward for `seconds`, one autopilot beat every half second. */
function simulate(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let step = 0; step < steps; step += 1) {
    if (step % 30 === 0) autopilotBeat(world);
    world.step(STEP);
    if (world.state.over) break;
  }
}

/** Put a crop in a bed at an exact progress (stage), wet soil, no pest. */
function setBed(world, index, cropKey, progress) {
  const bed = world.state.beds[index];
  bed.crop = { type: cropKey, progress };
  bed.wet = 5;
  bed.aphid = null;
}

/** Park the watering can over a bed, tilted and pouring onto the crop. */
function canOverBed(world, index) {
  const rect = bedRect(index);
  world.state.canAt = { x: rect.x + rect.w / 2 + 30, y: rect.y + 30, pouring: true };
  world.state.selected = index;
}

/** One bee hovering by a sunflower bed, with a short dotted trail behind it. */
function addBee(world, index) {
  const rect = bedRect(index);
  const x = rect.x + rect.w / 2 + 20;
  const y = rect.y + 10;
  world.state.bees.push({
    x, y, tx: x, ty: y, phase: 'flower', from: index,
    trail: Array.from({ length: 8 }, (_, i) => ({ x: x - i * 7, y: y + i * 3 })),
  });
}

function stagePlay(world) {
  world.state.season = 1;
  world.state.day = 1;
  world.state.goal = { crop: 'tomato', target: 8, progress: 0, done: false };
  simulate(world, SIM_SECONDS.play);
  const state = world.state;
  state.season = 1;
  state.day = 3;
  state.dayT = 2;
  state.weather.raining = false;
  state.coins = 128;
  state.totalEarned = 142;
  state.totalHarvests = 11;
  state.harvested = { tomato: 4, carrot: 3, pumpkin: 1, sunflower: 3 };
  state.bestCombo = 4;
  state.combo = { streak: 4, mult: 4, timer: 3.5, lastCrop: 'tomato' };
  state.can.pours = 7;
  state.goal = { crop: 'tomato', target: 8, progress: 5, done: false };
  // Every growth stage on show: seed, sprout, growing and ripe beds side by side.
  setBed(world, 0, 'tomato', 3);
  setBed(world, 1, 'carrot', 1);
  setBed(world, 2, 'pumpkin', 4);
  setBed(world, 3, 'sunflower', 0);
  setBed(world, 4, 'tomato', 2);
  setBed(world, 5, 'carrot', 2);
  setBed(world, 7, 'sunflower', 3);
  setBed(world, 8, 'pumpkin', 1);
  if (state.beds[9].crop !== null) state.beds[9].aphid = { eatT: 2 };
  addBee(world, 7);
  canOverBed(world, 0);
  return { screen: SCREEN_PLAY, best: 96 };
}

function stageRain(world) {
  simulate(world, SIM_SECONDS.rain);
  const state = world.state;
  state.season = 0;
  state.day = 2;
  state.dayT = 1.5;
  state.weather.raining = true;
  state.weather.rainT = 6;
  state.coins = 64;
  state.totalEarned = 71;
  state.totalHarvests = 6;
  state.harvested = { tomato: 1, carrot: 3, pumpkin: 0, sunflower: 2 };
  state.bestCombo = 2;
  state.combo = { streak: 0, mult: 1, timer: 0, lastCrop: null };
  state.can.pours = 10;
  state.goal = { crop: 'carrot', target: 6, progress: 2, done: false };
  for (const bed of state.beds) {
    if (bed.crop !== null) bed.wet = 6;
  }
  setBed(world, 0, 'carrot', 2);
  setBed(world, 1, 'sunflower', 2);
  setBed(world, 2, 'carrot', 1);
  setBed(world, 3, 'sunflower', 3);
  setBed(world, 6, 'tomato', 1);
  setBed(world, 7, 'sunflower', 2);
  addBee(world, 1);
  addBee(world, 3);
  canOverBed(world, 1);
  state.canAt.pouring = false;
  return { screen: SCREEN_PLAY, best: 40 };
}

function stageHarvest(world) {
  world.state.season = 2;
  world.state.day = 1;
  world.state.goal = { crop: 'pumpkin', target: 4, progress: 0, done: false };
  simulate(world, SIM_SECONDS.harvest);
  const state = world.state;
  state.season = 2;
  state.day = 5;
  state.dayT = 2.5;
  state.weather.raining = false;
  state.coins = 210;
  state.totalEarned = 240;
  state.totalHarvests = 19;
  state.harvested = { tomato: 7, carrot: 5, pumpkin: 3, sunflower: 4 };
  state.bestCombo = 4;
  state.combo = { streak: 4, mult: 4, timer: 4, lastCrop: 'pumpkin' };
  state.can.pours = 6;
  state.goal = { crop: 'pumpkin', target: 4, progress: 3, done: false };
  // Ripe pumpkins and tomatoes ready to pick, one bed mid-growth for contrast.
  setBed(world, 0, 'pumpkin', 5);
  setBed(world, 1, 'tomato', 3);
  setBed(world, 2, 'pumpkin', 5);
  setBed(world, 3, 'tomato', 3);
  setBed(world, 4, 'pumpkin', 3);
  setBed(world, 6, 'carrot', 2);
  setBed(world, 7, 'sunflower', 3);
  canOverBed(world, 0);
  return { screen: SCREEN_PLAY, best: 188 };
}

function stageEnd(world) {
  const state = world.state;
  state.season = 3;
  state.day = 8;
  state.dayT = 3.9;
  state.weather.raining = false;
  state.coins = 180;
  state.totalEarned = 312;
  state.totalHarvests = 27;
  state.harvested = { tomato: 9, carrot: 8, pumpkin: 4, sunflower: 6 };
  state.bestCombo = 6;
  state.combo = { streak: 0, mult: 1, timer: 0, lastCrop: null };
  state.goal = { crop: 'sunflower', target: 3, progress: 3, done: true };
  state.over = true;
  for (const bed of state.beds) {
    bed.crop = null;
    bed.aphid = null;
  }
  return { screen: SCREEN_OVER, best: 240 };
}

function stageTitle(world) {
  simulate(world, 8);
  setBed(world, 0, 'tomato', 3);
  setBed(world, 1, 'carrot', 1);
  setBed(world, 2, 'sunflower', 2);
  setBed(world, 6, 'pumpkin', 4);
  setBed(world, 7, 'tomato', 2);
  world.state.season = 0;
  world.state.day = 1;
  world.state.dayT = 0.5;
  return { screen: SCREEN_TITLE, best: 0 };
}

/**
 * Set `world` to the named scene (play, rain, harvest, end; any other name is the title)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') return stagePlay(world);
  if (name === 'rain') return stageRain(world);
  if (name === 'harvest') return stageHarvest(world);
  if (name === 'end') return stageEnd(world);
  return stageTitle(world);
}

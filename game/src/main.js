// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and year end.
//
// ?seed=N fixes the garden's randomness. ?shot=play|rain|harvest|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { BEST_KEY, COLS, CROP_ORDER, CROPS, SEASONS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_SEASON, EVENT_WITHER, EVENT_YEAR_END } from './world.js';
import {
  ACTION_CONFIRM, ACTION_HARVEST, ACTION_PAUSE, ACTION_RESTART, ACTION_WATER, createInput,
} from './input.js';
import {
  SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, bedAt, createRenderer, packetAt, pondAt,
} from './render.js';
import { stageShot } from './shots.js';
import { createAudio } from './audio.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
/** Seconds between pours while the mouse button is held over a bed. */
const POUR_INTERVAL = 0.3;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, null);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let pourCooldown = 0;

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    pourCooldown = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Plant seeds with keys 1 to 4, water with W or the mouse, harvest with Space.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.totalEarned > best) {
      best = world.state.totalEarned;
      saveBest(best);
    }
    announce(
      `Year end. Final score ${world.state.totalEarned}. `
      + `${world.state.totalHarvests} crops harvested. Best ${best}. Press R to plant a new year.`,
    );
  }

  /** A click on the garden: pond refills, packet plants, aphid shoos, ripe bed harvests. */
  function handleClick(point) {
    const state = world.state;
    if (screen === SCREEN_TITLE) {
      startGame();
      return;
    }
    if (screen === SCREEN_OVER) {
      startGame();
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    if (pondAt(point.x, point.y)) {
      if (world.refillCan()) {
        audio.play('water');
        announce('Can refilled at the pond.');
      }
      return;
    }
    const packet = packetAt(point.x, point.y);
    if (packet !== -1) {
      const cropKey = CROP_ORDER[packet];
      state.selectedPacket = packet;
      if (world.plantBed(state.selected, cropKey)) {
        audio.play('plant');
        announce(`Planted ${CROPS[cropKey].name}.`);
      }
      return;
    }
    const bedIndex = bedAt(point.x, point.y);
    if (bedIndex === -1) return;
    const bed = state.beds[bedIndex];
    state.selected = bedIndex;
    if (bed.aphid !== null) {
      if (world.shooAphid(bedIndex)) {
        audio.play('click');
        announce('Aphid shooed away.');
      }
      return;
    }
    if (world.isRipe(bed)) {
      const result = world.harvestBed(bedIndex);
      if (result !== null) {
        audio.play(result.goal ? 'goal' : 'harvest');
        announce(`Harvested for ${result.value} coins.`);
      }
      return;
    }
    // Otherwise the click just selects the bed.
  }

  function handleActions() {
    const actions = input.takeActions();
    const state = world.state;
    if (actions & ACTION_CONFIRM) {
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
      else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (actions & ACTION_RESTART && screen === SCREEN_OVER) startGame();
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (screen !== SCREEN_PLAY) return;
    const move = input.takeMove();
    if (move.dx !== 0 || move.dy !== 0) {
      const col = state.selected % COLS;
      const row = Math.floor(state.selected / COLS);
      const nextCol = Math.max(0, Math.min(COLS - 1, col + move.dx));
      const nextRow = Math.max(0, Math.min(3, row + move.dy));
      state.selected = nextRow * COLS + nextCol;
    }
    const plant = input.takePlant();
    if (plant !== -1) {
      const cropKey = CROP_ORDER[plant];
      state.selectedPacket = plant;
      if (world.plantBed(state.selected, cropKey)) {
        audio.play('plant');
        announce(`Planted ${CROPS[cropKey].name}.`);
      }
    }
    if (actions & ACTION_WATER) {
      if (world.waterBed(state.selected)) audio.play('water');
    }
    if (actions & ACTION_HARVEST) {
      const result = world.harvestBed(state.selected);
      if (result !== null) {
        audio.play(result.goal ? 'goal' : 'harvest');
        announce(`Harvested for ${result.value} coins.`);
      }
    }
    // Holding the mouse over a bed pours, one pour every POUR_INTERVAL seconds.
    const pointer = input.pointer;
    if (pointer.down) {
      pourCooldown -= STEP;
      const bedIndex = bedAt(pointer.x, pointer.y);
      if (bedIndex !== -1 && pourCooldown <= 0) {
        if (world.waterBed(bedIndex)) {
          audio.play('water');
          pourCooldown = POUR_INTERVAL;
        }
      }
    } else {
      pourCooldown = 0;
    }
  }

  function stepWorld() {
    const events = world.step(STEP);
    if (events & EVENT_YEAR_END) {
      audio.play('wither');
      endGame();
    } else if (events & EVENT_WITHER) {
      audio.play('wither');
    } else if (events & EVENT_SEASON) {
      audio.play('season');
      announce(`${SEASONS[world.state.season].name} has come.`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const click = input.takeClick();
    if (click !== null) handleClick(click);
    handleActions();
    if (screen === SCREEN_TITLE) {
      // The title garden idles: seasons do not advance behind the title.
      world.state.messageT = 0;
      world.state.message = '';
    } else if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP) {
        stepWorld();
        accumulator -= STEP;
        if (screen !== SCREEN_PLAY) break;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, input.pointer);
  }

  // Leaving the tab pauses a running game rather than letting crops grow unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // A demo garden behind the title screen, so the first frame already shows the game.
  const demo = stageShot('title', world);
  void demo;
  announce('VERDANT, a gardener\'s year. Press Enter or click to play.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

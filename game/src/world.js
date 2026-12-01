// The garden's rules: beds, crops, growth, water, seasons, weather, pests, bees, goals,
// scoring and combos. The world knows nothing about keys, mouse or canvas — main.js turns
// input into the action calls below, and shots.js steers the same calls for screenshots.
// Time only moves inside step(); every other call is an instant player action.

import {
  CAN_POURS, CAN_REFILL_SECONDS, COLS, COMBO_CAP, COMBO_WINDOW, CROP_ORDER, CROPS,
  DAY_SECONDS, DAYS_PER_SEASON, GOAL_BONUS, GROW_TICK_SECONDS, PEST_EAT_SECONDS, ROWS,
  SEASONS, START_COINS, START_SEEDS, WET_SECONDS, bedRect,
} from './config.js';
import { randomPick } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_SEASON = 1 << 0;
export const EVENT_WITHER = 1 << 1;
export const EVENT_YEAR_END = 1 << 2;
export const EVENT_GOAL = 1 << 3;
export const EVENT_RAIN = 1 << 4;

/** Neighbour offsets (4-way) for bee pollination. */
const NEIGHBOURS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

/** A fresh empty bed: no crop, dry soil, no pest, no wither flash. */
function emptyBed() {
  return { crop: null, wet: 0, aphid: null, wither: 0 };
}

export function createWorld(random) {
  const state = freshState();

  /** A brand-new year, before any play. */
  function freshState() {
    const seeds = {};
    const harvested = {};
    for (const key of CROP_ORDER) {
      seeds[key] = START_SEEDS;
      harvested[key] = 0;
    }
    return {
      season: 0,
      day: 1,
      dayT: 0,
      coins: START_COINS,
      seeds,
      harvested,
      totalEarned: 0,
      totalHarvests: 0,
      bestCombo: 0,
      combo: { streak: 0, mult: 1, timer: 0, lastCrop: null },
      can: { pours: CAN_POURS, refillT: 0 },
      beds: Array.from({ length: COLS * ROWS }, emptyBed),
      weather: { raining: false, rainT: 0 },
      goal: { crop: SEASONS[0].goal.crop, target: SEASONS[0].goal.target, progress: 0, done: false },
      bees: [],
      particles: [],
      pestT: 6,
      beeT: 5,
      growAcc: 0,
      over: false,
      message: '',
      messageT: 0,
      /** Where the watering can is drawn (the pointer, or a staged spot in a shot). */
      canAt: { x: 0, y: 0, pouring: false },
      /** Which bed the keyboard selection sits on. */
      selected: 9,
      /** Which seed packet the keyboard selection sits on (index into CROP_ORDER). */
      selectedPacket: 0,
    };
  }

  function reset() {
    const fresh = freshState();
    for (const key of Object.keys(fresh)) state[key] = fresh[key];
  }

  /** Growth stage of a bed's crop: 0 seed, 1 sprout, 2 growing, 3 ripe. */
  function stageOf(bed) {
    if (bed.crop === null) return -1;
    const crop = CROPS[bed.crop.type];
    if (bed.crop.progress >= crop.ticks) return 3;
    return Math.min(2, Math.floor((bed.crop.progress / crop.ticks) * 3));
  }

  function isRipe(bed) {
    return bed.crop !== null && bed.crop.progress >= CROPS[bed.crop.type].ticks;
  }

  function inSeason(cropKey) {
    return CROPS[cropKey].seasons.includes(state.season);
  }

  function say(text) {
    state.message = text;
    state.messageT = 3;
  }

  function addParticles(kind, x, y, count, color) {
    for (let i = 0; i < count; i += 1) {
      state.particles.push({
        kind,
        x: x + (random() - 0.5) * 36,
        y: y + (random() - 0.5) * 12,
        vx: (random() - 0.5) * 40,
        vy: kind === 'droplet' ? 120 + random() * 80 : -20 - random() * 30,
        life: 0.7 + random() * 0.5,
        age: 0,
        color,
        size: 2 + random() * 3,
      });
    }
  }

  // ---- player actions (instant; each returns true when it did something) ----

  function plantBed(index, cropKey) {
    if (state.over) return false;
    const bed = state.beds[index];
    if (bed === undefined || bed.crop !== null) return false;
    const crop = CROPS[cropKey];
    if (crop === undefined) return false;
    if (state.seeds[cropKey] > 0) {
      state.seeds[cropKey] -= 1;
    } else if (state.coins >= crop.seedCost) {
      state.coins -= crop.seedCost;
    } else {
      say(`No ${crop.name} seeds — and only ${state.coins} coins.`);
      return false;
    }
    bed.crop = { type: cropKey, progress: 0 };
    state.selectedPacket = CROP_ORDER.indexOf(cropKey);
    return true;
  }

  function waterBed(index) {
    if (state.over) return false;
    const bed = state.beds[index];
    if (bed === undefined || state.can.pours <= 0) return false;
    state.can.pours -= 1;
    bed.wet = WET_SECONDS;
    const rect = bedRect(index);
    addParticles('droplet', rect.x + rect.w / 2, rect.y + 8, 10, '#5fb8e8');
    state.canAt = { x: rect.x + rect.w / 2, y: rect.y - 6, pouring: true };
    return true;
  }

  /** Harvest a ripe bed. Returns { value, goal } — the coins earned, and whether the
   *  harvest completed the season's goal; returns null when there is nothing ripe. */
  function harvestBed(index) {
    if (state.over) return null;
    const bed = state.beds[index];
    if (bed === undefined || !isRipe(bed)) return null;
    const cropKey = bed.crop.type;
    const crop = CROPS[cropKey];
    if (state.combo.timer > 0 && state.combo.lastCrop === cropKey) state.combo.streak += 1;
    else state.combo.streak = 1;
    state.combo.mult = Math.min(COMBO_CAP, Math.max(1, state.combo.streak));
    state.combo.timer = COMBO_WINDOW;
    state.combo.lastCrop = cropKey;
    if (state.combo.streak >= 2) state.bestCombo = Math.max(state.bestCombo, state.combo.mult);
    const value = crop.value * state.combo.mult;
    state.coins += value;
    state.totalEarned += value;
    state.totalHarvests += 1;
    state.harvested[cropKey] += 1;
    const rect = bedRect(index);
    addParticles('sparkle', rect.x + rect.w / 2, rect.y + rect.h / 2, 12, '#ffd23f');
    bed.crop = null;
    bed.aphid = null;
    if (!state.goal.done && state.goal.crop === cropKey) {
      state.goal.progress += 1;
      if (state.goal.progress >= state.goal.target) {
        state.goal.done = true;
        state.coins += GOAL_BONUS;
        state.totalEarned += GOAL_BONUS;
        say(`Season goal complete! +${GOAL_BONUS} coins`);
        return { value, goal: true };
      }
    }
    return { value, goal: false };
  }

  function shooAphid(index) {
    const bed = state.beds[index];
    if (bed === undefined || bed.aphid === null) return false;
    bed.aphid = null;
    return true;
  }

  function refillCan() {
    if (state.can.pours >= CAN_POURS) return false;
    state.can.pours = CAN_POURS;
    return true;
  }

  // ---- the clock: one fixed step of garden time ----

  function step(dt) {
    if (state.over) return EVENT_NONE;
    let events = EVENT_NONE;

    // The pour flash is one frame's worth of drawing; the droplets carry the rest.
    state.canAt.pouring = false;

    if (state.messageT > 0) {
      state.messageT -= dt;
      if (state.messageT <= 0) state.message = '';
    }

    // The can refills slowly on its own, one pour at a time.
    if (state.can.pours < CAN_POURS) {
      state.can.refillT += dt;
      if (state.can.refillT >= CAN_REFILL_SECONDS) {
        state.can.refillT = 0;
        state.can.pours += 1;
      }
    }

    // Combo window runs out.
    if (state.combo.timer > 0) {
      state.combo.timer -= dt;
      if (state.combo.timer <= 0) {
        state.combo.streak = 0;
        state.combo.mult = 1;
        state.combo.lastCrop = null;
      }
    }

    // Rain waters every bed while it lasts.
    const weather = state.weather;
    if (weather.raining) {
      weather.rainT -= dt;
      for (const bed of state.beds) bed.wet = Math.max(bed.wet, 0.6);
      if (weather.rainT <= 0) weather.raining = false;
    }

    // Wet soil dries out.
    for (const bed of state.beds) {
      if (bed.wet > 0) bed.wet = Math.max(0, bed.wet - dt);
      if (bed.wither > 0) bed.wither = Math.max(0, bed.wither - dt);
    }

    // Growth ticks: a wet bed advances; out-of-season crops grow at half speed.
    state.growAcc += dt;
    while (state.growAcc >= GROW_TICK_SECONDS) {
      state.growAcc -= GROW_TICK_SECONDS;
      for (const bed of state.beds) {
        if (bed.crop === null || bed.wet <= 0) continue;
        bed.crop.progress = Math.min(
          CROPS[bed.crop.type].ticks,
          bed.crop.progress + (inSeason(bed.crop.type) ? 1 : 0.5),
        );
      }
    }

    // Aphids: spawn on a random cropped bed, then eat one tick every few seconds.
    state.pestT -= dt;
    if (state.pestT <= 0) {
      state.pestT = 6 + random() * 4;
      const cropped = state.beds
        .map((bed, index) => ({ bed, index }))
        .filter(({ bed }) => bed.crop !== null && stageOf(bed) >= 1 && bed.aphid === null);
      if (cropped.length > 0) {
        const pick = randomPick(random, cropped);
        pick.bed.aphid = { eatT: PEST_EAT_SECONDS };
      }
    }
    for (const bed of state.beds) {
      if (bed.aphid === null || bed.crop === null) continue;
      bed.aphid.eatT -= dt;
      if (bed.aphid.eatT <= 0) {
        bed.aphid.eatT = PEST_EAT_SECONDS;
        bed.crop.progress -= 1;
        if (bed.crop.progress <= 0) {
          bed.crop = null;
          bed.aphid = null;
          say('Aphids ate a crop down to nothing!');
        }
      }
    }

    // Bees: sunflowers draw them in; a bee pollinates a neighbouring bed (+1 tick).
    state.beeT -= dt;
    if (state.beeT <= 0) {
      state.beeT = 4 + random() * 3;
      const flowers = state.beds
        .map((bed, index) => ({ bed, index }))
        .filter(({ bed }) => bed.crop !== null && bed.crop.type === 'sunflower' && stageOf(bed) >= 2);
      if (flowers.length > 0) {
        const flower = randomPick(random, flowers);
        const rect = bedRect(flower.index);
        state.bees.push({
          x: rect.x + rect.w / 2,
          y: -10,
          tx: rect.x + rect.w / 2,
          ty: rect.y + 20,
          phase: 'flower',
          from: flower.index,
          trail: [],
        });
      }
    }
    for (let i = state.bees.length - 1; i >= 0; i -= 1) {
      const bee = state.bees[i];
      const dx = bee.tx - bee.x;
      const dy = bee.ty - bee.y;
      const dist = Math.hypot(dx, dy);
      const speed = 260 * dt;
      if (dist <= speed) {
        bee.x = bee.tx;
        bee.y = bee.ty;
        if (bee.phase === 'flower') {
          const col = bee.from % COLS;
          const row = Math.floor(bee.from / COLS);
          const neighbours = NEIGHBOURS.map(([dc, dr]) => {
            const c = col + dc;
            const r = row + dr;
            return c < 0 || c >= COLS || r < 0 || r >= ROWS ? -1 : r * COLS + c;
          }).filter((index) => index >= 0 && state.beds[index].crop !== null && !isRipe(state.beds[index]));
          if (neighbours.length > 0) {
            const target = randomPick(random, neighbours);
            const rect = bedRect(target);
            bee.tx = rect.x + rect.w / 2;
            bee.ty = rect.y + rect.h / 2;
            bee.phase = 'pollinate';
            bee.target = target;
          } else {
            bee.phase = 'leave';
            bee.ty = -20;
          }
        } else if (bee.phase === 'pollinate') {
          const bed = state.beds[bee.target];
          if (bed.crop !== null) {
            bed.crop.progress = Math.min(CROPS[bed.crop.type].ticks, bed.crop.progress + 1);
            addParticles('sparkle', bee.x, bee.y, 8, '#ffe98a');
          }
          bee.phase = 'leave';
          bee.ty = -20;
        } else {
          state.bees.splice(i, 1);
          continue;
        }
      } else {
        bee.x += (dx / dist) * speed;
        bee.y += (dy / dist) * speed;
      }
      bee.trail.push({ x: bee.x, y: bee.y });
      if (bee.trail.length > 12) bee.trail.shift();
    }

    // Particles fade.
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.age >= p.life) state.particles.splice(i, 1);
    }

    // The calendar: days pass, seasons turn, Winter withers what is left standing.
    state.dayT += dt;
    if (state.dayT >= DAY_SECONDS) {
      state.dayT -= DAY_SECONDS;
      state.day += 1;
      if (state.day > DAYS_PER_SEASON) {
        state.day = 1;
        state.season += 1;
        if (state.season > 3) {
          // The year ends at the last day of Winter: stay there so the calendar and
          // the sky keep painting Winter while the Year End screen is up.
          state.season = 3;
          state.day = DAYS_PER_SEASON;
          state.over = true;
          return events | EVENT_YEAR_END;
        }
        const goal = SEASONS[state.season].goal;
        state.goal = { crop: goal.crop, target: goal.target, progress: 0, done: false };
        events |= EVENT_SEASON;
        if (state.season === 3) {
          let lost = 0;
          for (const bed of state.beds) {
            if (bed.crop !== null) {
              bed.crop = null;
              bed.aphid = null;
              bed.wither = 2.5;
              lost += 1;
            }
          }
          if (lost > 0) {
            say(`Winter came — ${lost} unharvested crop${lost === 1 ? '' : 's'} withered.`);
            events |= EVENT_WITHER;
          } else {
            say('Winter came. The beds are bare — plant on, gardener.');
          }
        } else {
          say(`${SEASONS[state.season].name} has come.`);
        }
      }
      // A new day rolls the weather for the season.
      const season = SEASONS[state.season];
      if (random() < season.rainChance) {
        weather.raining = true;
        weather.rainT = 3 + random() * 4;
        events |= EVENT_RAIN;
      }
    }

    return events;
  }

  return {
    state,
    reset,
    step,
    stageOf,
    isRipe,
    inSeason,
    plantBed,
    waterBed,
    harvestBed,
    shooAphid,
    refillCan,
    say,
  };
}

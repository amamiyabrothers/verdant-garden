// All canvas drawing for VERDANT: the seasonal sky and garden, beds with crops at every
// growth stage, the pond, the watering can and its droplets, bees and aphids, the HUD
// (coins, season calendar, seed and harvest inventories, can gauge, combo) and the four
// screens (title, play, paused, year end). Nothing here changes the world — it only paints
// the state it is given, at the fixed 1280x720 logical size.

import {
  CALENDAR, CAN_PANEL, CAN_POURS, COLS, CROP_ORDER, CROPS, FIELD, FONT, HARVEST_PANEL,
  PACKETS, PALETTE, POND, ROWS, SEASONS, bedRect, inside, packetRect,
} from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** Growth stage of a bed's crop, from its progress (0 seed, 1 sprout, 2 growing, 3 ripe). */
function stageOf(state, bed) {
  if (bed.crop === null) return -1;
  const crop = CROPS[bed.crop.type];
  if (bed.crop.progress >= crop.ticks) return 3;
  return Math.min(2, Math.floor((bed.crop.progress / crop.ticks) * 3));
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;

  // ---- backdrop: sky gradient, sun, grass, season dressing ----

  function drawSky(state) {
    // Clamped: the year ends on Winter's last day, and a shot may stage any season.
    const season = SEASONS[Math.min(state.season, SEASONS.length - 1)];
    const gradient = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, season.skyTop);
    gradient.addColorStop(1, season.skyBottom);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);

    // The sun (a pale winter sun, a low autumn one) — clear of the coins and the calendar.
    ctx.fillStyle = state.season === 3 ? 'rgba(255, 250, 220, 0.85)' : 'rgba(255, 236, 160, 0.95)';
    ctx.beginPath();
    ctx.arc(780, 48, state.season === 3 ? 24 : 30, 0, Math.PI * 2);
    ctx.fill();

    // Grass: the lower two-thirds of the field, with a soft mowing stripe.
    ctx.fillStyle = season.grass;
    ctx.fillRect(0, 116, FIELD.width, FIELD.height - 116);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
    for (let stripe = 0; stripe < 4; stripe += 1) {
      ctx.fillRect(0, 116 + stripe * 152, FIELD.width, 76);
    }
    ctx.strokeStyle = PALETTE.grassLine;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 116);
    ctx.lineTo(FIELD.width, 116);
    ctx.stroke();
  }

  function drawWeather(state, time) {
    if (state.weather.raining) {
      ctx.strokeStyle = 'rgba(70, 130, 200, 0.55)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 42; i += 1) {
        const x = ((i * 137 + time * 340) % 1400) - 60;
        const y = ((i * 211 + time * 620) % 560) + 120;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 9, y + 22);
        ctx.stroke();
      }
      drawCloud(300, 58, 1.0, 'rgba(120, 130, 145, 0.9)');
    }
    if (state.season === 2) {
      // Falling leaves in Autumn.
      ctx.fillStyle = 'rgba(214, 132, 44, 0.85)';
      for (let i = 0; i < 14; i += 1) {
        const x = ((i * 173 + time * 26) % 1340) - 30;
        const y = ((i * 97 + time * 52) % 560) + 120;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.sin(time * 2 + i) * 0.7);
        ctx.fillRect(-5, -2, 10, 5);
        ctx.restore();
      }
    }
    if (state.season === 3) {
      // Snowflakes in Winter.
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      for (let i = 0; i < 22; i += 1) {
        const x = ((i * 149 + time * 18) % 1320) - 20;
        const y = ((i * 89 + time * 42) % 560) + 120;
        ctx.beginPath();
        ctx.arc(x, y, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawCloud(x, y, scale, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 20 * scale, 0, Math.PI * 2);
    ctx.arc(x + 22 * scale, y - 6 * scale, 16 * scale, 0, Math.PI * 2);
    ctx.arc(x + 44 * scale, y, 18 * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  // ---- the garden: beds, crops, pond, creatures ----

  function drawCrop(cx, baseY, cropKey, stage) {
    const crop = CROPS[cropKey];
    const ground = baseY;
    ctx.strokeStyle = crop.plant;
    ctx.fillStyle = crop.plant;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    if (stage === 0) {
      // A seed: a small soil mound with a green tip.
      ctx.fillStyle = '#54331d';
      ctx.beginPath();
      ctx.ellipse(cx, ground - 3, 14, 6, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = crop.plant;
      ctx.beginPath();
      ctx.ellipse(cx, ground - 8, 4, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    if (stage === 1) {
      // A sprout: a short stem with two leaves.
      ctx.beginPath();
      ctx.moveTo(cx, ground);
      ctx.lineTo(cx, ground - 20);
      ctx.stroke();
      leaf(cx - 9, ground - 18, -0.7);
      leaf(cx + 9, ground - 18, 0.7);
      return;
    }
    const tall = cropKey === 'sunflower' ? 58 : 40;
    const top = ground - tall;
    ctx.beginPath();
    ctx.moveTo(cx, ground);
    ctx.lineTo(cx, top);
    ctx.stroke();
    leaf(cx - 12, ground - 16, -0.7);
    leaf(cx + 12, ground - 22, 0.7);
    if (stage === 2) {
      // Growing: buds, no fruit yet.
      ctx.fillStyle = crop.fruit;
      for (const [bx, by] of [[-8, top + 6], [8, top + 2], [0, top - 2]]) {
        ctx.beginPath();
        ctx.arc(cx + bx, by, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }
    // Ripe: the full crop, fruit and all.
    if (cropKey === 'tomato') {
      for (const [fx, fy, fr] of [[-14, top + 8, 9], [12, top + 4, 10], [0, top + 16, 9]]) {
        ctx.fillStyle = crop.fruit;
        ctx.beginPath();
        ctx.arc(cx + fx, fy, fr, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#7a1f1f';
        ctx.beginPath();
        ctx.arc(cx + fx - 2, fy - 2, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (cropKey === 'carrot') {
      ctx.strokeStyle = crop.plant;
      ctx.lineWidth = 5;
      for (const tilt of [-0.5, 0, 0.5]) {
        ctx.beginPath();
        ctx.moveTo(cx, top + 6);
        ctx.lineTo(cx + tilt * 26, top - 14);
        ctx.stroke();
      }
      ctx.fillStyle = crop.fruit;
      ctx.beginPath();
      ctx.moveTo(cx - 11, top + 4);
      ctx.lineTo(cx + 11, top + 4);
      ctx.lineTo(cx, top + 26);
      ctx.closePath();
      ctx.fill();
    } else if (cropKey === 'pumpkin') {
      ctx.fillStyle = crop.fruit;
      ctx.beginPath();
      ctx.ellipse(cx, top + 14, 22, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c47a08';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, top + 14, 12, 17, 0, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, top - 2);
      ctx.quadraticCurveTo(cx + 4, top - 8, cx + 2, top - 10);
      ctx.stroke();
    } else {
      // Sunflower: a tall stem and one big yellow head.
      ctx.fillStyle = crop.fruit;
      for (let petal = 0; petal < 8; petal += 1) {
        const angle = (petal / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(
          cx + Math.cos(angle) * 13, top - 4 + Math.sin(angle) * 13,
          8, 5, angle, 0, Math.PI * 2,
        );
        ctx.fill();
      }
      ctx.fillStyle = '#6b4423';
      ctx.beginPath();
      ctx.arc(cx, top - 4, 10, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function leaf(x, y, tilt) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.beginPath();
    ctx.ellipse(0, 0, 11, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBed(state, index, time) {
    const bed = state.beds[index];
    const r = bedRect(index);
    const ripe = bed.crop !== null && stageOf(state, bed) === 3;
    ctx.fillStyle = bed.wet > 0 ? PALETTE.soilWet : PALETTE.soil;
    roundRect(ctx, r.x, r.y, r.w, r.h, 12);
    ctx.fill();
    ctx.strokeStyle = PALETTE.soilLine;
    ctx.lineWidth = 3;
    ctx.stroke();
    // Furrows.
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.18)';
    ctx.lineWidth = 2;
    for (const fy of [r.y + 30, r.y + 60]) {
      ctx.beginPath();
      ctx.moveTo(r.x + 10, fy);
      ctx.lineTo(r.x + r.w - 10, fy);
      ctx.stroke();
    }
    if (bed.wither > 0) {
      // A withered grey stalk: the crop Winter killed.
      ctx.strokeStyle = '#8a8a7a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(r.x + r.w / 2, r.y + r.h - 12);
      ctx.quadraticCurveTo(r.x + r.w / 2 + 14, r.y + r.h - 40, r.x + r.w / 2 + 4, r.y + r.h - 52);
      ctx.stroke();
    } else if (bed.crop !== null) {
      if (ripe) {
        // A golden glow ring so ripe beds read instantly at contact-sheet size.
        const pulse = 0.55 + Math.sin(time * 4) * 0.2;
        ctx.strokeStyle = `rgba(255, 210, 63, ${pulse})`;
        ctx.lineWidth = 5;
        roundRect(ctx, r.x + 3, r.y + 3, r.w - 6, r.h - 6, 10);
        ctx.stroke();
      }
      drawCrop(r.x + r.w / 2, r.y + r.h - 12, bed.crop.type, stageOf(state, bed));
    }
    // The selection frame on the keyboard-selected bed.
    if (index === state.selected) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      roundRect(ctx, r.x - 3, r.y - 3, r.w + 6, r.h + 6, 12);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (bed.aphid !== null) {
      // Aphids: a dark cluster with a red "!" so the threat is obvious.
      ctx.fillStyle = '#2b2118';
      ctx.beginPath();
      ctx.arc(r.x + 24, r.y + 18, 6, 0, Math.PI * 2);
      ctx.arc(r.x + 34, r.y + 24, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.danger;
      ctx.font = 'bold 26px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', r.x + r.w - 22, r.y + 22);
    }
  }

  function drawPond(state) {
    const cx = POND.x + POND.w / 2;
    const cy = POND.y + POND.h / 2;
    ctx.fillStyle = '#7cc4e8';
    ctx.beginPath();
    ctx.ellipse(cx, cy, POND.w / 2, POND.h / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4a9ecf';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 12, POND.w / 2 - 14, POND.h / 2 - 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(cx - 10, cy - 26, 34, 10, -0.25, 0.3, Math.PI - 0.6);
    ctx.stroke();
    ctx.fillStyle = '#12384f';
    ctx.font = 'bold 21px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('POND', cx, cy - 6);
    ctx.font = '15px ' + FONT;
    ctx.fillText('click to refill the can', cx, cy + 18);
    if (state.can.pours < CAN_POURS) {
      ctx.fillStyle = '#12384f';
      ctx.font = 'bold 15px ' + FONT;
      ctx.fillText(`can ${state.can.pours}/${CAN_POURS}`, cx, cy + 42);
    }
  }

  function drawBees(state) {
    for (const bee of state.bees) {
      ctx.strokeStyle = 'rgba(90, 70, 20, 0.5)';
      ctx.lineWidth = 2;
      ctx.setLineDash([2, 5]);
      ctx.beginPath();
      for (let i = 0; i < bee.trail.length; i += 1) {
        const point = bee.trail[i];
        if (i === 0) ctx.moveTo(point.x, point.y);
        else ctx.lineTo(point.x, point.y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#2b2b22';
      ctx.beginPath();
      ctx.ellipse(bee.x, bee.y - 4, 7, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.bee;
      ctx.beginPath();
      ctx.arc(bee.x, bee.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2b2b22';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bee.x - 3, bee.y - 5);
      ctx.lineTo(bee.x - 3, bee.y + 5);
      ctx.moveTo(bee.x + 3, bee.y - 5);
      ctx.lineTo(bee.x + 3, bee.y + 5);
      ctx.stroke();
    }
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      const alpha = 1 - p.age / p.life;
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /** The watering can, drawn at (x, y) — tilted, spout first, with droplets while pouring. */
  function drawCan(x, y, pouring, time) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.25);
    ctx.fillStyle = '#5b7d8a';
    roundRect(ctx, -26, -14, 52, 30, 8);
    ctx.fill();
    ctx.fillStyle = '#476470';
    ctx.fillRect(-26, -14, 52, 8);
    ctx.strokeStyle = '#476470';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(26, -4);
    ctx.lineTo(46, 6);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-26, 2, 10, Math.PI / 2, (Math.PI * 3) / 2);
    ctx.stroke();
    ctx.restore();
    if (pouring) {
      ctx.fillStyle = '#5fb8e8';
      for (let i = 0; i < 5; i += 1) {
        const dropY = y + 22 + ((time * 260 + i * 18) % 46);
        ctx.beginPath();
        ctx.arc(x + 40 + i * 3, dropY, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // ---- the HUD ----

  function drawCoin(x, y, radius) {
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.goldDark;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = PALETTE.goldDark;
    ctx.font = `bold ${Math.round(radius)}px ` + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('C', x, y + 1);
  }

  function drawCoins(state, best) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    drawCoin(545, 30, 16);
    ctx.fillStyle = '#2b2b22';
    ctx.font = 'bold 42px ' + FONT;
    ctx.fillText(String(state.coins), 600, 44);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '15px ' + FONT;
    ctx.fillText(`BEST ${best}`, 600, 68);
    if (state.combo.streak >= 2) {
      const fraction = Math.max(0, state.combo.timer / 5);
      ctx.fillStyle = '#7a4a00';
      ctx.font = 'bold 24px ' + FONT;
      ctx.fillText(`COMBO x${state.combo.mult}`, 600, 96);
      ctx.fillStyle = 'rgba(122, 74, 0, 0.25)';
      roundRect(ctx, 520, 102, 160, 8, 4);
      ctx.fill();
      ctx.fillStyle = '#f59e0b';
      roundRect(ctx, 520, 102, 160 * fraction, 8, 4);
      ctx.fill();
    }
    if (state.message !== '') {
      // A pill behind the toast so it reads over the garden beds.
      ctx.font = 'bold 20px ' + FONT;
      const width = ctx.measureText(state.message).width + 28;
      ctx.fillStyle = 'rgba(255, 251, 235, 0.94)';
      roundRect(ctx, 600 - width / 2, 124, width, 32, 16);
      ctx.fill();
      ctx.strokeStyle = PALETTE.panelEdge;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#3d2f10';
      ctx.fillText(state.message, 600, 146);
    }
  }

  function drawCalendar(state) {
    const season = SEASONS[Math.min(state.season, SEASONS.length - 1)];
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, CALENDAR.x, CALENDAR.y, CALENDAR.w, CALENDAR.h, 12);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 24px ' + FONT;
    ctx.fillText(`${season.name} · Day ${state.day}/8`, CALENDAR.x + 16, CALENDAR.y + 32);
    // Season progress: (day - 1 + fraction of today) across 8 days.
    const seasonFraction = (state.day - 1 + state.dayT / 4) / 8;
    ctx.fillStyle = 'rgba(43, 43, 34, 0.18)';
    roundRect(ctx, CALENDAR.x + 16, CALENDAR.y + 44, CALENDAR.w - 32, 10, 5);
    ctx.fill();
    ctx.fillStyle = season.name === 'WINTER' ? '#7fa3c4' : '#e8a13a';
    roundRect(ctx, CALENDAR.x + 16, CALENDAR.y + 44, (CALENDAR.w - 32) * seasonFraction, 10, 5);
    ctx.fill();
    ctx.font = '16px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    const weatherText = state.weather.raining ? 'Rain — beds watered free' : 'Clear skies';
    ctx.fillText(weatherText, CALENDAR.x + 16, CALENDAR.y + 76);
    const goal = state.goal;
    const goalCrop = CROPS[goal.crop];
    ctx.fillStyle = goal.done ? '#2e7d32' : PALETTE.text;
    ctx.font = 'bold 16px ' + FONT;
    ctx.fillText(
      goal.done
        ? `Goal done: ${goal.target} ${goalCrop.name}s  ✓  +25`
        : `Goal: harvest ${goal.target} ${goalCrop.name}s  (${goal.progress}/${goal.target})`,
      CALENDAR.x + 16,
      CALENDAR.y + 97,
    );
  }

  function drawPackets(state) {
    for (let i = 0; i < CROP_ORDER.length; i += 1) {
      const key = CROP_ORDER[i];
      const crop = CROPS[key];
      const r = packetRect(i);
      const selected = i === state.selectedPacket;
      ctx.fillStyle = crop.packet;
      roundRect(ctx, r.x, r.y + (selected ? -4 : 0), r.w, r.h, 10);
      ctx.fill();
      ctx.strokeStyle = selected ? PALETTE.goldDark : PALETTE.panelEdge;
      ctx.lineWidth = selected ? 4 : 2;
      ctx.stroke();
      ctx.fillStyle = crop.fruit;
      ctx.beginPath();
      ctx.arc(r.x + r.w / 2, r.y + 30, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 15px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText(crop.name, r.x + r.w / 2, r.y + 62);
      ctx.font = '15px ' + FONT;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(`x${state.seeds[key]}  ·  key ${crop.keyHint}`, r.x + r.w / 2, r.y + 84);
      ctx.fillText(`${crop.value} coins · ${crop.ticks} ticks`, r.x + r.w / 2, r.y + 104);
    }
  }

  function drawCanPanel(state) {
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, CAN_PANEL.x, CAN_PANEL.y, CAN_PANEL.w, CAN_PANEL.h, 12);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    drawCan(CAN_PANEL.x + 56, CAN_PANEL.y + 44, false, 0);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 18px ' + FONT;
    ctx.fillText('Watering can', CAN_PANEL.x + 100, CAN_PANEL.y + 34);
    ctx.font = '14px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('hold mouse on a bed', CAN_PANEL.x + 100, CAN_PANEL.y + 56);
    // Ten pour segments.
    const segW = 15;
    for (let i = 0; i < CAN_POURS; i += 1) {
      ctx.fillStyle = i < state.can.pours ? PALETTE.water : 'rgba(43, 43, 34, 0.15)';
      roundRect(ctx, CAN_PANEL.x + 100 + i * (segW + 2), CAN_PANEL.y + 70, segW, 16, 3);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '14px ' + FONT;
    ctx.fillText('W waters · pond refills', CAN_PANEL.x + 100, CAN_PANEL.y + 104);
  }

  function drawHarvestPanel(state) {
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, HARVEST_PANEL.x, HARVEST_PANEL.y, HARVEST_PANEL.w, HARVEST_PANEL.h, 12);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 18px ' + FONT;
    ctx.fillText('Harvest', HARVEST_PANEL.x + 16, HARVEST_PANEL.y + 30);
    ctx.font = '15px ' + FONT;
    let x = HARVEST_PANEL.x + 14;
    for (const key of CROP_ORDER) {
      const crop = CROPS[key];
      ctx.fillStyle = crop.fruit;
      ctx.beginPath();
      ctx.arc(x + 8, HARVEST_PANEL.y + 58, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(`${crop.name} ${state.harvested[key]}`, x + 22, HARVEST_PANEL.y + 63);
      x += 104;
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '15px ' + FONT;
    ctx.fillText(
      `Total harvested ${state.totalHarvests}  ·  Earned ${state.totalEarned} coins  ·  Best combo x${state.bestCombo}`,
      HARVEST_PANEL.x + 16,
      HARVEST_PANEL.y + 96,
    );
  }

  function drawTitle(state) {
    ctx.fillStyle = 'rgba(255, 251, 235, 0.94)';
    roundRect(ctx, 340, 150, 600, 400, 18);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#2e7d32';
    ctx.font = 'bold 84px ' + FONT;
    ctx.fillText('VERDANT', 640, 250);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '32px ' + FONT;
    ctx.fillText("A Gardener's Year", 640, 300);
    ctx.font = '20px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Plant · Water · Harvest — four seasons, one year,', 640, 350);
    ctx.fillText('and Winter takes whatever is still in the ground.', 640, 378);
    ctx.fillStyle = '#2b2b22';
    ctx.font = 'bold 24px ' + FONT;
    ctx.fillText('Click or press Enter to play', 640, 436);
    ctx.font = '17px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Click a bed to select it · 1–4 plant · W or hold mouse to water', 640, 480);
    ctx.fillText('Space harvests · click aphids to shoo them · click the pond to refill', 640, 506);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(20, 24, 18, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 64px ' + FONT;
    ctx.fillText('PAUSED', 640, 340);
    ctx.font = '22px ' + FONT;
    ctx.fillText('P or Esc to keep gardening', 640, 386);
  }

  function drawYearEnd(state, best) {
    ctx.fillStyle = 'rgba(20, 24, 18, 0.45)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = 'rgba(255, 251, 235, 0.97)';
    roundRect(ctx, 330, 110, 620, 500, 18);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#2e7d32';
    ctx.font = 'bold 56px ' + FONT;
    ctx.fillText('YEAR END', 640, 190);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '20px ' + FONT;
    ctx.fillText('The snow has settled. The year is done.', 640, 224);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 24px ' + FONT;
    ctx.fillText('FINAL SCORE', 640, 282);
    drawCoin(540, 322, 22);
    ctx.fillStyle = '#2b2b22';
    ctx.font = 'bold 64px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillText(String(state.totalEarned), 574, 344);
    ctx.textAlign = 'center';
    ctx.font = '19px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`Best score ${Math.max(best, state.totalEarned)}`, 640, 384);
    let x = 400;
    for (const key of CROP_ORDER) {
      const crop = CROPS[key];
      ctx.fillStyle = crop.fruit;
      ctx.beginPath();
      ctx.arc(x, 424, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 20px ' + FONT;
      ctx.textAlign = 'left';
      ctx.fillText(`${crop.name} ${state.harvested[key]}`, x + 18, 431);
      x += 132;
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = '20px ' + FONT;
    ctx.fillText(
      `Total harvested ${state.totalHarvests}   ·   Best combo x${state.bestCombo}`,
      640, 480,
    );
    ctx.font = 'bold 24px ' + FONT;
    ctx.fillText('Press R or click to plant a new year', 640, 540);
  }

  // ---- the frame ----

  /** Paint one frame. `pointer` is the live mouse position, or null in a staged shot. */
  function draw(state, screen, best, pointer) {
    const time = performance.now() / 1000;
    ctx.clearRect(0, 0, FIELD.width, FIELD.height);
    drawSky(state);
    drawWeather(state, time);
    for (let index = 0; index < COLS * ROWS; index += 1) drawBed(state, index, time);
    drawPond(state);
    drawBees(state);
    drawParticles(state);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
      // The can rides with the pointer over the garden; in a staged shot it sits where
      // the shot put it, pouring over a bed.
      const canPos = pointer !== null && pointer.y < 560 && pointer.y > 116
        ? { x: pointer.x, y: pointer.y, pouring: pointer.down }
        : state.canAt;
      if (screen === SCREEN_PLAY) drawCan(canPos.x, canPos.y, canPos.pouring, time);
    }
    drawCoins(state, best);
    drawCalendar(state);
    drawPackets(state);
    drawCanPanel(state);
    drawHarvestPanel(state);
    if (screen === SCREEN_TITLE) drawTitle(state);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawYearEnd(state, best);
  }

  return { draw };
}

/** Hit-test helpers for main.js: which bed, packet, or pond a logical point lands on. */
export function bedAt(x, y) {
  for (let index = 0; index < COLS * ROWS; index += 1) {
    if (inside(bedRect(index), x, y)) return index;
  }
  return -1;
}

export function packetAt(x, y) {
  for (let i = 0; i < CROP_ORDER.length; i += 1) {
    if (inside(packetRect(i), x, y)) return i;
  }
  return -1;
}

export function pondAt(x, y) {
  const cx = POND.x + POND.w / 2;
  const cy = POND.y + POND.h / 2;
  const dx = (x - cx) / (POND.w / 2);
  const dy = (y - cy) / (POND.h / 2);
  return dx * dx + dy * dy <= 1;
}

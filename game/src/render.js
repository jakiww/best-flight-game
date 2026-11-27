// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. A dusk alpine sky, two parallax ridges, drifting clouds, rolling terrain with
// trees, houses and runways, the plane itself, and a lit instrument HUD. Text that holds
// a number is rebuilt only when the number changes, so a frame allocates nothing.
import { FIELD, FONT, LIVES, PALETTE, PLANE, RING, STORM } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 32, bottom: 76 };
const CLOUD_COUNT = 14;

function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}

/** A deterministic wobble in [0, 1) for a whole-number index, from the index alone. */
function hash01(index) {
  let h = (index * 374761393 + 668265263) ^ 0x5bf03635;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const altLabel = cachedLabel('ALT ');
  const speedLabel = cachedLabel('SPD ');
  const headingLabel = cachedLabel('HDG ');
  const scoreLabel = cachedLabel('SCORE ');
  const ringsLabel = cachedLabel('RINGS ');
  const missionLabel = cachedLabel('SORTIE ');
  const finalLabel = cachedLabel('SCORE ');
  const bestLabel = cachedLabel('BEST ');
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function plainText(value, x, y, size, color, align) {
    if (!fonts.has('p' + size)) fonts.set('p' + size, `${size}px ${FONT}`);
    context.font = fonts.get('p' + size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  /** Screen x of a world x, given the plane's world distance. */
  function screenX(wx, distance) {
    return PLANE.x + (wx - distance);
  }

  function drawSky(state) {
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, PALETTE.skyTop);
    gradient.addColorStop(0.55, PALETTE.skyMid);
    gradient.addColorStop(0.82, PALETTE.skyLow);
    gradient.addColorStop(1, PALETTE.skyLow);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Low sun with a warm halo, sinking toward the ridge.
    const glow = context.createRadialGradient(1050, 150, 8, 1050, 150, 150);
    glow.addColorStop(0, PALETTE.sunGlow);
    glow.addColorStop(1, 'rgba(255, 157, 92, 0)');
    context.fillStyle = glow;
    context.fillRect(900, 0, 300, 300);
    context.fillStyle = PALETTE.sun;
    context.beginPath();
    context.arc(1050, 150, 34, 0, Math.PI * 2);
    context.fill();
  }

  function drawRidge(distance, parallax, baseY, color, snowLine) {
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(0, FIELD.height);
    for (let sx = 0; sx <= FIELD.width; sx += 32) {
      const wx = (distance * parallax + sx) * (1 / parallax);
      const h = 60 * Math.sin(wx * 0.0011 + 2.1) + 42 * Math.sin(wx * 0.0029 + 0.7) + 24 * Math.sin(wx * 0.0061 + 4.4);
      context.lineTo(sx, baseY - 70 - h);
    }
    context.lineTo(FIELD.width, FIELD.height);
    context.closePath();
    context.fill();
    // Snow on the highest peaks only: a cap where this point of the ridge stands
    // above both its neighbours, so the snow reads as peaks, not a row of tents.
    context.fillStyle = PALETTE.snow;
    for (let sx = 32; sx <= FIELD.width - 32; sx += 32) {
      const ridgeAt = (x) => {
        const wx = (distance * parallax + x) * (1 / parallax);
        return 60 * Math.sin(wx * 0.0011 + 2.1) + 42 * Math.sin(wx * 0.0029 + 0.7) + 24 * Math.sin(wx * 0.0061 + 4.4);
      };
      const h = ridgeAt(sx);
      if (h <= ridgeAt(sx - 32) || h <= ridgeAt(sx + 32)) continue;
      const peakY = baseY - 70 - h;
      if (peakY >= snowLine) continue;
      context.beginPath();
      context.moveTo(sx - 26, peakY + 30);
      context.lineTo(sx, peakY);
      context.lineTo(sx + 26, peakY + 30);
      context.closePath();
      context.fill();
    }
  }

  function drawClouds(state) {
    for (let index = 0; index < CLOUD_COUNT; index += 1) {
      const base = hash01(index * 7 + 1) * 2600;
      const span = FIELD.width + 480;
      let sx = (base - state.distance * 0.35) % span;
      if (sx < -240) sx += span;
      const sy = 50 + hash01(index * 13 + 5) * 210;
      const size = 34 + hash01(index * 3 + 2) * 42;
      context.fillStyle = 'rgba(244, 237, 226, 0.85)';
      context.beginPath();
      context.ellipse(sx, sy, size, size * 0.42, 0, 0, Math.PI * 2);
      context.ellipse(sx + size * 0.7, sy + 6, size * 0.7, size * 0.36, 0, 0, Math.PI * 2);
      context.ellipse(sx - size * 0.7, sy + 8, size * 0.62, size * 0.32, 0, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawTerrain(state, groundAt) {
    context.beginPath();
    context.moveTo(-20, FIELD.height);
    for (let sx = -20; sx <= FIELD.width + 20; sx += 16) {
      const wx = state.distance + (sx - PLANE.x);
      context.lineTo(sx, groundAt(wx));
    }
    context.lineTo(FIELD.width + 20, FIELD.height);
    context.closePath();
    const gradient = context.createLinearGradient(0, 480, 0, FIELD.height);
    gradient.addColorStop(0, PALETTE.terrainLight);
    gradient.addColorStop(0.5, PALETTE.terrain);
    gradient.addColorStop(1, PALETTE.terrainDark);
    context.fillStyle = gradient;
    context.fill();
    // Trees and houses, placed by segment hash so they never jump around.
    const firstSegment = Math.floor((state.distance - PLANE.x - 40) / 170);
    const lastSegment = Math.floor((state.distance - PLANE.x + FIELD.width + 40) / 170);
    for (let segment = firstSegment; segment <= lastSegment; segment += 1) {
      const wx = segment * 170 + hash01(segment * 5 + 11) * 120;
      const sx = screenX(wx, state.distance);
      const gy = groundAt(wx);
      if (hash01(segment * 3 + 4) < 0.55) {
        // A pine: two stacked triangles.
        context.fillStyle = PALETTE.tree;
        context.beginPath();
        context.moveTo(sx, gy - 34);
        context.lineTo(sx - 11, gy - 8);
        context.lineTo(sx + 11, gy - 8);
        context.closePath();
        context.moveTo(sx, gy - 46);
        context.lineTo(sx - 8, gy - 26);
        context.lineTo(sx + 8, gy - 26);
        context.closePath();
        context.fill();
      } else if (hash01(segment * 3 + 4) < 0.72) {
        // A farmhouse: walls, a pitched roof and a lit window.
        context.fillStyle = PALETTE.house;
        context.fillRect(sx - 14, gy - 22, 28, 22);
        context.fillStyle = PALETTE.roof;
        context.beginPath();
        context.moveTo(sx - 17, gy - 22);
        context.lineTo(sx, gy - 34);
        context.lineTo(sx + 17, gy - 22);
        context.closePath();
        context.fill();
        context.fillStyle = PALETTE.sun;
        context.fillRect(sx - 4, gy - 15, 8, 8);
      }
    }
  }

  function drawRunway(state, groundAt) {
    const strips = [
      { from: 0, to: 980 },
      { from: state.missionEnd, to: state.missionEnd + 980 },
    ];
    for (const strip of strips) {
      const x0 = screenX(strip.from, state.distance);
      const x1 = screenX(strip.to, state.distance);
      if (x1 < -40 || x0 > FIELD.width + 40) continue;
      const y = FIELD.groundY;
      context.fillStyle = PALETTE.runway;
      context.fillRect(Math.max(0, x0), y - 4, Math.min(FIELD.width, x1) - Math.max(0, x0), 10);
      context.fillStyle = PALETTE.runwayMark;
      const dashFrom = Math.max(x0 + 30, 0);
      const dashTo = Math.min(x1 - 30, FIELD.width);
      for (let sx = dashFrom; sx < dashTo; sx += 44) {
        context.fillRect(sx, y - 1, 24, 4);
      }
      // Threshold bars and a windsock at the near end.
      if (x0 > -40 && x0 < FIELD.width) {
        context.fillStyle = PALETTE.runwayMark;
        for (let bar = 0; bar < 3; bar += 1) context.fillRect(x0 + 8, y - 26 + bar * 8, 26, 4);
        context.strokeStyle = PALETTE.text;
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(x0 + 44, y - 4);
        context.lineTo(x0 + 44, y - 34);
        context.stroke();
        context.fillStyle = PALETTE.planeRed;
        context.beginPath();
        context.moveTo(x0 + 44, y - 34);
        context.lineTo(x0 + 66, y - 29);
        context.lineTo(x0 + 44, y - 24);
        context.closePath();
        context.fill();
      }
    }
  }

  function drawRings(state) {
    for (const ring of state.rings) {
      if (!ring.active || ring.passed) continue;
      const sx = screenX(ring.wx, state.distance);
      if (sx < -80 || sx > FIELD.width + 80) continue;
      context.save();
      context.shadowColor = PALETTE.ringGlow;
      context.shadowBlur = 18;
      context.strokeStyle = PALETTE.ring;
      context.lineWidth = 7;
      context.beginPath();
      context.arc(sx, ring.y, RING.radius, 0, Math.PI * 2);
      context.stroke();
      context.restore();
      context.strokeStyle = PALETTE.ringGlow;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(sx, ring.y, RING.radius - 9, 0, Math.PI * 2);
      context.stroke();
    }
  }

  function drawStarShape(x, y, radius) {
    context.beginPath();
    for (let point = 0; point < 10; point += 1) {
      const angle = (point * Math.PI) / 5 - Math.PI / 2;
      const r = point % 2 === 0 ? radius : radius * 0.45;
      const px = x + Math.cos(angle) * r;
      const py = y + Math.sin(angle) * r;
      if (point === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    }
    context.closePath();
  }

  function drawPickups(state) {
    for (const star of state.stars) {
      if (!star.active || star.taken) continue;
      const sx = screenX(star.wx, state.distance);
      if (sx < -40 || sx > FIELD.width + 40) continue;
      const pulse = 1 + Math.sin(state.elapsed * 5 + star.wx * 0.01) * 0.12;
      context.fillStyle = '#ffe066';
      drawStarShape(sx, star.y, 14 * pulse);
      context.fill();
      context.fillStyle = '#fff6c9';
      drawStarShape(sx, star.y, 7 * pulse);
      context.fill();
    }
    for (const can of state.fuels) {
      if (!can.active || can.taken) continue;
      const sx = screenX(can.wx, state.distance);
      if (sx < -40 || sx > FIELD.width + 40) continue;
      context.fillStyle = '#37d67a';
      context.beginPath();
      context.roundRect(sx - 13, can.y - 15, 26, 30, 5);
      context.fill();
      context.fillStyle = '#eafff2';
      context.fillRect(sx - 3, can.y - 9, 6, 18);
      context.fillRect(sx - 8, can.y - 4, 16, 6);
    }
  }

  function drawHazards(state) {
    for (const storm of state.storms) {
      if (!storm.active) continue;
      const sx = screenX(storm.wx, state.distance);
      if (sx < -160 || sx > FIELD.width + 160) continue;
      context.fillStyle = PALETTE.stormDark;
      context.beginPath();
      context.ellipse(sx, storm.y, STORM.radiusX, STORM.radiusY, 0, 0, Math.PI * 2);
      context.ellipse(sx - 52, storm.y + 14, 56, 36, 0, 0, Math.PI * 2);
      context.ellipse(sx + 54, storm.y + 12, 60, 38, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.storm;
      context.beginPath();
      context.ellipse(sx, storm.y - 12, STORM.radiusX * 0.8, STORM.radiusY * 0.62, 0, 0, Math.PI * 2);
      context.fill();
      // Rain falling out of the cloud's belly.
      context.strokeStyle = 'rgba(180, 200, 235, 0.5)';
      context.lineWidth = 2;
      context.beginPath();
      for (let drop = 0; drop < 7; drop += 1) {
        const dx = sx - 70 + drop * 24 + Math.sin(state.elapsed * 3 + drop) * 6;
        context.moveTo(dx, storm.y + 34);
        context.lineTo(dx - 5, storm.y + 58);
      }
      context.stroke();
      if (storm.flash > 0) {
        context.strokeStyle = '#fff3a0';
        context.lineWidth = 3;
        context.beginPath();
        context.moveTo(sx + 10, storm.y + 30);
        context.lineTo(sx - 4, storm.y + 62);
        context.lineTo(sx + 8, storm.y + 62);
        context.lineTo(sx - 8, storm.y + 96);
        context.stroke();
      }
    }
    for (const bird of state.birds) {
      if (!bird.active) continue;
      const sx = screenX(bird.wx, state.distance);
      if (sx < -40 || sx > FIELD.width + 40) continue;
      const flap = Math.sin(bird.phase) * 7;
      context.strokeStyle = '#22242e';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(sx - 12, bird.y - flap);
      context.lineTo(sx, bird.y);
      context.lineTo(sx + 12, bird.y - flap);
      context.stroke();
    }
    for (const balloon of state.balloons) {
      if (!balloon.active) continue;
      const sx = screenX(balloon.wx, state.distance);
      if (sx < -80 || sx > FIELD.width + 80) continue;
      context.fillStyle = '#d94f3d';
      context.beginPath();
      context.ellipse(sx, balloon.y, 30, 36, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#f4ede2';
      context.beginPath();
      context.ellipse(sx, balloon.y, 12, 36, 0, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#5a4632';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(sx - 16, balloon.y + 28);
      context.lineTo(sx - 8, balloon.y + 52);
      context.moveTo(sx + 16, balloon.y + 28);
      context.lineTo(sx + 8, balloon.y + 52);
      context.stroke();
      context.fillStyle = '#8a6b45';
      context.fillRect(sx - 9, balloon.y + 52, 18, 13);
    }
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      if (!p.active) continue;
      // Particles store screen coordinates already (they are spawned at the plane's
      // screen spot and drift from there), so they are drawn where they are.
      context.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      context.fillStyle = p.color;
      context.beginPath();
      context.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawPlane(state) {
    const plane = state.plane;
    // Blink while invulnerable after a hit: hidden on every other tenth of a second.
    if (plane.invulnerable > 0 && Math.floor(plane.invulnerable * 10) % 2 === 0) return;
    const angle = clamp(plane.vy / 620, -0.42, 0.42);
    context.save();
    context.translate(PLANE.x, plane.y);
    context.rotate(angle);
    // Propeller: a spinning blade at the nose.
    const spin = state.elapsed * 42;
    context.strokeStyle = 'rgba(40, 44, 60, 0.75)';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(34 + Math.cos(spin) * 16, Math.sin(spin) * 16);
    context.lineTo(34 - Math.cos(spin) * 16, -Math.sin(spin) * 16);
    context.stroke();
    // Fuselage.
    context.fillStyle = PALETTE.planeBody;
    context.beginPath();
    context.ellipse(0, 0, 34, 11, 0, 0, Math.PI * 2);
    context.fill();
    // Red cheatline and tail.
    context.fillStyle = PALETTE.planeRed;
    context.fillRect(-30, 2, 58, 4);
    context.beginPath();
    context.moveTo(-26, -4);
    context.lineTo(-40, -20);
    context.lineTo(-32, -2);
    context.closePath();
    context.fill();
    // Wing.
    context.fillStyle = PALETTE.planeBlue;
    context.beginPath();
    context.moveTo(-6, -2);
    context.lineTo(8, -26);
    context.lineTo(16, -26);
    context.lineTo(10, 0);
    context.closePath();
    context.fill();
    // Cockpit glass.
    context.fillStyle = PALETTE.glass;
    context.beginPath();
    context.ellipse(12, -6, 10, 6, -0.25, 0, Math.PI * 2);
    context.fill();
    // Landing gear when parked or rolling slow.
    if (plane.landed || plane.speed < 170) {
      context.strokeStyle = '#22242e';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(14, 8);
      context.lineTo(14, 15);
      context.moveTo(-16, 8);
      context.lineTo(-16, 15);
      context.stroke();
      context.fillStyle = '#22242e';
      context.beginPath();
      context.arc(14, 17, 4, 0, Math.PI * 2);
      context.arc(-16, 17, 4, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  function drawHud(state, groundAt) {
    const plane = state.plane;
    const ground = groundAt(state.distance);
    const altFt = Math.max(0, Math.round((ground - plane.y) * 3.2));
    const speedKts = Math.round(plane.speed * 0.45);
    const climbDeg = Math.round((Math.atan2(plane.vy, Math.max(plane.speed, 1)) * 180) / Math.PI);
    const heading = 90 + climbDeg;
    // The runway readout: distance to the sortie's strip, ON RWY while the plane is
    // over it, and RWY BEHIND once it has flown past it without landing (the strip
    // is 980px long, the same length the world uses for every runway).
    const onEndStrip = state.distance >= state.missionEnd && state.distance <= state.missionEnd + 980;
    const runwayText = onEndStrip ? 'ON RWY'
      : state.distance > state.missionEnd ? 'RWY BEHIND'
      : `RWY ${((state.missionEnd - state.distance) / 90).toFixed(1)}km`;

    context.fillStyle = 'rgba(13, 16, 38, 0.82)';
    context.fillRect(0, 0, FIELD.width, 64);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(0, 64, FIELD.width, 2);
    context.textBaseline = 'alphabetic';
    text(altLabel(altFt) + ' FT', 20, 42, 22, PALETTE.text, 'left');
    text(speedLabel(speedKts) + ' KT', 178, 42, 22, PALETTE.text, 'left');
    text(headingLabel(heading) + '°', 326, 42, 22, PALETTE.text, 'left');
    text(ringsLabel(`${state.ringsDone}/${state.ringsTotal}`), 478, 42, 22, PALETTE.ring, 'left');
    text(missionLabel(state.mission), 636, 42, 22, PALETTE.text, 'left');
    text(runwayText, 786, 42, 20, PALETTE.muted, 'left');
    text(scoreLabel(Math.floor(state.score)), FIELD.width - 24, 42, 22, PALETTE.text, 'right');
    // Fuel gauge under the score, with a low-fuel flash.
    const fuelX = FIELD.width - 224;
    const fuelW = 200;
    const fuelLow = plane.fuel < 22;
    if (!fuelLow || Math.floor(state.elapsed * 4) % 2 === 0) {
      context.fillStyle = '#22263a';
      context.fillRect(fuelX, 50, fuelW, 8);
      context.fillStyle = fuelLow ? PALETTE.warn : plane.fuel < 50 ? '#ffc93c' : PALETTE.good;
      context.fillRect(fuelX, 50, fuelW * clamp(plane.fuel / 100, 0, 1), 8);
    }
    plainText('FUEL', fuelX - 8, 58, 13, fuelLow ? PALETTE.warn : PALETTE.muted, 'right');
    // Lives as little planes, clear of the score and the fuel gauge.
    for (let life = 0; life < LIVES; life += 1) {
      const lx = 950 + life * 30;
      context.fillStyle = life < state.lives ? PALETTE.planeRed : '#33364a';
      context.beginPath();
      context.ellipse(lx, 26, 11, 4, 0, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.moveTo(lx - 2, 24);
      context.lineTo(lx + 2, 14);
      context.lineTo(lx + 5, 14);
      context.lineTo(lx + 4, 24);
      context.closePath();
      context.fill();
    }
    if (plane.engineOut) {
      text('ENGINE OUT — GLIDE TO THE RUNWAY', FIELD.width / 2, 104, 22, PALETTE.warn, 'center');
    } else if (plane.fuel < 22) {
      text('LOW FUEL', FIELD.width / 2, 104, 22, PALETTE.warn, 'center');
    }
    // Sortie banner, shown for a few seconds after a landing.
    if (state.banner && state.elapsed < state.bannerUntil) {
      context.fillStyle = 'rgba(23, 26, 46, 0.9)';
      const bw = 520;
      context.fillRect((FIELD.width - bw) / 2, 118, bw, 52);
      context.fillStyle = PALETTE.good;
      context.fillRect((FIELD.width - bw) / 2, 118, bw, 3);
      text(state.banner, FIELD.width / 2, 154, 26, PALETTE.good, 'center');
    }
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(23, 26, 46, 0.92)';
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 46, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      plainText(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 22, PALETTE.ring, 'center');
  }

  const TITLE_LINES = [
    'Fly the mail run through the alpine valley.',
    'Thread the gold rings, mind your fuel, land on the strip.',
    '↑ ↓ or W S to climb and descend · ← → or A D for throttle',
    'Hold Shift to boost · Space to brake · P to pause',
    'Mouse: hold and drag to steer toward your pointer.',
    '',
  ];
  const PAUSED_LINES = ['The valley will wait for you.'];
  const OVER_LINES = ['', '', ''];

  /** Paint one frame: sky, ridges, clouds, terrain, runway, things, plane, HUD, panels. */
  function draw(state, screen, best, groundAt) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawSky(state);
    drawRidge(state.distance, 0.12, 560, PALETTE.mountainFar, 470);
    drawRidge(state.distance, 0.28, 600, PALETTE.mountainNear, 520);
    drawClouds(state);
    drawTerrain(state, groundAt);
    drawRunway(state, groundAt);
    drawRings(state);
    drawPickups(state);
    drawHazards(state);
    drawParticles(state);
    drawPlane(state);
    if (state.flash > 0) {
      context.fillStyle = `rgba(255, 60, 40, ${clamp(state.flash * 1.4, 0, 0.5)})`;
      context.fillRect(0, 0, FIELD.width, FIELD.height);
    }
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[5] = bestLabel(best);
      drawPanel('SKY COURIER', TITLE_LINES, 'Press Space or click to take off');
      return;
    }
    drawHud(state, groundAt);
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to keep flying');
    else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = finalLabel(Math.floor(state.score));
      OVER_LINES[1] = `SORTIES FLOWN ${state.mission - 1} · RINGS ${state.ringsDone}/${state.ringsTotal}`;
      OVER_LINES[2] = bestLabel(best);
      drawPanel('Flight over', OVER_LINES, 'Press Space or click to fly again');
    }
  }

  /** Convert a client (CSS pixel) point into playfield coordinates. */
  function fieldPoint(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left - view.x / (window.devicePixelRatio || 1)) / (view.scale / (window.devicePixelRatio || 1)),
      y: (clientY - rect.top - view.y / (window.devicePixelRatio || 1)) / (view.scale / (window.devicePixelRatio || 1)),
    };
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, fieldPoint };
}

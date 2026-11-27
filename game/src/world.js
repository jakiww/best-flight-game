// The game's rules and state, with no drawing and no browser in it: the plane's flight
// model, the scrolling alpine route with its runway, rings, stars, fuel cans, storms, birds
// and balloons, fuel and damage, sorties and landings. step() advances one fixed step and
// returns what happened as bit flags, so the caller can react without the world knowing
// about screens or sound. Nothing here allocates after createWorld returns.

import {
  FIELD, FUEL, FUEL_CAN, LIVES, PLANE, POOL, RING, SCORE, SORTIE, STAR, STORM,
} from './config.js';

export const EVENT_HIT = 1;
export const EVENT_RING = 2;
export const EVENT_STAR = 4;
export const EVENT_FUEL = 8;
export const EVENT_LAND = 16;
export const EVENT_MISSION = 32;
export const EVENT_OVER = 64;

/** Runway strips: the start strip and the strip at the end of the current sortie. */
const START_RUNWAY = { from: 0, to: 980 };
const RUNWAY_LENGTH = 980;

/** How far ahead of the plane the world is already built, in world pixels. */
const LOOKAHEAD = 1500;

function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}

/** A deterministic wobble in [0, 1) for a whole-number segment, from its index alone. */
function hash01(index) {
  let h = (index * 374761393 + 668265263) ^ 0x5bf03635;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function createWorld(random) {
  const plane = {
    y: FIELD.groundY - PLANE.halfHeight,
    vy: 0,
    speed: 0,
    fuel: PLANE.startFuel,
    invulnerable: 0,
    landed: true,
    engineOut: false,
  };
  const particles = [];
  for (let index = 0; index < POOL.particles; index += 1) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 3, color: '#ffffff' });
  }
  const rings = [];
  for (let index = 0; index < POOL.rings; index += 1) {
    rings.push({ active: false, wx: 0, y: 0, passed: false });
  }
  const stars = [];
  for (let index = 0; index < POOL.stars; index += 1) {
    stars.push({ active: false, wx: 0, y: 0, taken: false });
  }
  const fuels = [];
  for (let index = 0; index < POOL.fuels; index += 1) {
    fuels.push({ active: false, wx: 0, y: 0, taken: false });
  }
  const storms = [];
  for (let index = 0; index < POOL.storms; index += 1) {
    storms.push({ active: false, wx: 0, y: 0, drift: 0, flash: 0 });
  }
  const birds = [];
  for (let index = 0; index < POOL.birds; index += 1) {
    birds.push({ active: false, wx: 0, y: 0, phase: 0, speed: 0 });
  }
  const balloons = [];
  for (let index = 0; index < POOL.balloons; index += 1) {
    balloons.push({ active: false, wx: 0, y: 0, baseY: 0, phase: 0 });
  }
  const state = {
    plane,
    particles,
    rings,
    stars,
    fuels,
    storms,
    birds,
    balloons,
    distance: 300,
    score: 0,
    lives: LIVES,
    mission: 1,
    ringsDone: 0,
    ringsTotal: SORTIE.ringsBase,
    missionEnd: SORTIE.baseLength,
    elapsed: 0,
    banner: '',
    bannerUntil: 0,
    flash: 0,
    trailTimer: 0,
    /** True once the plane has flown well clear of the ground since its last landing. */
    airborne: false,
  };
  // Rolling hills are three sines with phases drawn once per world, so the route is the
  // same for a seed but different between seeds.
  let phaseA = 0;
  let phaseB = 0;
  let phaseC = 0;
  let nextRingAt = 0;
  let nextStarAt = 0;
  let nextFuelAt = 0;
  let nextStormAt = 0;
  let nextBirdAt = 0;
  let nextBalloonAt = 0;
  // Every runway the plane has ever landed on stays a runway: after a landing the
  // sortie moves on, but the strip the plane is rolling on is still flat ground.
  let runwayEnds = [SORTIE.baseLength];

  /** Height of the hills at a world x, in pixels above the field's ground line. */
  function hillAt(wx) {
    const s = Math.sin(wx * 0.0009 + phaseA) * 46 + Math.sin(wx * 0.0023 + phaseB) * 30 + Math.sin(wx * 0.0051 + phaseC) * 16;
    const segment = Math.floor(wx / 170);
    const local = (wx - segment * 170) / 170;
    const a = hash01(segment);
    const b = hash01(segment + 1);
    const bump = (a + (b - a) * (local * local * (3 - 2 * local))) * 42;
    return clamp(s + bump, 0, 150);
  }

  /** Screen y of the ground under a world x; runways are flat. */
  function groundAt(wx) {
    if (onAnyRunway(wx)) return FIELD.groundY;
    return FIELD.groundY - hillAt(wx);
  }

  /** True when a world x sits on the start strip or any sortie's end runway. */
  function onAnyRunway(wx) {
    if (wx >= START_RUNWAY.from && wx <= START_RUNWAY.to) return true;
    for (const end of runwayEnds) {
      if (wx >= end && wx <= end + RUNWAY_LENGTH) return true;
    }
    return false;
  }

  function free(list) {
    for (let index = 0; index < list.length; index += 1) {
      if (!list[index].active) return list[index];
    }
    return null;
  }

  function burst(x, y, count, color, speed, size, life) {
    for (let n = 0; n < count; n += 1) {
      const p = free(particles);
      if (p === null) return;
      const angle = random() * Math.PI * 2;
      const power = speed * (0.4 + random() * 0.6);
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * power;
      p.vy = Math.sin(angle) * power;
      p.maxLife = life * (0.6 + random() * 0.7);
      p.life = p.maxLife;
      p.size = size * (0.7 + random() * 0.6);
      p.color = color;
    }
  }

  function puff(x, y, color, size, life) {
    const p = free(particles);
    if (p === null) return;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = -40 - random() * 40;
    p.vy = (random() - 0.5) * 24;
    p.maxLife = life;
    p.life = life;
    p.size = size;
    p.color = color;
  }

  function spawnRing(wx) {
    const ring = free(rings);
    if (ring === null) return;
    ring.active = true;
    ring.passed = false;
    ring.wx = wx;
    const ground = groundAt(wx);
    ring.y = clamp(150 + random() * 360, 90, ground - 130);
  }

  function spawnStarArc(wx) {
    const baseY = 140 + random() * 300;
    for (let n = 0; n < 5; n += 1) {
      const star = free(stars);
      if (star === null) return;
      star.active = true;
      star.taken = false;
      star.wx = wx + n * 52;
      star.y = baseY + Math.sin(n * 0.9) * 46;
    }
  }

  function spawnFuel(wx) {
    const can = free(fuels);
    if (can === null) return;
    can.active = true;
    can.taken = false;
    can.wx = wx;
    can.y = clamp(160 + random() * 320, 100, groundAt(wx) - 120);
  }

  function spawnStorm(wx) {
    const storm = free(storms);
    if (storm === null) return;
    storm.active = true;
    storm.wx = wx;
    storm.y = 130 + random() * 300;
    storm.drift = 8 + random() * 14;
    storm.flash = 0;
  }

  function spawnBirds(wx) {
    for (let n = 0; n < 3; n += 1) {
      const bird = free(birds);
      if (bird === null) return;
      bird.active = true;
      bird.wx = wx + n * 70;
      bird.y = 130 + random() * 320;
      bird.phase = random() * Math.PI * 2;
      bird.speed = 55 + random() * 45;
    }
  }

  function spawnBalloon(wx) {
    const balloon = free(balloons);
    if (balloon === null) return;
    balloon.active = true;
    balloon.wx = wx;
    balloon.baseY = 150 + random() * 260;
    balloon.y = balloon.baseY;
    balloon.phase = random() * Math.PI * 2;
  }

  /** Build everything the plane is about to meet, up to the lookahead distance. */
  function buildAhead() {
    while (nextRingAt < state.distance + LOOKAHEAD) {
      spawnRing(nextRingAt);
      nextRingAt += RING.spacing + random() * RING.spacingJitter;
    }
    while (nextStarAt < state.distance + LOOKAHEAD) {
      spawnStarArc(nextStarAt);
      nextStarAt += 1500 + random() * 900;
    }
    while (nextFuelAt < state.distance + LOOKAHEAD) {
      spawnFuel(nextFuelAt);
      nextFuelAt += 2600 + random() * 900;
    }
    while (nextStormAt < state.distance + LOOKAHEAD) {
      if (state.mission >= 1 && nextStormAt > 1800) spawnStorm(nextStormAt);
      nextStormAt += 1500 + random() * 1100;
    }
    while (nextBirdAt < state.distance + LOOKAHEAD) {
      spawnBirds(nextBirdAt);
      nextBirdAt += 1900 + random() * 1200;
    }
    while (nextBalloonAt < state.distance + LOOKAHEAD) {
      spawnBalloon(nextBalloonAt);
      nextBalloonAt += 2400 + random() * 1400;
    }
  }

  /** Clear everything near the plane so a respawn is never an instant second hit. */
  function clearAhead() {
    for (const storm of storms) if (storm.active && storm.wx > state.distance - 100 && storm.wx < state.distance + 500) storm.active = false;
    for (const bird of birds) if (bird.active && bird.wx > state.distance - 100 && bird.wx < state.distance + 500) bird.active = false;
    for (const balloon of balloons) if (balloon.active && balloon.wx > state.distance - 100 && balloon.wx < state.distance + 500) balloon.active = false;
  }

  function hitPlane(events, cause) {
    if (plane.invulnerable > 0) return events;
    state.lives -= 1;
    plane.invulnerable = PLANE.invulnerable;
    state.flash = 0.35;
    burst(PLANE.x, plane.y, 26, '#ff8a3c', 260, 5, 0.8);
    burst(PLANE.x, plane.y, 14, '#5a5f7a', 180, 7, 1.1);
    events |= EVENT_HIT;
    if (state.lives <= 0) {
      events |= EVENT_OVER;
    } else {
      // A hard knock throws the plane back into the sky with fuel to spare.
      plane.y = 250;
      plane.vy = 0;
      plane.speed = 210;
      plane.fuel = Math.max(plane.fuel, 45);
      plane.engineOut = false;
      clearAhead();
    }
    return events;
  }

  function reset() {
    phaseA = random() * Math.PI * 2;
    phaseB = random() * Math.PI * 2;
    phaseC = random() * Math.PI * 2;
    plane.y = FIELD.groundY - PLANE.halfHeight;
    plane.vy = 0;
    plane.speed = 0;
    plane.fuel = PLANE.startFuel;
    plane.invulnerable = 0;
    plane.landed = true;
    plane.engineOut = false;
    for (const list of [rings, stars, fuels, storms, birds, balloons, particles]) {
      for (const item of list) item.active = false;
    }
    state.distance = 300;
    state.score = 0;
    state.lives = LIVES;
    state.mission = 1;
    state.ringsDone = 0;
    state.ringsTotal = SORTIE.ringsBase;
    state.missionEnd = SORTIE.baseLength;
    runwayEnds = [SORTIE.baseLength];
    state.elapsed = 0;
    state.banner = '';
    state.bannerUntil = 0;
    state.flash = 0;
    state.trailTimer = 0;
    state.airborne = false;
    nextRingAt = 1500;    nextStarAt = 2100;
    nextFuelAt = 2900;
    nextStormAt = 2400;
    nextBirdAt = 2600;
    nextBalloonAt = 3200;
    buildAhead();
  }

  /**
   * One fixed step. `controls` carries pitch (-1 climb, 1 descend), throttle (-1 slow, 1
   * fast), boost and brake. With `harmless` set (the title screen's backdrop) the plane
   * cruises on its own: nothing scores and nothing can hurt it.
   */
  function step(dt, controls, harmless) {
    let events = 0;
    state.elapsed += dt;
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt);
    if (plane.invulnerable > 0) plane.invulnerable = Math.max(0, plane.invulnerable - dt);

    const onRunway = onAnyRunway(state.distance);

    // --- Speed: throttle pulls toward cruise, boost adds, brake and drag pull back. ---
    if (harmless) {
      plane.speed += (PLANE.cruiseSpeed - plane.speed) * dt * 1.5;
    } else if (plane.engineOut) {
      plane.speed = Math.max(PLANE.speedMin, plane.speed - 60 * dt);
    } else {
      plane.speed += controls.throttle * PLANE.throttleAccel * dt;
      if (controls.boost && plane.fuel > 0) plane.speed += PLANE.boostAdd * dt * 0.6;
      if (controls.brake) plane.speed -= PLANE.brakeDecel * dt;
      plane.speed += (PLANE.cruiseSpeed - plane.speed) * dt * 0.12;
      plane.speed = clamp(plane.speed, plane.landed ? 0 : PLANE.speedMin, PLANE.speedMax + PLANE.boostAdd);
    }

    // --- Fuel: the engine drinks while it runs; an empty tank means a glide. ---
    if (!harmless && !plane.landed && plane.speed > 0) {
      const rate = controls.boost && plane.fuel > 0
        ? FUEL.drainBoost
        : FUEL.drainCruise + (plane.speed / PLANE.speedMax) * (FUEL.drainFull - FUEL.drainCruise);
      plane.fuel = Math.max(0, plane.fuel - rate * dt);
      if (plane.fuel === 0) plane.engineOut = true;
    }

    // --- Lift: pitch steers the climb, speed gives the lift, and a slow plane sinks. ---
    // A rolling plane lifts off once it is fast and the pilot pulls up; the title
    // backdrop's plane floats with no gravity so it cruises instead of sinking.
    const lift = clamp(plane.speed / PLANE.speedMax, 0, 1);
    const targetVy = controls.pitch * (controls.pitch < 0 ? PLANE.climbRate : PLANE.sinkRate);
    if (plane.landed) {
      plane.vy = 0;
      // The lift-off needs a real kick on this step: the ground check below
      // re-pins the plane every step it is still touching, so clearing the flag
      // alone leaves the plane rolling on the strip forever.
      if (plane.speed > 150) {
        plane.landed = false;
        plane.vy = -60;
      }
    } else {
      const pull = 3.2;
      plane.vy += (targetVy - plane.vy) * Math.min(1, pull * dt);
      if (!harmless) {
        plane.vy += (1 - lift) * 260 * dt;
        if (plane.engineOut) plane.vy += 60 * dt;
      }
      plane.vy = clamp(plane.vy, -PLANE.climbRate, PLANE.sinkRate + 120);
    }
    plane.y += plane.vy * dt;
    plane.y = Math.max(46, plane.y);
    // The plane counts as airborne once it is well clear of the ground: only then can a
    // touchdown on the sortie's runway end the sortie.
    if (!plane.landed && plane.y < groundAt(state.distance) - 60) state.airborne = true;
    state.distance += plane.speed * dt;
    state.score += plane.speed * dt * SCORE.perDistance;

    // --- Exhaust trail, and smoke while rolling on the runway. ---
    state.trailTimer -= dt;
    if (state.trailTimer <= 0 && plane.speed > 120) {
      state.trailTimer = 0.06;
      puff(PLANE.x - 34, plane.y + 4, plane.landed ? '#cfc8b8' : '#dfe6f2', plane.landed ? 7 : 4, 0.55);
    }

    buildAhead();

    // --- Rings: crossing the plane's nose inside the hoop scores. ---
    for (const ring of rings) {
      if (!ring.active || ring.passed) continue;
      if (ring.wx < state.distance - 60) {
        ring.active = false;
        continue;
      }
      const dx = ring.wx - state.distance;
      if (dx <= 0 && dx > -plane.speed * dt - 4) {
        ring.passed = true;
        const dy = plane.y - ring.y;
        if (Math.abs(dy) < RING.radius && !harmless) {
          ring.active = false;
          state.ringsDone += 1;
          state.score += RING.points;
          burst(PLANE.x, ring.y, 18, '#ffc93c', 200, 4, 0.7);
          events |= EVENT_RING;
        } else {
          ring.active = false;
        }
      }
    }

    // --- Stars and fuel cans: a touch collects them. ---
    for (const star of stars) {
      if (!star.active || star.taken) continue;
      if (star.wx < state.distance - 80) { star.active = false; continue; }
      const dx = star.wx - state.distance;
      const dy = star.y - plane.y;
      if (!harmless && Math.abs(dx) < PLANE.halfWidth + STAR.radius && Math.abs(dy) < PLANE.halfHeight + STAR.radius) {
        star.taken = true;
        star.active = false;
        state.score += STAR.points;
        burst(PLANE.x, star.y, 8, '#ffe066', 140, 3, 0.5);
        events |= EVENT_STAR;
      }
    }
    for (const can of fuels) {
      if (!can.active || can.taken) continue;
      if (can.wx < state.distance - 80) { can.active = false; continue; }
      const dx = can.wx - state.distance;
      const dy = can.y - plane.y;
      if (!harmless && Math.abs(dx) < PLANE.halfWidth + 18 && Math.abs(dy) < PLANE.halfHeight + 18) {
        can.taken = true;
        can.active = false;
        plane.fuel = Math.min(100, plane.fuel + FUEL.canRefill);
        plane.engineOut = false;
        state.score += FUEL_CAN.points;
        events |= EVENT_FUEL;
      }
    }

    // --- Storms: drifting trouble that shoves the plane down when it swallows it. ---
    for (const storm of storms) {
      if (!storm.active) continue;
      storm.wx -= storm.drift * dt;
      if (storm.flash > 0) storm.flash -= dt;
      if (storm.wx < state.distance - 200) { storm.active = false; continue; }
      const dx = (storm.wx - state.distance) / STORM.radiusX;
      const dy = (storm.y - plane.y) / STORM.radiusY;
      if (!harmless && dx * dx + dy * dy < 1) {
        storm.flash = 0.25;
        plane.vy += STORM.shove * dt * 8;
        events = hitPlane(events);
        if (events & EVENT_OVER) return events;
      }
    }

    // --- Birds fly into the wind; balloons hang in the way. ---
    for (const bird of birds) {
      if (!bird.active) continue;
      bird.wx -= bird.speed * dt;
      bird.phase += dt * 9;
      bird.y += Math.sin(bird.phase) * 14 * dt;
      if (bird.wx < state.distance - 200) { bird.active = false; continue; }
      const dx = bird.wx - state.distance;
      const dy = bird.y - plane.y;
      if (!harmless && Math.abs(dx) < PLANE.halfWidth + 14 && Math.abs(dy) < PLANE.halfHeight + 12) {
        bird.active = false;
        events = hitPlane(events);
        if (events & EVENT_OVER) return events;
      }
    }
    for (const balloon of balloons) {
      if (!balloon.active) continue;
      balloon.phase += dt * 0.7;
      balloon.y = balloon.baseY + Math.sin(balloon.phase) * 26;
      if (balloon.wx < state.distance - 200) { balloon.active = false; continue; }
      const dx = balloon.wx - state.distance;
      const dy = balloon.y - plane.y;
      if (!harmless && Math.abs(dx) < PLANE.halfWidth + 30 && Math.abs(dy) < PLANE.halfHeight + 34) {
        balloon.active = false;
        events = hitPlane(events);
        if (events & EVENT_OVER) return events;
      }
    }

    // --- Particles drift and fade. ---
    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 30 * dt;
    }

    // --- The ground: a gentle touchdown on the sortie's runway ends the sortie; a hard
    // touchdown or any other ground contact is a crash. Rolling too fast to land just
    // keeps rolling — the pilot brakes and tries again, it does not crash.
    const ground = groundAt(state.distance);
    if (plane.y + PLANE.halfHeight >= ground) {
      plane.y = ground - PLANE.halfHeight;
      if (harmless) {
        plane.vy = 0;
        return events;
      }
      const onEndRunway = state.distance >= state.missionEnd && state.distance <= state.missionEnd + RUNWAY_LENGTH;
      if (onRunway) {
        if (Math.abs(plane.vy) > 120) {
          plane.vy = 0;
          events = hitPlane(events);
        } else {
          plane.vy = 0;
          plane.landed = true;
          if (state.airborne && onEndRunway && plane.speed <= 290) {
            state.airborne = false;
            state.score += SCORE.landing;
            state.score += Math.round(plane.fuel) * 2;
            state.banner = `SORTIE ${state.mission} COMPLETE  +${SCORE.mission}`;
            state.bannerUntil = state.elapsed + 3;
            state.score += SCORE.mission;
            state.mission += 1;
            state.ringsDone = 0;
            state.ringsTotal = SORTIE.ringsBase + state.mission;
            state.missionEnd += SORTIE.baseLength + SORTIE.extraPerMission * (state.mission - 1);
            runwayEnds.push(state.missionEnd);
            plane.fuel = Math.min(100, plane.fuel + 45);
            burst(PLANE.x, plane.y, 20, '#7ee2a0', 160, 4, 0.9);
            events |= EVENT_LAND | EVENT_MISSION;
          }
        }
      } else {
        plane.vy = 0;
        events = hitPlane(events);
      }
    }
    return events;
  }

  reset();
  return { state, reset, step, groundAt };
}

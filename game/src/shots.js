// The screenshot scenes behind ?shot=start|play|land|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot
// (aim for the next ring, climb out of the hills, keep clear of storms, slow down for the
// runway), so the frame is what a short game really looks like and the same seed always
// gives the same frame.
import { FIELD, PLANE, STEP } from './config.js';
import { EVENT_LAND, EVENT_MISSION, EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 26;
const LAND_LIMIT_SECONDS = 160;
const END_LIMIT_SECONDS = 120;
/**
 * How far ahead, in seconds, the autopilot checks for trouble: the play scene's pilot
 * looks well ahead and keeps all its lives; the end scene's looks only a moment ahead, so
 * it is caught out once the valley narrows, as a hurried player is.
 */
const HORIZON_PLAY = 0.8;
const HORIZON_END = 0.22;
const SAMPLE = 1 / 30;

/** The next ring the plane has not passed yet, or null when none is in front of it. */
function nextRing(state) {
  for (let index = 0; index < state.rings.length; index += 1) {
    const ring = state.rings[index];
    if (ring.active && !ring.passed && ring.wx >= state.distance - 40) return ring;
  }
  return null;
}

/** A storm close ahead whose height band the plane is flying into, or null. */
function stormAhead(state, horizonSeconds) {
  const ahead = state.distance + state.plane.speed * horizonSeconds;
  for (let index = 0; index < state.storms.length; index += 1) {
    const storm = state.storms[index];
    if (!storm.active) continue;
    if (storm.wx > state.distance - 40 && storm.wx < ahead && Math.abs(storm.y - state.plane.y) < 120) return storm;
  }
  return null;
}

/**
 * Steer one step: pitch toward the next ring (or a safe cruise height), dodge a storm by
 * climbing over it or ducking under it, and hold a cruise speed — or, when the runway is
 * close and the rings are done, descend onto the strip and brake.
 */
function autopilot(state, groundAt, horizon, landing) {
  const plane = state.plane;
  const ground = groundAt(state.distance + 260);
  const runwayNear = state.distance > state.missionEnd - 900;
  let targetY;
  let wantBrake = false;
  let flare = false;
  if (landing && runwayNear) {
    if (state.distance >= state.missionEnd) {
      // Over the flat strip: sink on gravity alone (pitch 0) and flare (pitch -1)
      // if the sink rate grows, so the touchdown is gentle enough to count.
      targetY = FIELD.groundY - 14;
      flare = true;
    } else {
      // Glide path down toward the strip, levelling off 60px above the ground at
      // the threshold so the plane arrives low and slow, never diving at a hill.
      targetY = Math.max(ground - 190, FIELD.groundY - 60 - (state.missionEnd - state.distance) * 0.3);
    }
    if (state.distance > state.missionEnd - 120) wantBrake = true;
  } else {
    const ring = nextRing(state);
    targetY = ring === null ? ground - 190 : ring.y;
  }
  // Never fly into the hill in front of the nose — except on the landing approach,
  // where the runway is flat by construction and the plane must be allowed to sink
  // onto the strip, or it circles above it forever.
  if (!(landing && runwayNear) && plane.y > ground - 130) targetY = Math.min(targetY, ground - 190);
  const storm = stormAhead(state, horizon);
  if (storm !== null && !runwayNear) {
    targetY = storm.y > plane.y ? storm.y - 150 : storm.y + 150;
  }
  let pitch = 0;
  if (flare) pitch = plane.vy > 80 ? -1 : 0;
  else if (targetY < plane.y - 14) pitch = -1;
  else if (targetY > plane.y + 14) pitch = 1;
  let throttle = 0;
  if (wantBrake || (landing && runwayNear && plane.speed > 250)) throttle = -1;
  else if (plane.speed < 235) throttle = 1;
  else if (plane.speed > 295) throttle = -1;
  return { pitch, throttle, boost: false, brake: wantBrake };
}

/**
 * Set `world` to the named scene (start, play, land or end; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  const groundAt = world.groundAt;
  if (name !== 'play' && name !== 'land' && name !== 'end') {
    // The title backdrop: the plane lifts off the strip and cruises over the valley.
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      const pitch = index < 90 ? -1 : 0;
      world.step(STEP, { pitch, throttle: 0, boost: false, brake: false }, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'land') {
    for (let index = 0; index < LAND_LIMIT_SECONDS / STEP; index += 1) {
      const events = world.step(STEP, autopilot(world.state, groundAt, HORIZON_PLAY, true), false);
      if (events & (EVENT_LAND | EVENT_MISSION)) {
        for (let extra = 0; extra < 24; extra += 1) {
          world.step(STEP, { pitch: 0, throttle: 0, boost: false, brake: true }, false);
        }
        break;
      }
      if (events & EVENT_OVER) break;
    }
    return { screen: SCREEN_PLAY, best: Math.floor(world.state.score) };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const horizon = name === 'end' ? HORIZON_END : HORIZON_PLAY;
  for (let index = 0; index < limit / STEP; index += 1) {
    const events = world.step(STEP, autopilot(world.state, groundAt, horizon, false), false);
    if (events & EVENT_OVER) break;
  }
  const over = world.state.lives === 0;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: Math.floor(world.state.score) };
}

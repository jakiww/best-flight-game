// Keyboard and pointer input for a pilot. Held keys give pitch and throttle; one-shot
// presses (start or restart, pause, brake) are queued as bit flags and taken once by the
// loop, so a press between two frames is never lost and never counted twice. Holding the
// pointer down steers the plane toward the pointer's height instead of the keys.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const CLIMB = new Set(['ArrowUp', 'KeyW']);
const DESCEND = new Set(['ArrowDown', 'KeyS']);
const FASTER = new Set(['ArrowRight', 'KeyD']);
const SLOWER = new Set(['ArrowLeft', 'KeyA']);
const BOOST = new Set(['ShiftLeft', 'ShiftRight']);
const BRAKE = new Set(['Space']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target) {
  let climb = false;
  let descend = false;
  let faster = false;
  let slower = false;
  let boost = false;
  let brake = false;
  let actions = 0;
  /** Screen y the pointer is held at, in CSS pixels, or null when it is not held. */
  let pointerY = null;

  window.addEventListener('keydown', (event) => {
    if (CLIMB.has(event.code)) climb = true;
    else if (DESCEND.has(event.code)) descend = true;
    else if (FASTER.has(event.code)) faster = true;
    else if (SLOWER.has(event.code)) slower = true;
    else if (BOOST.has(event.code)) boost = true;
    else if (BRAKE.has(event.code)) {
      brake = true;
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (CLIMB.has(event.code)) climb = false;
    else if (DESCEND.has(event.code)) descend = false;
    else if (FASTER.has(event.code)) faster = false;
    else if (SLOWER.has(event.code)) slower = false;
    else if (BOOST.has(event.code)) boost = false;
    else if (BRAKE.has(event.code)) brake = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    climb = false;
    descend = false;
    faster = false;
    slower = false;
    boost = false;
    brake = false;
    pointerY = null;
  });
  target.addEventListener('pointerdown', (event) => {
    pointerY = event.clientY;
    actions |= ACTION_CONFIRM;
  });
  window.addEventListener('pointermove', (event) => {
    if (pointerY !== null) pointerY = event.clientY;
  });
  window.addEventListener('pointerup', () => {
    pointerY = null;
  });

  return {
    /** -1 to climb, 1 to descend, 0 for level flight. */
    pitch() {
      return (descend ? 1 : 0) - (climb ? 1 : 0);
    },
    /** -1 to slow down, 1 to speed up, 0 to hold. */
    throttle() {
      return (faster ? 1 : 0) - (slower ? 1 : 0);
    },
    boosting() {
      return boost;
    },
    braking() {
      return brake;
    },
    /** CSS-pixel height the pointer is steering toward, or null. */
    pointerHeight() {
      return pointerY;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}

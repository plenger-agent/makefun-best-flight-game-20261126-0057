// input.js — one job: keyboard + mouse controls, one shared state object.
export function createInput() {
  const keys = new Set();
  const state = {
    throttleUp: false, throttleDown: false, turn: 0, pitch: 0, brake: false,
    mouseTurn: 0, mousePitch: 0, mouseActive: false, paused: false,
  };
  const KEYMAP = {
    ArrowUp: 'throttleUp', KeyW: 'throttleUp',
    ArrowDown: 'throttleDown', KeyS: 'throttleDown',
    ArrowLeft: 'turnLeft', KeyA: 'turnLeft',
    ArrowRight: 'turnRight', KeyD: 'turnRight',
    KeyQ: 'pitchUp', KeyE: 'pitchDown',
    Space: 'brake', ShiftLeft: 'brake',
  };
  function recompute() {
    state.throttleUp = keys.has('throttleUp');
    state.throttleDown = keys.has('throttleDown');
    state.turn = (keys.has('turnLeft') ? -1 : 0) + (keys.has('turnRight') ? 1 : 0);
    state.pitch = (keys.has('pitchUp') ? -1 : 0) + (keys.has('pitchDown') ? 1 : 0);
    state.brake = keys.has('brake');
  }
  window.addEventListener('keydown', (e) => {
    const action = KEYMAP[e.code];
    if (action) { keys.add(action); recompute(); e.preventDefault(); }
    if (e.code === 'KeyP' || e.code === 'Escape') state.paused = !state.paused;
    if (e.code === 'KeyM') state.muted = !state.muted;
  });
  window.addEventListener('keyup', (e) => {
    const action = KEYMAP[e.code];
    if (action) { keys.delete(action); recompute(); }
  });
  window.addEventListener('mousemove', (e) => {
    if (!state.mouseActive) return;
    const nx = (e.clientX / window.innerWidth - 0.5) * 2;
    const ny = (e.clientY / window.innerHeight - 0.5) * 2;
    state.mouseTurn = Math.max(-1, Math.min(1, nx * 0.9));
    state.mousePitch = Math.max(-1, Math.min(1, ny * 0.7));
  });
  window.addEventListener('mousedown', (e) => { state.mouseActive = true; state.mouseDown = true; });
  window.addEventListener('mouseup', () => { state.mouseActive = false; state.mouseTurn = 0; state.mousePitch = 0; });
  window.addEventListener('blur', () => { keys.clear(); recompute(); });
  return state;
}

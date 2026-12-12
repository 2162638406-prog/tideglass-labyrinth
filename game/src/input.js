// Keyboard and mouse state. main.js polls held keys each frame and drains the
// pressed queue for one-shot actions, so movement stays smooth and actions
// never double-fire.

export function createInput(canvas) {
  const held = new Set();
  const pressed = [];
  const mouse = { x: 640, y: 400, down: false, clicked: null, rightClicked: null };

  const toCanvas = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  };

  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
    if (!event.repeat) pressed.push(key);
    held.add(key);
  });
  window.addEventListener("keyup", (event) => held.delete(event.key.toLowerCase()));
  window.addEventListener("blur", () => held.clear());

  canvas.addEventListener("mousemove", (event) => Object.assign(mouse, toCanvas(event)));
  canvas.addEventListener("mousedown", (event) => {
    Object.assign(mouse, toCanvas(event));
    if (event.button === 0) { mouse.down = true; mouse.clicked = { x: mouse.x, y: mouse.y }; }
    if (event.button === 2) mouse.rightClicked = { x: mouse.x, y: mouse.y };
  });
  window.addEventListener("mouseup", () => { mouse.down = false; });
  canvas.addEventListener("contextmenu", (event) => event.preventDefault());

  return {
    held, mouse,
    axis() {
      const x = (held.has("d") || held.has("arrowright") ? 1 : 0) - (held.has("a") || held.has("arrowleft") ? 1 : 0);
      const y = (held.has("s") || held.has("arrowdown") ? 1 : 0) - (held.has("w") || held.has("arrowup") ? 1 : 0);
      const len = Math.hypot(x, y) || 1;
      return { x: x / len, y: y / len, moving: x !== 0 || y !== 0 };
    },
    drainPressed() { return pressed.splice(0, pressed.length); },
    takeClick() { const c = mouse.clicked; mouse.clicked = null; return c; },
    takeRightClick() { const c = mouse.rightClicked; mouse.rightClicked = null; return c; },
  };
}

// Ember Ridge GP — input. Keyboard for driving, mouse for the menus.
// Arrow keys and WASD both drive; Space is the handbrake, P pauses,
// M mutes, R restarts the race, Enter starts from the title screen.

export class Input {
  constructor() {
    this.keys = new Set();
    this.mouseX = 0;
    this.mouseY = 0;
    this.clicked = false;
    this.onKeyDown = null;
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      if (!e.repeat) {
        this.keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
        if (this.onKeyDown) this.onKeyDown(e.key.length === 1 ? e.key.toLowerCase() : e.key);
      }
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    });
    window.addEventListener('blur', () => this.keys.clear());
    window.addEventListener('mousemove', (e) => {
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
    });
    window.addEventListener('mousedown', (e) => {
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
      this.clicked = true;
    });
  }

  down(...names) {
    return names.some((n) => this.keys.has(n));
  }

  // Driving input for the player car, read fresh every frame. The
  // brake key doubles as reverse when the car is nearly stopped.
  drive() {
    const up = this.down('ArrowUp', 'w');
    const downKey = this.down('ArrowDown', 's');
    const left = this.down('ArrowLeft', 'a');
    const right = this.down('ArrowRight', 'd');
    return {
      throttle: up ? 1 : 0,
      brake: downKey ? 1 : 0,
      steer: (left ? -1 : 0) + (right ? 1 : 0),
      handbrake: this.down(' '),
    };
  }

  consumeClick() {
    const c = this.clicked;
    this.clicked = false;
    return c;
  }
}

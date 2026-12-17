import { settings } from './Settings';

// Unified input: keyboard + mouse + touch (virtual) mapped to named actions.
export class Input {
  private down = new Set<string>(); // raw codes currently down
  private vDown = new Set<string>(); // virtual actions held (touch buttons)
  private pressedA = new Set<string>();
  private releasedA = new Set<string>();
  private prevHeld = new Set<string>();
  lookX = 0; lookY = 0; wheel = 0;
  moveX = 0; moveY = 0; // analog from joystick (-1..1)
  touchActive = false;
  pointerLocked = false;
  captureNext: ((code: string) => void) | null = null;
  enabled = true;
  canvas: HTMLElement;
  wantPointerLock = false;
  anyKeyCallbacks: ((code: string) => void)[] = [];

  constructor(canvas: HTMLElement) {
    this.canvas = canvas;
    window.addEventListener('keydown', (e) => {
      if (this.captureNext) { e.preventDefault(); const c = this.captureNext; this.captureNext = null; c(e.code); return; }
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      this.down.add(e.code);
      this.anyKeyCallbacks.forEach((f) => f(e.code));
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => { this.down.clear(); this.vDown.clear(); });
    canvas.addEventListener('mousedown', (e) => {
      if (this.captureNext) { e.preventDefault(); const c = this.captureNext; this.captureNext = null; c('Mouse' + e.button); return; }
      if (this.wantPointerLock && !this.pointerLocked && !this.touchActive) { try { (canvas.requestPointerLock?.() as unknown as Promise<void> | undefined)?.catch?.(() => {}); } catch { /* blocked */ } }
      this.down.add('Mouse' + e.button);
    });
    window.addEventListener('mouseup', (e) => this.down.delete('Mouse' + e.button));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('mousemove', (e) => {
      if (this.pointerLocked) { this.lookX += e.movementX; this.lookY += e.movementY; }
    });
    canvas.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { this.pointerLocked = document.pointerLockElement === canvas; });
  }
  isCodeDown(code: string) { return this.down.has(code); }
  private rawHeld(action: string) {
    if (this.vDown.has(action)) return true;
    const b = settings.bindings[action];
    if (!b) return false;
    for (const c of b) if (this.down.has(c)) return true;
    return false;
  }
  /** Call once per frame before game logic. */
  poll() {
    this.pressedA.clear(); this.releasedA.clear();
    for (const a of Object.keys(settings.bindings)) {
      const h = this.enabled && this.rawHeld(a);
      if (h && !this.prevHeld.has(a)) this.pressedA.add(a);
      if (!h && this.prevHeld.has(a)) this.releasedA.add(a);
      if (h) this.prevHeld.add(a); else this.prevHeld.delete(a);
    }
  }
  endFrame() { this.lookX = 0; this.lookY = 0; this.wheel = 0; }
  held(a: string) { return this.enabled && this.prevHeld.has(a); }
  pressed(a: string) { return this.pressedA.has(a); }
  released(a: string) { return this.releasedA.has(a); }
  consume(a: string) { this.pressedA.delete(a); }
  virtualDown(a: string) { this.vDown.add(a); }
  virtualUp(a: string) { this.vDown.delete(a); }
  moveVector(): [number, number] {
    let x = this.moveX, y = this.moveY;
    if (this.held('forward')) y += 1;
    if (this.held('back')) y -= 1;
    if (this.held('left')) x -= 1;
    if (this.held('right')) x += 1;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    if (!this.enabled) return [0, 0];
    return [x, y];
  }
  releasePointer() { if (document.pointerLockElement) document.exitPointerLock(); }
  resetAll() { this.down.clear(); this.vDown.clear(); this.prevHeld.clear(); this.moveX = 0; this.moveY = 0; }
}

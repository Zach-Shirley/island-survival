// Holds the mouse and fills the screen on a computer. The game only runs while the mouse is held, so it can never drift onto another monitor with the island still ticking. Touch screens skip all of this.
const wait = ms => new Promise(r => setTimeout(r, ms)), doc = document, root = doc.documentElement;

export class Hold {
  constructor(app) {
    this.app = app; this.asking = this.entering = this.giving = false; this.tries = 0; this.api = !app.touch && !!root.requestPointerLock; this.canFill = !app.touch && !!(root.requestFullscreen && doc.fullscreenEnabled);
    doc.addEventListener('pointerlockchange', () => this.changed());
    addEventListener('blur', () => { app.clear(); if (!app.touch) this.left(); });
    doc.addEventListener('fullscreenchange', () => { app.fsLabel(); if (doc.fullscreenElement) { if (this.wanted) this.take(); } else { this.keys(false); if (this.wanted && !app.touch) app.pause(); } });
  }
  /** In play, with no menu open. */
  get wanted() { return this.app.state === 'play' && !this.app.hud.panel; }
  get got() { return !!doc.pointerLockElement && doc.pointerLockElement === this.app.surface; }
  /** Browsers with no way to hold the mouse keep the older press-and-drag to look. */
  get ready() { return !this.api || this.got && !this.entering; }
  /** Called straight from a click: browsers insist on one for both. The mouse is asked for first because filling the screen uses the click up. */
  start() { this.take(); this.fill(); }
  async take() { // Chrome refuses for about a second after Escape, so keep asking for a moment before giving up
    this.tries = 0; if (!this.api || this.asking) return; this.asking = true;
    while (this.wanted && !this.got && this.tries++ < 7) { if (await this.ask() || !this.wanted) break; if (this.tries === 2) this.app.hud.say('One moment. The browser is handing over the mouse.', ''); await wait(350); }
    this.asking = false; if (this.wanted && !this.got && !this.entering) this.app.pause('The browser did not hand over the mouse yet.');
  }
  async ask() { try { await this.app.surface.requestPointerLock(); } catch { return false; } for (let i = 0; i < 20 && !this.got; i++) await wait(25); return this.got; } // older browsers answer with an event, not a promise
  /** Every frame: whatever took the mouse away, either it comes back or the game pauses. */
  check() { if (this.wanted && !this.ready && !this.asking && !this.entering) this.take(); }
  give() { if (doc.pointerLockElement) { this.giving = true; doc.exitPointerLock(); } }
  changed() {
    if (doc.pointerLockElement) { this.fresh = true; if (!this.wanted) this.give(); return; } // it arrived after a menu opened
    const ours = this.giving; this.giving = false; if (this.wanted && !ours && !this.entering) this.app.pause(doc.hasFocus() ? '' : AWAY);
  }
  async left() { if (this.entering) await wait(120); if (this.wanted && !(this.entering && doc.hasFocus())) this.app.pause(AWAY); }
  async fill() {
    if (!this.canFill || !this.app.set.full || doc.fullscreenElement || this.entering) return; this.entering = true;
    try { await Promise.race([root.requestFullscreen({ navigationUI: 'hide' }), wait(2000)]); } catch { /* carry on in the page */ }
    this.entering = false; if (doc.fullscreenElement) this.keys(true); this.check();
  }
  /** The menu button and the setting are one choice: it changes the screen now and is remembered. */
  async choose(on) { this.app.set.full = on; this.app.apply(); if (on) await this.fill(); else if (doc.fullscreenElement) await doc.exitFullscreen().catch(() => {}); this.app.fsLabel(); }
  /** In full screen Chrome and Edge can pass Escape to the game, so it opens the pause menu or shuts the pack without dropping out. */
  keys(on) { const k = navigator.keyboard; if (!k?.lock) return; if (on) k.lock(['Escape']).catch(() => {}); else k.unlock(); }
}
const AWAY = 'You left the game, so it stopped.';

import { W, H } from './config.js';

export const input = {
    mx: W / 2, my: H / 2, down: false, clicked: false,
    keys: {}, reloadPressed: false,
    weaponCycle: false,
    isTouch: false,

    init(canvas) {
        this.isTouch = 'ontouchstart' in window;

        // ── Mouse (desktop) ──
        canvas.addEventListener('mousemove', e => {
            if (this.isTouch) return;
            this._updateMouse(e, canvas);
        });
        canvas.addEventListener('mousedown', e => {
            if (this.isTouch) return;
            if (e.button === 0) { this.down = true; this.clicked = true; }
        });
        canvas.addEventListener('mouseup', e => {
            if (this.isTouch) return;
            if (e.button === 0) this.down = false;
        });
        canvas.addEventListener('contextmenu', e => e.preventDefault());

        // ── Keyboard ──
        window.addEventListener('keydown', e => {
            this.keys[e.code] = true;
            if (e.code === 'KeyR') this.reloadPressed = true;
        });
        window.addEventListener('keyup', e => { this.keys[e.code] = false; });

        // ── Touch: left half = aim, right half buttons handle fire/reload ──
        if (this.isTouch) {
            canvas.addEventListener('touchstart', e => {
                e.preventDefault();
                for (const t of e.changedTouches) {
                    this._updateTouch(t, canvas);
                }
            }, { passive: false });
            canvas.addEventListener('touchmove', e => {
                e.preventDefault();
                for (const t of e.changedTouches) {
                    this._updateTouch(t, canvas);
                }
            }, { passive: false });
            canvas.addEventListener('touchend', e => {
                e.preventDefault();
            }, { passive: false });

            // Fire button
            const btnFire = document.getElementById('btn-fire');
            if (btnFire) {
                btnFire.addEventListener('touchstart', e => {
                    e.preventDefault(); e.stopPropagation();
                    this.down = true; this.clicked = true;
                    btnFire.classList.add('active');
                }, { passive: false });
                btnFire.addEventListener('touchend', e => {
                    e.preventDefault(); e.stopPropagation();
                    this.down = false;
                    btnFire.classList.remove('active');
                }, { passive: false });
                btnFire.addEventListener('touchcancel', e => {
                    this.down = false;
                    btnFire.classList.remove('active');
                });
            }

            // Reload button
            const btnReload = document.getElementById('btn-reload');
            if (btnReload) {
                btnReload.addEventListener('touchstart', e => {
                    e.preventDefault(); e.stopPropagation();
                    this.reloadPressed = true;
                    btnReload.classList.add('active');
                }, { passive: false });
                btnReload.addEventListener('touchend', e => {
                    e.preventDefault(); e.stopPropagation();
                    btnReload.classList.remove('active');
                }, { passive: false });
                btnReload.addEventListener('touchcancel', e => {
                    btnReload.classList.remove('active');
                });
            }

            // Weapon cycle button
            const btnWeapon = document.getElementById('btn-weapon');
            if (btnWeapon) {
                btnWeapon.addEventListener('touchstart', e => {
                    e.preventDefault(); e.stopPropagation();
                    this.weaponCycle = true;
                    btnWeapon.classList.add('active');
                    setTimeout(() => btnWeapon.classList.remove('active'), 150);
                }, { passive: false });
            }

            // Restart button
            const btnRestart = document.getElementById('btn-restart');
            if (btnRestart) {
                btnRestart.addEventListener('touchstart', e => {
                    e.preventDefault(); e.stopPropagation();
                    this.clicked = true;
                }, { passive: false });
            }

            // Prevent iOS gestures
            document.addEventListener('gesturestart', e => e.preventDefault());
            document.addEventListener('gesturechange', e => e.preventDefault());
        }
    },

    _updateMouse(e, canvas) {
        const r = canvas.getBoundingClientRect();
        this.mx = (e.clientX - r.left) * (W / r.width);
        this.my = (e.clientY - r.top) * (H / r.height);
    },

    _updateTouch(t, canvas) {
        const r = canvas.getBoundingClientRect();
        this.mx = (t.clientX - r.left) * (W / r.width);
        this.my = (t.clientY - r.top) * (H / r.height);
    },

    endFrame() {
        this.clicked = false;
        this.reloadPressed = false;
        this.weaponCycle = false;
    },
};

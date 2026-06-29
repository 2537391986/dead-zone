import { GROUND_Y, COL, WEAPON_RESERVE, MELEE_SLOW_DURATION, MELEE_SLOW_FACTOR } from '../config.js';
import { lerp, rand } from '../utils.js';
import { MuzzleParticle, Spark, Shell, Magazine } from '../effects/effects.js';

// ═══════════════════════════════════════════════════════════
// WEAPON BASE CLASS
// ═══════════════════════════════════════════════════════════

export class Weapon {
    constructor(cfg) {
        this.cfg = cfg;
        this.ammo = cfg.magSize;
        this.reserveAmmo = WEAPON_RESERVE[cfg.type] ?? 999;
        this.fireCD = 0;
        this.recoil = 0;
        this.recoilTimer = 0;
        this.reloading = false;
        this.reloadTimer = 0;
        this.reloadPhase = 0;
        this.slideLock = false;
        this.magDropTriggered = false;
        this._slamTriggered = false;
        this.magVisible = true;
    }

    canFire() {
        return !this.reloading && this.ammo > 0 && this.fireCD <= 0;
    }

    fire(muzzleX, muzzleY, angle, game) {
        if (!this.canFire()) return null;
        this.ammo--;
        this.fireCD = this.cfg.fireRate;
        this.recoil = this.cfg.recoilAmt;
        this.recoilTimer = this.cfg.recoilTime;
        const ejectX = muzzleX - 15 * Math.cos(angle);
        const ejectY = muzzleY - 15 * Math.sin(angle);
        game.shells.push(new Shell(ejectX, ejectY, angle, 'pistol'));
        for (let i = 0; i < 4; i++) game.particles.push(new MuzzleParticle(muzzleX, muzzleY, angle));
        for (let i = 0; i < 2; i++) game.particles.push(new Spark(muzzleX, muzzleY, angle, 300, COL.muzzleCore, rand(1.5, 2.5), 0.12));
        game.shakeAdd(this.cfg.shakeAmount || 1.5);
        if (this.ammo <= 0) this.slideLock = true;
        return { hitX: 0, hitY: 0, hit: null };
    }

    reload(magWellPos) {
        if (this.reloading || this.ammo >= this.cfg.magSize) return;
        if (this.reserveAmmo <= 0) return;
        this.reloading = true;
        this.reloadTimer = this.cfg.reloadTime;
        this.reloadPhase = 0;
        this.magDropTriggered = false;
        this._slamTriggered = false;
        this.magVisible = true;
        if (this.ammo <= 0) this.slideLock = true;
        this._magWellPos = magWellPos || { x: 130, y: GROUND_Y - 48 };
    }

    update(dt, game) {
        if (this.fireCD > 0) this.fireCD -= dt;
        if (this.recoilTimer > 0) {
            this.recoilTimer -= dt;
            if (this.recoilTimer <= 0) { this.recoil = 0; this.recoilTimer = 0; }
            else this.recoil = lerp(0, this.cfg.recoilAmt, this.recoilTimer / this.cfg.recoilTime);
        }
        if (this.reloading) {
            this.reloadTimer -= dt;
            this.reloadPhase = 1 - (this.reloadTimer / this.cfg.reloadTime);
            // Drop magazine at 25% — skip for shotgun (tube-fed, no box mag)
            if (this.reloadPhase > 0.25 && !this.magDropTriggered && this.cfg.type !== 'shotgun') {
                this.magDropTriggered = true;
                if (game && this._magWellPos) game.shells.push(new Magazine(this._magWellPos.x, this._magWellPos.y));
            }
            // SLAM kick at 75% — rifle charging handle only
            if (this.reloadPhase > 0.75 && !this._slamTriggered) {
                this._slamTriggered = true;
                if (game && this.cfg.type === 'rifle') {
                    game.player.spring.kick(6);
                    game.player.spring.kickUp(0.05);
                    game.player.bodyRecoil = 3;
                    game.shakeAdd(2);
                }
            }
            if (this.reloadTimer <= 0) {
                const needed = this.cfg.magSize - this.ammo;
                const loaded = Math.min(needed, this.reserveAmmo);
                this.ammo += loaded;
                this.reserveAmmo -= loaded;
                this.reloading = false;
                this.reloadPhase = 0;
                this.magVisible = true;
                if (this.slideLock) this.slideLock = false;
            }
        }
    }

    drawGun(ctx) {}

    /** Base reload animation — pistol style (tilt + mag swap) */
    applyDrawTransforms(ctx) {
        ctx.translate(-this.recoil, 0);
        if (this.slideLock) ctx.translate(-5, 0);
        if (this.reloading) {
            const p = this.reloadPhase;
            let tilt = 0, slideBack = 0, drop = 0;
            if (p < 0.12) {
                const t = p / 0.12;
                tilt = lerp(0, 0.15, t); drop = lerp(0, 3, t);
            } else if (p < 0.35) {
                tilt = 0.15; drop = 3;
            } else if (p < 0.60) {
                const t = (p - 0.35) / 0.25;
                tilt = lerp(0.15, 0.05, t); drop = lerp(3, 1, t);
            } else if (p < 0.80) {
                const t = (p - 0.60) / 0.2;
                tilt = lerp(0.05, -0.06, t); slideBack = lerp(0, -3, t); drop = lerp(1, 0, t);
            } else {
                const t = (p - 0.80) / 0.2;
                tilt = lerp(-0.06, 0, t); slideBack = lerp(-3, 0, t);
            }
            ctx.translate(25, 0); ctx.rotate(tilt); ctx.translate(-25, 0);
            ctx.translate(slideBack, drop);
        }
    }

    get muzzleLocalX() { return 46; }
    get muzzleLocalY() { return 0; }
}

// ═══════════════════════════════════════════════════════════
// M9 PISTOL
// ═══════════════════════════════════════════════════════════

export const PISTOL_CFG = {
    name: 'M9', type: 'pistol',
    dmg: 30, fireRate: 0.18,
    magSize: 12, reloadTime: 1.4,
    recoilAmt: 10, recoilTime: 0.08,
    knockback: 10, auto: false,
    shakeAmount: 1.5,
    muzzleClimb: 0.06,
    headshotMul: 2.0,
};

export class Pistol extends Weapon {
    constructor() { super(PISTOL_CFG); }

    drawGun(ctx) {
        ctx.fillStyle = '#3a3a3a';
        ctx.fillRect(20, -3, 24, 6);
        ctx.fillStyle = '#4a4a4a';
        ctx.fillRect(20, -3, 24, 1.5);
        if (this.slideLock) {
            ctx.fillStyle = '#0a0a0a';
            ctx.fillRect(30, -4, 8, 8);
            ctx.fillStyle = '#2a2a2a';
            ctx.fillRect(30, -4, 8, 1);
        }
        ctx.fillStyle = '#444';
        ctx.fillRect(16, -5, 30, 10);
        ctx.fillStyle = '#555';
        ctx.fillRect(16, -5, 30, 2);
        ctx.fillStyle = '#3a3a3a';
        for (let i = 0; i < 4; i++) ctx.fillRect(36 + i * 3, -4, 1.5, 8);
        ctx.fillStyle = '#333';
        ctx.fillRect(10, -3.5, 12, 7);
        ctx.strokeStyle = '#444'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(15, 5, 3.5, 0, Math.PI); ctx.stroke();
        ctx.fillStyle = '#2a2a2a';
        ctx.fillRect(8, 2, 10, 14);
        ctx.fillStyle = '#363636';
        for (let i = 0; i < 3; i++) ctx.fillRect(10, 5 + i * 3.5, 6, 1.5);
        ctx.fillStyle = '#555';
        ctx.fillRect(42, -6.5, 2, 2);
        ctx.fillRect(20, -6.5, 1.5, 1.5);
    }
}

// ═══════════════════════════════════════════════════════════
// M870 SHOTGUN — pump-action, multi-pellet spread
// ═══════════════════════════════════════════════════════════

export const SHOTGUN_CFG = {
    name: 'M870', type: 'shotgun',
    dmg: 14, pellets: 8, spread: 0.1,
    fireRate: 0.75,
    magSize: 6, reloadTime: 2.2,
    recoilAmt: 28, recoilTime: 0.12,
    knockback: 22, auto: false,
    shakeAmount: 4,
    muzzleClimb: 0.12,
    headshotMul: 1.5,
};

export class Shotgun extends Weapon {
    constructor() {
        super(SHOTGUN_CFG);
        this.pumpTimer = 0;
        this.pumpOffset = 0;
    }

    canFire() {
        return super.canFire() && this.pumpTimer <= 0;
    }

    fire(muzzleX, muzzleY, angle, game) {
        if (!this.canFire()) return null;
        this.ammo--;
        this.fireCD = this.cfg.fireRate;
        this.recoil = this.cfg.recoilAmt;
        this.recoilTimer = this.cfg.recoilTime;
        this.pumpTimer = 0.4;
        this.pumpOffset = 0;
        const ejectX = muzzleX - 18 * Math.cos(angle);
        const ejectY = muzzleY - 18 * Math.sin(angle);
        game.shells.push(new Shell(ejectX, ejectY, angle + rand(-0.15, -0.05), 'shotgun'));
        for (let i = 0; i < 8; i++) game.particles.push(new MuzzleParticle(muzzleX, muzzleY, angle));
        for (let i = 0; i < 3; i++) game.particles.push(new Spark(muzzleX, muzzleY, angle, 250, '#ffa', rand(2, 4), 0.1));
        game.shakeAdd(this.cfg.shakeAmount);
        // No slideLock — shotgun has no slide
        return { hitX: muzzleX, hitY: muzzleY, hit: null, pellets: this.cfg.pellets, spread: this.cfg.spread };
    }

    update(dt, game) {
        super.update(dt, game);
        if (this.pumpTimer > 0) {
            this.pumpTimer -= dt;
            const prog = 1 - Math.max(0, this.pumpTimer) / 0.4;
            if (prog < 0.35) this.pumpOffset = lerp(0, -14, prog / 0.35);
            else if (prog < 0.45) this.pumpOffset = -14;
            else this.pumpOffset = lerp(-14, 0, (prog - 0.45) / 0.55);
            if (this.pumpTimer <= 0) this.pumpOffset = 0;
        }
    }

    /** Shotgun reload: gentle tilt, no mag drop */
    applyDrawTransforms(ctx) {
        ctx.translate(-this.recoil, 0);
        if (this.reloading) {
            const p = this.reloadPhase;
            let tilt = 0, drop = 0;
            if (p < 0.15) {
                const t = p / 0.15;
                tilt = lerp(0, 0.2, t); drop = lerp(0, 4, t);
            } else if (p < 0.85) {
                tilt = 0.2; drop = 4;
            } else {
                const t = (p - 0.85) / 0.15;
                tilt = lerp(0.2, 0, t); drop = lerp(4, 0, t);
            }
            ctx.translate(25, 0); ctx.rotate(tilt); ctx.translate(-25, 0);
            ctx.translate(0, drop);
        }
    }

    get muzzleLocalX() { return 50; }

    drawGun(ctx) {
        // barrel + tube
        ctx.fillStyle = '#3a3a3a';
        ctx.fillRect(22, -3, 34, 7);
        ctx.fillStyle = '#333';
        ctx.fillRect(22, -3, 34, 2);
        ctx.fillRect(22, 2, 34, 2);
        // receiver
        ctx.fillStyle = '#444';
        ctx.fillRect(14, -5, 16, 10);
        ctx.fillStyle = '#555';
        ctx.fillRect(14, -5, 16, 1.5);
        // ejection port — open when empty and not reloading
        const empty = this.ammo <= 0 && !this.reloading;
        if (empty) {
            ctx.fillStyle = '#0a0a0a';
            ctx.fillRect(22, -4, 8, 8);
        }
        // pump grip (animated)
        ctx.save();
        ctx.translate(this.pumpOffset, 0);
        ctx.fillStyle = '#4a3a2a';
        ctx.fillRect(28, 0, 12, 5);
        ctx.fillStyle = '#5a4a3a';
        ctx.fillRect(29, 1, 10, 1.5);
        ctx.restore();
        // stock
        ctx.fillStyle = '#3a2a1a';
        ctx.fillRect(0, -2, 14, 5);
        // trigger guard
        ctx.strokeStyle = '#444'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(14, 6, 4, 0, Math.PI); ctx.stroke();
        // front sight
        ctx.fillStyle = '#555';
        ctx.fillRect(54, -5.5, 2, 2.5);
    }
}

// ═══════════════════════════════════════════════════════════
// M4A1 CARBINE — fully automatic assault rifle
// ═══════════════════════════════════════════════════════════

export const RIFLE_CFG = {
    name: 'M4A1', type: 'rifle',
    dmg: 22, fireRate: 0.1,
    magSize: 30, reloadTime: 2.0,
    recoilAmt: 12, recoilTime: 0.06,
    knockback: 8, auto: true,
    shakeAmount: 2,
    muzzleClimb: 0.04,
    headshotMul: 2.0,
};

export class Rifle extends Weapon {
    constructor() { super(RIFLE_CFG); }
    get muzzleLocalX() { return 52; }

    fire(muzzleX, muzzleY, angle, game) {
        if (!this.canFire()) return null;
        this.ammo--;
        this.fireCD = this.cfg.fireRate;
        this.recoil = this.cfg.recoilAmt;
        this.recoilTimer = this.cfg.recoilTime;
        const ejectX = muzzleX - 20 * Math.cos(angle);
        const ejectY = muzzleY - 20 * Math.sin(angle) - 5;
        game.shells.push(new Shell(ejectX, ejectY, angle, 'rifle'));
        for (let i = 0; i < 3; i++) game.particles.push(new MuzzleParticle(muzzleX, muzzleY, angle));
        if (Math.random() < 0.4) game.particles.push(new Spark(muzzleX, muzzleY, angle, 200, '#ffd', rand(1, 2), 0.15));
        game.shakeAdd(this.cfg.shakeAmount);
        if (this.ammo <= 0) this.slideLock = true;
        return { hitX: muzzleX, hitY: muzzleY, hit: null };
    }

    /** Rifle reload: mag drop + new mag insert + charging handle SLAM */
    applyDrawTransforms(ctx) {
        ctx.translate(-this.recoil, 0);
        if (this.slideLock) ctx.translate(-5, 0);
        if (this.reloading) {
            const p = this.reloadPhase;
            let tilt = 0, slideBack = 0, drop = 0;
            // Mag visibility: hide during drop, show during insert
            if (p < 0.15) {
                this.magVisible = true;
                const t = p / 0.15;
                tilt = lerp(0, 0.12, t);
            } else if (p < 0.40) {
                this.magVisible = false;
                tilt = 0.12;
            } else if (p < 0.55) {
                this.magVisible = true;
                const t = (p - 0.40) / 0.15;
                tilt = lerp(0.12, 0.04, t);
            } else if (p < 0.75) {
                this.magVisible = true;
                const t = (p - 0.55) / 0.2;
                tilt = lerp(0.04, -0.04, t);
                slideBack = lerp(0, -4, t);
            } else {
                this.magVisible = true;
                const t = (p - 0.75) / 0.25;
                tilt = lerp(-0.04, 0, t);
                slideBack = lerp(-4, 0, t);
            }
            ctx.translate(25, 0); ctx.rotate(tilt); ctx.translate(-25, 0);
            ctx.translate(slideBack, drop);
        }
    }

    drawGun(ctx) {
        // barrel
        ctx.fillStyle = '#3a3a3a';
        ctx.fillRect(24, -3.5, 28, 7);
        ctx.fillStyle = '#444';
        ctx.fillRect(24, -3.5, 28, 2);
        // handguard
        ctx.fillStyle = '#333';
        ctx.fillRect(30, -2, 20, 4);
        for (let i = 0; i < 5; i++) ctx.fillRect(32 + i * 4, -2, 2, 4);
        // receiver
        ctx.fillStyle = '#444';
        ctx.fillRect(10, -5, 16, 10);
        ctx.fillStyle = '#555';
        ctx.fillRect(10, -5, 16, 1.5);
        // ejection port
        if (this.slideLock) {
            ctx.fillStyle = '#0a0a0a';
            ctx.fillRect(24, -4, 7, 8);
        }
        // magazine (hidden during reload mid-phase)
        if (this.magVisible) {
            ctx.fillStyle = '#2a2a2a';
            ctx.fillRect(14, 4, 6, 16);
            ctx.fillStyle = '#3a3a3a';
            ctx.fillRect(15, 8, 4, 2);
        }
        // stock
        ctx.fillStyle = '#3a3a3a';
        ctx.fillRect(-2, -3, 12, 5);
        ctx.fillStyle = '#444';
        ctx.fillRect(0, -3.5, 8, 1);
        // trigger guard
        ctx.strokeStyle = '#444'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(14, 6, 4, 0, Math.PI); ctx.stroke();
        // front sight + carry handle
        ctx.fillStyle = '#555';
        ctx.fillRect(50, -6, 1.5, 3.5);
        ctx.fillRect(36, -6.5, 8, 1.5);
    }
}

// ═══════════════════════════════════════════════════════════
// M24 SNIPER — bolt-action, high damage slow fire
// ═══════════════════════════════════════════════════════════

export const SNIPER_CFG = {
    name: 'M24', type: 'sniper',
    dmg: 120, fireRate: 1.2,
    magSize: 5, reloadTime: 2.8,
    recoilAmt: 35, recoilTime: 0.15,
    knockback: 30, auto: false,
    shakeAmount: 6,
    muzzleClimb: 0.15,
    headshotMul: 2.5,
};

export class Sniper extends Weapon {
    constructor() {
        super(SNIPER_CFG);
        this._boltTimer = 0;
        this._pendingShell = null;
    }

    fire(muzzleX, muzzleY, angle, game) {
        if (!this.canFire()) return null;
        this.ammo--;
        this.fireCD = this.cfg.fireRate;
        this.recoil = this.cfg.recoilAmt;
        this.recoilTimer = this.cfg.recoilTime;
        // Delayed shell ejection via bolt cycle
        this._pendingShell = {
            x: muzzleX - 25 * Math.cos(angle),
            y: muzzleY - 25 * Math.sin(angle),
            angle,
        };
        this._boltTimer = 0.35;
        for (let i = 0; i < 6; i++) game.particles.push(new MuzzleParticle(muzzleX, muzzleY, angle));
        for (let i = 0; i < 3; i++) game.particles.push(new Spark(muzzleX, muzzleY, angle, 350, '#fff', rand(2, 4), 0.08));
        game.shakeAdd(this.cfg.shakeAmount);
        if (this.ammo <= 0) this.slideLock = true;
        return { hitX: muzzleX, hitY: muzzleY, hit: null };
    }

    update(dt, game) {
        super.update(dt, game);
        // Bolt cycle after firing
        if (this._boltTimer > 0) {
            this._boltTimer -= dt;
            if (this._boltTimer <= 0 && this._pendingShell) {
                game.shells.push(new Shell(
                    this._pendingShell.x, this._pendingShell.y,
                    this._pendingShell.angle, 'sniper'
                ));
                this._pendingShell = null;
            }
        }
    }

    /** Sniper reload: bolt cycle animation with shell ejection */
    applyDrawTransforms(ctx) {
        ctx.translate(-this.recoil, 0);
        if (this.slideLock) ctx.translate(-5, 0);
        if (this.reloading) {
            const p = this.reloadPhase;
            let tilt = 0, slideBack = 0, drop = 0;
            if (p < 0.15) {
                const t = p / 0.15;
                tilt = lerp(0, 0.1, t);
            } else if (p < 0.35) {
                tilt = 0.1;
            } else if (p < 0.50) {
                const t = (p - 0.35) / 0.15;
                tilt = lerp(0.1, 0.05, t);
            } else if (p < 0.75) {
                const t = (p - 0.50) / 0.25;
                tilt = lerp(0.05, -0.03, t);
                slideBack = lerp(0, -2, t);
            } else {
                const t = (p - 0.75) / 0.25;
                tilt = lerp(-0.03, 0, t);
                slideBack = lerp(-2, 0, t);
            }
            ctx.translate(25, 0); ctx.rotate(tilt); ctx.translate(-25, 0);
            ctx.translate(slideBack, drop);
        }
    }

    drawGun(ctx) {
        // heavy barrel
        ctx.fillStyle = '#3a3a3a';
        ctx.fillRect(26, -3, 34, 6);
        ctx.fillStyle = '#444';
        ctx.fillRect(26, -3, 34, 1.5);
        // receiver
        ctx.fillStyle = '#444';
        ctx.fillRect(10, -5, 18, 10);
        ctx.fillStyle = '#555';
        ctx.fillRect(10, -5, 18, 1.5);
        // bolt (animated during fire + reload)
        let boltOff = 0;
        if (this._boltTimer > 0) {
            const prog = 1 - this._boltTimer / 0.35;
            if (prog < 0.4) boltOff = lerp(0, -8, prog / 0.4);
            else if (prog < 0.6) boltOff = -8;
            else boltOff = lerp(-8, 0, (prog - 0.6) / 0.4);
        } else if (this.reloading) {
            const p = this.reloadPhase;
            if (p < 0.12) boltOff = lerp(0, -8, p / 0.12);
            else if (p < 0.30) boltOff = -8;
            else if (p < 0.50) boltOff = lerp(-8, 0, (p - 0.30) / 0.20);
        }
        ctx.save();
        ctx.translate(boltOff, 0);
        ctx.fillStyle = '#555';
        ctx.fillRect(22, -4, 8, 4);
        ctx.fillStyle = '#666';
        ctx.fillRect(28, -3, 2, 2);
        ctx.restore();
        // mag
        ctx.fillStyle = '#2a2a2a';
        ctx.fillRect(12, 4, 5, 12);
        // stock
        ctx.fillStyle = '#3a2a1a';
        ctx.fillRect(-2, -2.5, 12, 5);
        // scope
        ctx.fillStyle = '#222';
        ctx.fillRect(30, -8, 16, 4);
        ctx.fillStyle = '#4aa';
        ctx.fillRect(42, -7.5, 3, 2.5);
        ctx.fillStyle = '#366';
        ctx.fillRect(32, -7, 3, 2);
        // bipod
        ctx.fillStyle = '#555';
        ctx.fillRect(38, 3, 1, 6);
        ctx.fillRect(44, 3, 1, 6);
        ctx.fillStyle = '#444';
        ctx.fillRect(36, 3, 10, 1);
        // trigger guard
        ctx.strokeStyle = '#444'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(14, 6, 3.5, 0, Math.PI); ctx.stroke();
    }
}

// ═══════════════════════════════════════════════════════════
// LEAD PIPE — melee, utility weapon: knockback + slow
// ═══════════════════════════════════════════════════════════

export const MELEE_CFG = {
    name: 'PIPE', type: 'melee',
    dmg: 80, fireRate: 1.6,
    magSize: 999, reloadTime: 0,
    recoilAmt: 18, recoilTime: 0.2,
    knockback: 80, auto: false,
    shakeAmount: 6,
    muzzleClimb: -0.2,
    headshotMul: 1.0,
    range: 110,
    arcSpread: 0.6,
    windupTime: 0.42,
    recoveryTime: 0.6,
};

// Easing helpers for dramatic animation curves
function easeInCubic(t)  { return t * t * t; }
function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
function easeOutQuart(t) { return 1 - Math.pow(1 - t, 4); }

export class Melee extends Weapon {
    constructor() {
        super(MELEE_CFG);
        this.swingState = 'idle';
        this.swingTimer = 0;
        this.swingRot = 0;
    }

    canFire() {
        return this.swingState === 'idle' && this.fireCD <= 0 && !this.reloading;
    }

    fire(muzzleX, muzzleY, angle, game) {
        if (!this.canFire()) return null;
        this.swingState = 'windup';
        this.swingTimer = this.cfg.windupTime;
        this.fireCD = this.cfg.fireRate;
        this.swingRot = 0;
        return null;
    }

    update(dt, game) {
        if (this.fireCD > 0) this.fireCD -= dt;
        if (this.recoilTimer > 0) {
            this.recoilTimer -= dt;
            if (this.recoilTimer <= 0) { this.recoil = 0; this.recoilTimer = 0; }
            else this.recoil = lerp(0, this.cfg.recoilAmt, this.recoilTimer / this.cfg.recoilTime);
        }

        if (this.swingState === 'windup') {
            this.swingTimer -= dt;
            const raw = 1 - Math.max(0, this.swingTimer) / this.cfg.windupTime;
            // 先慢后快: ease-in cubic — 蓄力慢慢拉，最后加速
            const eased = easeInCubic(raw);
            this.swingRot = lerp(0, -2.2, eased);
            if (this.swingTimer <= 0) {
                this.swingState = 'strike';
                this.swingTimer = 0.08;
                this._doStrike(game);
            }
        } else if (this.swingState === 'strike') {
            this.swingTimer -= dt;
            const raw = 1 - Math.max(0, this.swingTimer) / 0.08;
            // 先快后慢: ease-out quart — 瞬间甩出，带过冲
            const eased = easeOutQuart(raw);
            this.swingRot = lerp(-2.2, 1.4, eased);
            if (this.swingTimer <= 0) {
                this.swingState = 'recovery';
                this.swingTimer = this.cfg.recoveryTime;
            }
        } else if (this.swingState === 'recovery') {
            this.swingTimer -= dt;
            const raw = 1 - Math.max(0, this.swingTimer) / this.cfg.recoveryTime;
            // 平滑回位: ease-out cubic
            const eased = easeOutCubic(raw);
            this.swingRot = lerp(1.4, 0, eased);
            if (this.swingTimer <= 0) {
                this.swingState = 'idle';
                this.swingRot = 0;
            }
        }
    }

    _doStrike(game) {
        const player = game.player;
        const angle = player.aimAngle;
        const px = player.shoulderX;
        const py = player.shoulderY;
        const range = this.cfg.range;
        const arc = this.cfg.arcSpread;
        const knockback = this.cfg.knockback;

        let hitAny = false;
        for (const e of game.enemies) {
            if (e.dead) continue;
            const dx = e.x - px;
            const dy = (e.y - e.h * 0.5) - py;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist > range + e.w * 0.5) continue;
            const enemyAngle = Math.atan2(dy, dx);
            let diff = enemyAngle - angle;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            if (Math.abs(diff) <= arc) {
                hitAny = true;
                // Slow effect
                e.slowTimer = MELEE_SLOW_DURATION;
                e.slowFactor = MELEE_SLOW_FACTOR;
                // Heavy knockback
                e.knockVx = knockback * e.kbMul;
                // e.hit() emits 'enemy:hit' event → Game handler does debris/blood/shake/hitstop
                e.hit(this.cfg.dmg, knockback,
                    e.x - Math.cos(angle) * e.w * 0.3,
                    e.y - e.h * 0.4, angle);
            }
        }

        // Extra melee-specific shake (on top of event handler's shake)
        if (hitAny) game.shakeAdd(6);

        // Player forward lunge + body recoil
        player.spring.kick(-18);
        player.spring.kickUp(this.cfg.muzzleClimb);
        player.bodyRecoil = 6;

        // Impact sparks at strike tip
        if (hitAny) {
            const tipX = px + Math.cos(angle) * range;
            const tipY = py + Math.sin(angle) * range;
            for (let i = 0; i < 6; i++) {
                game.particles.push(new Spark(tipX, tipY, angle, 450, '#ddd', rand(2, 5), 0.14));
            }
        }
    }

    applyDrawTransforms(ctx) {
        ctx.translate(-this.recoil, 0);
    }

    get muzzleLocalX() { return 42; }

    drawGun(ctx) {
        ctx.save();
        ctx.rotate(this.swingRot);
        // pipe shaft
        ctx.fillStyle = '#555';
        ctx.fillRect(6, -2.5, 40, 5);
        ctx.fillStyle = '#666';
        ctx.fillRect(6, -2.5, 40, 1.5);
        // pipe head (heavy end)
        ctx.fillStyle = '#4a4a4a';
        ctx.fillRect(40, -4, 9, 8);
        ctx.fillStyle = '#5a5a5a';
        ctx.fillRect(40, -4, 9, 1.5);
        // rust details
        ctx.fillStyle = '#4a3a2a';
        ctx.fillRect(18, -1.5, 6, 3);
        ctx.fillRect(30, 0, 4, 2);
        // grip wrap
        ctx.fillStyle = '#3a3a3a';
        ctx.fillRect(4, -3.5, 8, 7);
        ctx.fillStyle = '#444';
        ctx.fillRect(5, -3, 1, 6);
        ctx.fillRect(8, -3, 1, 6);
        ctx.restore();
        // swing arc during strike
        if (this.swingState === 'strike') {
            ctx.globalAlpha = 0.18;
            ctx.strokeStyle = '#bbb';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(0, 0, 48, -2.2, this.swingRot);
            ctx.stroke();
            ctx.globalAlpha = 1;
        }
    }
}

// ═══════════════════════════════════════════════════════════
// WEAPON FACTORY
// ═══════════════════════════════════════════════════════════

export function createWeapon(type) {
    switch (type) {
        case 'pistol':  return new Pistol();
        case 'shotgun': return new Shotgun();
        case 'rifle':   return new Rifle();
        case 'sniper':  return new Sniper();
        case 'melee':   return new Melee();
        default:        return new Pistol();
    }
}

import { GROUND_Y, GRAVITY, SHELL_GRAVITY, COL } from '../config.js';
import { rand, randInt, clamp, TAU } from '../utils.js';

// ═══════════════════════════════════════════════════════════
// PARTICLE TYPES
// ═══════════════════════════════════════════════════════════

export class MuzzleParticle {
    constructor(x, y, angle) {
        const spread = rand(-0.5, 0.5);
        const spd = rand(80, 350);
        this.x = x; this.y = y;
        this.vx = Math.cos(angle + spread) * spd;
        this.vy = Math.sin(angle + spread) * spd;
        this.r = rand(3, 10);
        this.life = 1; this.decay = rand(8, 16);
        this.dead = false;
    }
    update(dt) {
        this.life -= this.decay * dt;
        this.x += this.vx * dt; this.y += this.vy * dt;
        this.vx *= 0.92; this.vy *= 0.92;
        this.r *= (1 - 3 * dt);
        if (this.life <= 0) this.dead = true;
    }
    draw(ctx) {
        if (this.dead) return;
        ctx.globalAlpha = Math.max(0, this.life) * 0.8;
        ctx.fillStyle = this.r > 6 ? COL.muzzleCore : COL.muzzleInner;
        ctx.beginPath(); ctx.arc(this.x, this.y, Math.max(0.5, this.r), 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
    }
}

export class Spark {
    constructor(x, y, angle, speed, color, sz, life) {
        const spread = rand(-0.9, 0.9);
        const s = rand(speed * 0.3, speed);
        this.x = x; this.y = y;
        this.vx = Math.cos(angle + spread) * s;
        this.vy = Math.sin(angle + spread) * s;
        this.color = color; this.sz = sz;
        this.life = 1; this.decay = 1 / rand(life * 0.5, life);
        this.dead = false;
    }
    update(dt) {
        this.life -= this.decay * dt;
        this.x += this.vx * dt; this.y += this.vy * dt;
        this.vy += 250 * dt;
        if (this.life <= 0) this.dead = true;
    }
    draw(ctx) {
        if (this.dead) return;
        ctx.globalAlpha = Math.max(0, this.life);
        ctx.fillStyle = this.color;
        ctx.fillRect(this.x - this.sz / 2, this.y - this.sz / 2, this.sz, this.sz);
        ctx.globalAlpha = 1;
    }
}

// CSOL-style debris chunk: cluster of small rects (渣子)
// Sprays FORWARD from impact
export class DebrisChunk {
    constructor(x, y, angle) {
        this.x = x; this.y = y;
        const spread = rand(-1.0, 1.0);
        const spd = rand(100, 280);
        const sprayAngle = (angle !== undefined ? angle : 0) + spread;
        this.vx = Math.cos(sprayAngle) * spd;
        this.vy = Math.sin(sprayAngle) * spd + rand(-120, -30);
        this.rot = rand(0, TAU);
        this.rotV = rand(-12, 12);
        this.grounded = false;
        this.life = 1;
        this.decay = rand(0.08, 0.18);
        this.dead = false;
        this.bounces = 0;
        const n = randInt(3, 5);
        this.pieces = [];
        for (let i = 0; i < n; i++) {
            const sz = rand(1, 3);
            this.pieces.push({
                ox: rand(-2, 2), oy: rand(-2, 2),
                w: sz, h: rand(0.8, sz),
                color: [COL.debris, COL.debrisDark, COL.debrisLight][randInt(0, 2)],
            });
        }
    }
    update(dt) {
        if (!this.grounded) {
            this.vy += GRAVITY * dt;
            this.x += this.vx * dt; this.y += this.vy * dt;
            this.rot += this.rotV * dt;
            this.vx *= Math.pow(0.3, dt);
            if (this.y >= GROUND_Y - 3) {
                this.y = GROUND_Y - 3;
                this.vy *= -0.2; this.vx *= 0.3; this.rotV *= 0.4;
                this.bounces++;
                if (this.bounces > 2 || Math.abs(this.vy) < 15) {
                    this.grounded = true; this.vx = 0; this.vy = 0; this.rotV = 0;
                }
            }
        } else {
            this.life -= this.decay * dt;
        }
        if (this.life <= 0) this.dead = true;
    }
    draw(ctx) {
        if (this.dead) return;
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.rot);
        ctx.globalAlpha = clamp(this.life, 0, 1);
        for (const p of this.pieces) {
            ctx.fillStyle = p.color;
            ctx.fillRect(p.ox, p.oy, p.w, p.h);
        }
        ctx.restore();
    }
}

// ═══════════════════════════════════════════════════════════
// DUST PUFF — lingering dust cloud at impact point
// ═══════════════════════════════════════════════════════════

export class DustPuff {
    constructor(x, y) {
        this.x = x + rand(-4, 4);
        this.y = y + rand(-4, 4);
        this.vx = rand(-12, 12);
        this.vy = rand(-25, -8);
        this.r = rand(3, 7);
        this.life = 1;
        this.decay = rand(2.5, 4.5);
        this.dead = false;
    }
    update(dt) {
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.r += 10 * dt;
        this.life -= this.decay * dt;
        if (this.life <= 0) this.dead = true;
    }
    draw(ctx) {
        if (this.dead) return;
        const a = Math.max(0, this.life);
        ctx.globalAlpha = a * 0.2;
        ctx.fillStyle = '#888';
        ctx.beginPath(); ctx.arc(this.x, this.y, this.r, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
    }
}

// ═══════════════════════════════════════════════════════════
// BLOOD SPRAY — directional blood streaks on hit
// ═══════════════════════════════════════════════════════════

export class BloodSpray {
    constructor(x, y, angle) {
        this.x = x; this.y = y;
        const spread = rand(-0.7, 0.7);
        const spd = rand(80, 220);
        const a = angle + spread;
        this.vx = Math.cos(a) * spd;
        this.vy = Math.sin(a) * spd + rand(-60, -10);
        this.len = rand(4, 10);
        this.life = 1;
        this.decay = rand(3, 6);
        this.dead = false;
    }
    update(dt) {
        this.vy += GRAVITY * 0.5 * dt;
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.vx *= Math.pow(0.4, dt);
        this.life -= this.decay * dt;
        if (this.y > GROUND_Y) { this.y = GROUND_Y; this.dead = true; }
        if (this.life <= 0) this.dead = true;
    }
    draw(ctx) {
        if (this.dead) return;
        const a = Math.max(0, this.life);
        const angle = Math.atan2(this.vy, this.vx);
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(angle);
        ctx.globalAlpha = a * 0.5;
        ctx.fillStyle = COL.blood;
        ctx.fillRect(-this.len / 2, -0.8, this.len, 1.6);
        ctx.restore();
    }
}

export class BloodDrop {
    constructor(x, y) {
        this.x = x; this.y = y;
        this.vx = rand(-100, 50); this.vy = rand(-120, 0);
        this.r = rand(1, 3);
        this.life = 1; this.decay = rand(0.5, 1.0);
        this.dead = false;
    }
    update(dt) {
        this.vy += GRAVITY * 0.7 * dt;
        this.x += this.vx * dt; this.y += this.vy * dt;
        this.life -= this.decay * dt;
        if (this.y > GROUND_Y) { this.y = GROUND_Y; this.dead = true; }
        if (this.life <= 0) this.dead = true;
    }
    draw(ctx) {
        if (this.dead) return;
        ctx.globalAlpha = Math.max(0, this.life) * 0.6;
        ctx.fillStyle = COL.blood;
        ctx.beginPath(); ctx.arc(this.x, this.y, this.r, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
    }
}

// Ground stain from enemy death — subtle debris blotch
export class BloodPool {
    constructor(x) {
        this.x = x; this.y = GROUND_Y;
        this.r = rand(4, 8);
        this.maxR = rand(10, 22);
        this.life = 1; this.decay = rand(0.1, 0.22);
        this.dead = false;
    }
    update(dt) {
        this.r += (this.maxR - this.r) * 3 * dt;
        this.life -= this.decay * dt;
        if (this.life <= 0) this.dead = true;
    }
    draw(ctx) {
        if (this.dead) return;
        ctx.globalAlpha = clamp(this.life, 0, 1) * 0.2;
        ctx.fillStyle = COL.debrisDark;
        ctx.beginPath(); ctx.ellipse(this.x, this.y, this.r, this.r * 0.3, 0, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
    }
}

// ═══════════════════════════════════════════════════════════
// SHELL CASING (ejected backward)
// ═══════════════════════════════════════════════════════════

export class Shell {
    /**
     * Shell ejection with weapon-specific behavior.
     * @param {number} x - spawn x
     * @param {number} y - spawn y
     * @param {number} aimAngle - shooter's aim angle (shells eject opposite direction)
     * @param {string} style - shell type: 'pistol'|'shotgun'|'rifle'|'sniper'
     *
     * Style characteristics:
     *   pistol  — small brass casing, standard velocity, short-lived on ground
     *   shotgun — large red shell, slower heavier arc, persists longer
     *   rifle   — small steel casing, fast/light ejection, bounces more
     *   sniper  — long brass casing, powerful ejection, heavy with quick settle
     */
    constructor(x, y, aimAngle, style = 'pistol') {
        const styles = {
            pistol:  { spdMin: 130, spdMax: 280, vyMin: 130, vyMax: 230, rotV: 14, w: 8, h: 3, color: '#bb8844', dark: '#996633', decay: 0.06 },
            shotgun: { spdMin: 90,  spdMax: 180, vyMin: 80,  vyMax: 150, rotV: 10, w: 12, h: 4, color: '#cc3333', dark: '#882222', decay: 0.04 },
            rifle:   { spdMin: 200, spdMax: 380, vyMin: 180, vyMax: 280, rotV: 18, w: 7,  h: 2.5,color: '#aaa',    dark: '#777',    decay: 0.08 },
            sniper:  { spdMin: 180, spdMax: 320, vyMin: 160, vyMax: 260, rotV: 12, w: 10, h: 3, color: '#cc9944', dark: '#996622', decay: 0.05 },
        };
        const s = styles[style] || styles.pistol;

        this.x = x; this.y = y;
        const backAngle = aimAngle + Math.PI;
        const ejectAngle = backAngle + rand(-0.12, 0.12);
        const spd = rand(s.spdMin, s.spdMax);
        this.vx = Math.cos(ejectAngle) * spd;
        this.vy = Math.sin(ejectAngle) * spd - rand(s.vyMin, s.vyMax);
        this.rot = rand(0, TAU);
        this.rotV = rand(-s.rotV, s.rotV);
        this.grounded = false;
        this.life = 1; this.decay = rand(s.decay * 0.7, s.decay * 1.3);
        this.dead = false;
        this.bounces = 0;
        this._w = s.w; this._h = s.h;
        this._color = s.color; this._dark = s.dark;
    }
    update(dt) {
        if (!this.grounded) {
            this.vy += SHELL_GRAVITY * dt;
            this.x += this.vx * dt; this.y += this.vy * dt;
            this.rot += this.rotV * dt;
            if (this.y >= GROUND_Y - 3) {
                this.y = GROUND_Y - 3;
                this.vy *= -0.28; this.vx *= 0.65; this.rotV *= 0.45;
                this.bounces++;
                if (this.bounces > 3 || (Math.abs(this.vy) < 12 && Math.abs(this.vx) < 8)) {
                    this.grounded = true; this.vx = 0; this.vy = 0;
                }
            }
        } else {
            this.life -= this.decay * dt;
        }
        if (this.life <= 0) this.dead = true;
    }
    draw(ctx) {
        if (this.dead) return;
        ctx.save(); ctx.translate(this.x, this.y); ctx.rotate(this.rot);
        ctx.globalAlpha = clamp(this.life, 0, 1);
        const w = this._w, h = this._h;
        ctx.fillStyle = this._color;
        ctx.fillRect(-w/2, -h/2, w, h);
        ctx.fillStyle = this._dark;
        ctx.fillRect(-w/2, -h/2, w * 0.25, h);
        ctx.restore();
    }
}

// ═══════════════════════════════════════════════════════════
// HITSCAN TRAIL (instant line + fading smoke)
// ═══════════════════════════════════════════════════════════

export class HitscanTrail {
    constructor(x1, y1, x2, y2, angle) {
        this.x1 = x1; this.y1 = y1;
        this.x2 = x2; this.y2 = y2;
        this.life = 1;
        this.decay = 14;
        this.dead = false;
        this.smoke = [];
        const dx = x2 - x1, dy = y2 - y1;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const count = Math.min(5, Math.floor(dist / 60));
        for (let i = 0; i < count; i++) {
            const t = (i + 0.5) / count;
            this.smoke.push({
                x: x1 + dx * t + rand(-3, 3),
                y: y1 + dy * t + rand(-3, 3),
                vy: rand(-20, -6),
                r: rand(1, 2.5),
            });
        }
    }
    update(dt) {
        this.life -= this.decay * dt;
        if (this.life <= 0) this.dead = true;
        for (const s of this.smoke) {
            s.y += s.vy * dt;
            s.r *= (1 - 1.5 * dt);
        }
    }
    draw(ctx) {
        if (this.dead) return;
        const a = Math.max(0, this.life);
        const dx = this.x2 - this.x1, dy = this.y2 - this.y1;
        const segments = Math.max(1, Math.ceil(Math.sqrt(dx * dx + dy * dy) / 50));
        for (let i = 0; i < segments; i++) {
            const t1 = i / segments, t2 = (i + 1) / segments;
            const alpha = a * 0.2 * Math.pow(1 - (t1 + t2) * 0.5, 1.5);
            ctx.globalAlpha = alpha;
            ctx.strokeStyle = COL.trailCore;
            ctx.lineWidth = 1.5 * (1 - t1 * 0.6);
            ctx.beginPath();
            ctx.moveTo(this.x1 + dx * t1, this.y1 + dy * t1);
            ctx.lineTo(this.x1 + dx * t2, this.y1 + dy * t2);
            ctx.stroke();
        }
        ctx.globalAlpha = a * 0.1;
        for (const s of this.smoke) {
            ctx.fillStyle = COL.trailSmoke;
            ctx.beginPath(); ctx.arc(s.x, s.y, Math.max(0.5, s.r), 0, TAU); ctx.fill();
        }
        ctx.globalAlpha = 1;
    }
}

// ═══════════════════════════════════════════════════════════
// MAGAZINE (dropped during reload, falls with physics)
// ═══════════════════════════════════════════════════════════

export class Magazine {
    constructor(x, y) {
        this.x = x; this.y = y;
        // drops straight down with slight backward drift
        this.vx = rand(-20, 5);
        this.vy = rand(30, 80);
        this.rot = rand(0, TAU);
        this.rotV = rand(-10, 10);
        this.grounded = false;
        this.life = 1; this.decay = 0.08;
        this.dead = false;
        this.bounces = 0;
    }
    update(dt) {
        if (!this.grounded) {
            this.vy += GRAVITY * 0.6 * dt;
            this.x += this.vx * dt; this.y += this.vy * dt;
            this.rot += this.rotV * dt;
            if (this.y >= GROUND_Y - 5) {
                this.y = GROUND_Y - 5;
                this.vy *= -0.2; this.vx *= 0.5; this.rotV *= 0.3;
                this.bounces++;
                if (this.bounces > 1 || Math.abs(this.vy) < 15) {
                    this.grounded = true; this.vx = 0; this.vy = 0;
                }
            }
        } else {
            this.life -= this.decay * dt;
        }
        if (this.life <= 0) this.dead = true;
    }
    draw(ctx) {
        if (this.dead) return;
        ctx.save(); ctx.translate(this.x, this.y); ctx.rotate(this.rot);
        ctx.globalAlpha = clamp(this.life, 0, 1);
        ctx.fillStyle = '#555';
        ctx.fillRect(-4, -9, 8, 18);
        ctx.fillStyle = '#777';
        ctx.fillRect(-3, -7, 6, 3);
        ctx.fillRect(-3, 1, 6, 3);
        ctx.fillStyle = '#444';
        ctx.fillRect(-3, -9, 6, 2);
        ctx.restore();
    }
}

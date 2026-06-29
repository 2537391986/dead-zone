import { PLAYER_X, GROUND_Y, GRAVITY, COL, ZOMBIE_TYPES, MAX_CORPSES, MELEE_SLOW_DURATION } from '../config.js';
import { rand, clamp, TAU, lerp } from '../utils.js';
import { input } from '../input.js';
import { DebrisChunk, HitscanTrail } from '../effects/effects.js';
import { createWeapon } from '../weapons/weapons.js';

// ═══════════════════════════════════════════════════════════
// SPRING ARM (drives gun+hand position with spring physics)
// ═══════════════════════════════════════════════════════════

export class SpringArm {
    constructor() {
        this.stretch = 0;
        this.velocity = 0;
        this.stiffness = 800;
        this.damping = 18;
        this.restLength = 25;
        this.muzzleClimb = 0;
    }
    kick(amount) { this.stretch -= amount; this.velocity = 0; }
    kickUp(angle) { this.muzzleClimb += angle; }
    update(dt) {
        const force = -this.stiffness * this.stretch - this.damping * this.velocity;
        this.velocity += force * dt;
        this.stretch += this.velocity * dt;
        this.muzzleClimb *= Math.pow(0.005, dt);
        if (Math.abs(this.muzzleClimb) < 0.001) this.muzzleClimb = 0;
    }
    get length() { return this.restLength + this.stretch; }
}

// ═══════════════════════════════════════════════════════════
// PLAYER (Madness Combat: head, body, feet, hand+gun)
// ═══════════════════════════════════════════════════════════

export class Player {
    constructor(events) {
        this.events = events;
        this.x = PLAYER_X;
        this.y = GROUND_Y;
        this.hp = 100; this.maxHp = 100;
        this.weapon = createWeapon('pistol');
        this.spring = new SpringArm();
        this.aimAngle = 0;
        this.bodyRecoil = 0;
        this.switchTimer = 0;
    }
    get shoulderX() { return this.x + 6; }
    get shoulderY() { return this.y - 42; }

    update(dt, game) {
        this.aimAngle = Math.atan2(input.my - this.shoulderY, input.mx - this.shoulderX);
        this.spring.update(dt);
        this.weapon.update(dt, game);

        // decay body recoil
        this.bodyRecoil *= Math.pow(0.003, dt);
        if (Math.abs(this.bodyRecoil) < 0.1) this.bodyRecoil = 0;

        // weapon switch animation
        if (this.switchTimer > 0) {
            this.switchTimer -= dt;
            if (this.switchTimer <= 0.125 && this._pendingSwitch) {
                this.weapon = createWeapon(this._pendingSwitch);
                this._pendingSwitch = null;
            }
            if (this.switchTimer <= 0) this.switchTimer = 0;
        }

        // ── Weapon switching (keys 1-5 or mobile WPN button) ──
        if (input.keys['Digit1']) this.switchWeapon('pistol');
        if (input.keys['Digit2']) this.switchWeapon('shotgun');
        if (input.keys['Digit3']) this.switchWeapon('rifle');
        if (input.keys['Digit4']) this.switchWeapon('sniper');
        if (input.keys['Digit5']) this.switchWeapon('melee');
        if (input.weaponCycle) this._cycleWeapon();

        if (this.switchTimer <= 0 && input.down && this.weapon.canFire()) {
            const muzzle = this.getMuzzleWorld();
            const result = this.weapon.fire(muzzle.x, muzzle.y, this.aimAngle, game);
            if (result) {
                const pellets = result.pellets || 1;
                const spread = result.spread || 0;
                for (let p = 0; p < pellets; p++) {
                    const pAngle = this.aimAngle + (pellets > 1 ? rand(-spread, spread) : 0);
                    const trail = this._hitscan(muzzle.x, muzzle.y, pAngle, game);
                    if (trail) {
                        // Headshot detection
                        let dmg = this.weapon.cfg.dmg;
                        if (trail.hitEnemy && !trail.hitEnemy.dead) {
                            const headZone = trail.hitEnemy.y - trail.hitEnemy.h * 0.68;
                            if (trail.hitY < headZone) {
                                dmg *= (this.weapon.cfg.headshotMul || 2.0);
                            }
                        }
                        if (trail.hitEnemy) trail.hitEnemy.hit(dmg, this.weapon.cfg.knockback, trail.hitX, trail.hitY, pAngle);
                        game.particles.push(new HitscanTrail(muzzle.x, muzzle.y, trail.hitX, trail.hitY, pAngle));
                    }
                }
                // Recoil proportional to weapon type
                const kickStr = this.weapon.cfg.type === 'sniper' ? 20 :
                                this.weapon.cfg.type === 'shotgun' ? 18 :
                                this.weapon.cfg.type === 'rifle' ? 8 : 12;
                this.spring.kick(kickStr);
                this.spring.kickUp(this.weapon.cfg.muzzleClimb || 0.06);
                this.bodyRecoil = kickStr / 3;
            }
        }
        if (this.switchTimer <= 0 && input.reloadPressed) {
            const wasReloading = this.weapon.reloading;
            const magPos = this.getMagWellWorld();
            this.weapon.reload(magPos);
            if (this.weapon.reloading && !wasReloading) {
                this.spring.kick(2);
                this.spring.kickUp(-0.04);
                this.bodyRecoil = 1;
            }
        }
        if (this.switchTimer <= 0 && input.clicked && this.weapon.ammo <= 0 && !this.weapon.reloading) {
            const magPos = this.getMagWellWorld();
            this.weapon.reload(magPos);
            this.spring.kick(2);
            this.spring.kickUp(-0.04);
            this.bodyRecoil = 1;
        }
    }

    _hitscan(mx, my, angle, game) {
        const rayLen = 1200;
        const rdx = Math.cos(angle);
        const rdy = Math.sin(angle);
        let closestT = rayLen;
        let hitEnemy = null;
        let hitX = mx + rdx * rayLen;
        let hitY = my + rdy * rayLen;
        for (const e of game.enemies) {
            if (e.dead) continue;
            const headR = e.w * 0.38;
            const eL = e.x - e.w / 2, eR = e.x + e.w / 2;
            const eT = e.y - e.h - headR * 2, eB = e.y;
            let tmin = 0, tmax = rayLen;
            if (Math.abs(rdx) > 1e-8) {
                let t1 = (eL - mx) / rdx, t2 = (eR - mx) / rdx;
                if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
                tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
            } else if (mx < eL || mx > eR) continue;
            if (Math.abs(rdy) > 1e-8) {
                let t1 = (eT - my) / rdy, t2 = (eB - my) / rdy;
                if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
                tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
            } else if (my < eT || my > eB) continue;
            if (tmin <= tmax && tmin < closestT) {
                closestT = tmin;
                hitEnemy = e;
                hitX = mx + rdx * tmin;
                hitY = my + rdy * tmin;
            }
        }
        return { hitEnemy, hitX, hitY };
    }

    switchWeapon(type) {
        if (this.weapon.cfg.type === type) return;
        if (this.switchTimer > 0) return;
        // Interrupt ongoing reload
        if (this.weapon.reloading) {
            this.weapon.reloading = false;
            this.weapon.reloadPhase = 0;
            this.weapon.magVisible = true;
        }
        // Interrupt melee swing
        if (this.weapon.swingState && this.weapon.swingState !== 'idle') {
            this.weapon.swingState = 'idle';
            this.weapon.swingTimer = 0;
            this.weapon.swingRot = 0;
        }
        this.switchTimer = 0.25;
        this._pendingSwitch = type;
    }

    _cycleWeapon() {
        const types = ['pistol', 'shotgun', 'rifle', 'sniper', 'melee'];
        const idx = types.indexOf(this.weapon.cfg.type);
        const next = types[(idx + 1) % types.length];
        this.switchWeapon(next);
    }

    getMuzzleWorld() {
        const a = this.aimAngle;
        const len = this.spring.length + this.weapon.muzzleLocalX;
        return {
            x: this.shoulderX + Math.cos(a) * len,
            y: this.shoulderY + Math.sin(a) * len - this.spring.muzzleClimb * 60,
        };
    }

    getMagWellWorld() {
        const a = this.aimAngle;
        const armLen = this.spring.length;
        const gx = this.shoulderX + Math.cos(a) * armLen;
        const gy = this.shoulderY + Math.sin(a) * armLen - this.spring.muzzleClimb * 60;
        // grip local center (8+10/2, 2+14/2) = (13, 9) with weapon offset (6, 0) → (19, 9)
        const lx = 19, ly = 9;
        const ca = Math.cos(a), sa = Math.sin(a);
        return {
            x: gx + ca * lx - sa * ly,
            y: gy + sa * lx + ca * ly,
        };
    }

    draw(ctx) {
        const a = this.aimAngle;
        const recoilOff = this.bodyRecoil;
        const bx = this.x - Math.cos(a) * recoilOff;
        const by = this.y - Math.sin(a) * recoilOff;

        // feet
        ctx.fillStyle = COL.playerDark;
        ctx.fillRect(bx - 8, by - 6, 8, 6);
        ctx.fillRect(bx + 2, by - 6, 8, 6);

        // body
        ctx.fillStyle = COL.player;
        ctx.fillRect(bx - 10, by - 46, 22, 40);
        ctx.fillStyle = '#bbb';
        ctx.fillRect(bx - 8, by - 42, 18, 4);
        ctx.fillStyle = '#999';
        ctx.fillRect(bx - 6, by - 30, 14, 8);
        ctx.fillStyle = '#aaa';
        ctx.fillRect(bx - 8, by - 18, 18, 2);

        // head
        ctx.fillStyle = COL.player;
        ctx.beginPath(); ctx.arc(bx + 1, by - 56, 12, 0, TAU); ctx.fill();
        ctx.strokeStyle = COL.playerMid; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(bx + 6, by - 58); ctx.lineTo(bx + 10, by - 58); ctx.stroke();

        // hand + gun — weapon switch: pull from behind (horizontal along aim)
        let switchPull = 0;
        if (this.switchTimer > 0) {
            const t = this.switchTimer / 0.25;
            const curve = t > 0.5 ? (1 - t) * 2 : t * 2;
            switchPull = curve * 35;
        }
        ctx.save();
        ctx.translate(
            this.shoulderX - Math.cos(a) * switchPull,
            this.shoulderY - Math.sin(a) * switchPull
        );
        ctx.rotate(a);

        const armLen = this.spring.length;
        ctx.translate(armLen, 0);
        ctx.rotate(-this.spring.muzzleClimb);

        ctx.fillStyle = COL.player;
        ctx.fillRect(2, -4, 9, 9);

        ctx.save();
        ctx.translate(6, 0);
        this.weapon.applyDrawTransforms(ctx);
        this.weapon.drawGun(ctx);
        ctx.restore();
        ctx.restore();
    }

    drawMuzzleFlashGlow(ctx) {
        if (this.weapon.fireCD > this.weapon.cfg.fireRate * 0.5) {
            const m = this.getMuzzleWorld();
            const grad = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, 28);
            grad.addColorStop(0, 'rgba(255,255,255,0.25)');
            grad.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = grad;
            ctx.fillRect(m.x - 28, m.y - 28, 56, 56);
        }
    }
}

// ═══════════════════════════════════════════════════════════
// CORPSE (flat body on ground, fades over time)
// ═══════════════════════════════════════════════════════════

export class Corpse {
    constructor(x, y, w, h, color, rot) {
        this.x = x; this.y = y;
        this.w = w; this.h = h;
        this.color = color;
        this.rot = rot || rand(-0.5, 0.5);
        this.life = 1; this.decay = 0.06;
        this.dead = false;
    }
    update(dt) {
        this.life -= this.decay * dt;
        if (this.life <= 0) this.dead = true;
    }
    draw(ctx) {
        if (this.dead) return;
        ctx.save(); ctx.translate(this.x, this.y); ctx.rotate(this.rot);
        ctx.globalAlpha = clamp(this.life, 0, 1) * 0.55;
        ctx.fillStyle = this.color;
        ctx.fillRect(-this.w / 2, -5, this.w, 10);
        ctx.beginPath(); ctx.arc(this.w / 2 - 5, 0, 5, 0, TAU); ctx.fill();
        ctx.restore();
    }
}

// ═══════════════════════════════════════════════════════════
// DEATH BODY — rigid torso, leans back + rotates + slides to stop
// No limb physics — limbs are fixed relative to torso
// ═══════════════════════════════════════════════════════════

export class Ragdoll {
    constructor(x, y, w, h, color, hitZone, force, dmg) {
        this.color = color; this.w = w; this.h = h;
        this.dead = false;
        this._settled = false;
        this._life = 1;

        const forceMul = Math.max(0.3, force / 10);
        const dmgMul = Math.max(0.5, dmg / 30);
        const mul = Math.min(forceMul * dmgMul, 3.0);

        const headR = w * 0.38;
        const torsoH = h * 0.56;
        this.headR = headR;
        this.tw = w;
        this.th = torsoH;

        // Body center — full rigid body
        this.bx = x;
        this.by = y - h * 0.45;
        this.vx = 0;
        this.vy = 0;
        this.rot = 0;
        this.rotV = 0;
        this.grounded = false;

        // Death: knockback + tumble → bounce → natural settle
        switch (hitZone) {
            case 'head':
                this.vx = rand(50, 100) * mul;
                this.vy = rand(-100, -50) * mul;
                this.rotV = rand(3, 5) * mul;
                break;
            case 'legs':
                this.vx = rand(20, 50) * mul;
                this.vy = rand(-50, -20) * mul;
                this.rotV = rand(-4, -2) * mul;
                break;
            default:
                this.vx = rand(40, 90) * mul;
                this.vy = rand(-80, -40) * mul;
                this.rotV = rand(2, 4) * mul;
                break;
        }
        this._bounces = 0;
    }

    update(dt) {
        // Settled: fade out while keeping minimal physics
        if (this._settled) {
            this._life -= 0.35 * dt;
            if (this._life <= 0) this.dead = true;
            this._groundSlide(dt);
            return null;
        }

        if (!this.grounded) {
            // Airborne: gravity + tumble
            this.vy += GRAVITY * dt;
            this.bx += this.vx * dt;
            this.by += this.vy * dt;
            this.rot += this.rotV * dt;

            // Ground collision — natural bouncing
            const hh = this.th * 0.5, hw = this.tw * 0.5;
            const bottom = Math.abs(Math.cos(this.rot)) * hh + Math.abs(Math.sin(this.rot)) * hw;
            if (this.by + bottom >= GROUND_Y) {
                this.by = GROUND_Y - bottom;
                // Bounce: reflect velocity with energy loss
                if (this.vy > 0) {
                    this.vy *= -0.25;
                    this._bounces++;
                }
                this.vx *= 0.5;
                this.rotV *= 0.5;
                // After bounce(s) settled → grounded
                if (Math.abs(this.vy) < 25 && this._bounces >= 1) {
                    this.vy = 0;
                    this.grounded = true;
                }
            }
        } else {
            // Grounded: slide + lerp toward flat → settled → fade out
            this._groundSlide(dt);
            if (Math.abs(this.vx) < 3 && Math.abs(this.rot - this._flatTarget) < 0.05) {
                this.rot = this._flatTarget;
                this.rotV = 0;
                this._settled = true;
            }
        }

        this.bx = clamp(this.bx, 20, 940);
        return null;
    }

    _groundSlide(dt) {
        this.vx *= Math.pow(0.03, dt);
        // Natural tip toward flat: rectangular body's center of mass settles lowest at flat
        // Smooth lerp — zero oscillation, one-way toward flat
        const norm = ((this.rot % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const h = Math.PI / 2;
        const k1 = Math.floor(norm / h);
        const k2 = k1 + 1;
        const t1 = (k1 % 2 === 1 ? k1 : k1 - 1) * h;
        const t2 = (k2 % 2 === 1 ? k2 : k2 + 1) * h;
        this._flatTarget = Math.abs(norm - t1) < Math.abs(norm - t2) ? t1 : t2;
        this.rot = lerp(this.rot, this.rot + (this._flatTarget - norm), 5 * dt);
        this.rotV = 0;
        this.bx += this.vx * dt;
        // Keep on ground
        const hh = this.th * 0.5, hw = this.tw * 0.5;
        const bottom = Math.abs(Math.cos(this.rot)) * hh + Math.abs(Math.sin(this.rot)) * hw;
        this.by = GROUND_Y - bottom;
        this.bx = clamp(this.bx, 20, 940);
    }

    draw(ctx) {
        if (this.dead) return;
        ctx.globalAlpha = clamp(this._life, 0, 1);

        ctx.save();
        ctx.translate(this.bx, this.by);
        ctx.rotate(this.rot);

        const tw = this.tw, th = this.th;

        // Torso
        ctx.fillStyle = COL.zombieDark;
        ctx.fillRect(-tw / 2 - 1, -th / 2 - 1, tw + 2, th + 2);
        ctx.fillStyle = this.color;
        ctx.fillRect(-tw / 2, -th / 2, tw, th);
        ctx.fillStyle = COL.zombieCloth;
        ctx.fillRect(-tw / 2 + 2, -th * 0.1, tw - 4, th * 0.14);

        // Head
        const headOy = -th / 2 - this.headR;
        ctx.fillStyle = COL.zombieDark;
        ctx.beginPath(); ctx.arc(0, headOy, this.headR + 1, 0, TAU); ctx.fill();
        ctx.fillStyle = this.color;
        ctx.beginPath(); ctx.arc(0, headOy, this.headR, 0, TAU); ctx.fill();
        ctx.fillStyle = COL.zombieEye;
        ctx.beginPath(); ctx.arc(-3, headOy - 1, 1.5, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(3, headOy - 1, 1.5, 0, TAU); ctx.fill();

        // Arms
        const armW = Math.max(3, tw * 0.2);
        ctx.fillStyle = this.color;
        ctx.fillRect(-tw / 2 - armW, -th * 0.35, armW, th * 0.5);
        ctx.fillRect(tw / 2, -th * 0.35, armW, th * 0.5);

        // Legs
        const legW = Math.max(3, tw * 0.25);
        ctx.fillStyle = COL.zombieDark;
        ctx.fillRect(-tw * 0.3, th / 2 - 1, legW, th * 0.4);
        ctx.fillRect(tw * 0.05, th / 2 - 1, legW, th * 0.4);

        ctx.restore();
        ctx.globalAlpha = 1;
    }
}

// ═══════════════════════════════════════════════════════════
// ENEMY (Zombie — Madness Combat style)
// Handles alive state + death flying physics
// Emits events: 'enemy:hit', 'enemy:death', 'enemy:land'
// ═══════════════════════════════════════════════════════════

export class Enemy {
    constructor(type, x, y, events) {
        const cfg = ZOMBIE_TYPES[type] || ZOMBIE_TYPES.normal;
        this.events = events;
        this.type = type;
        this.x = x; this.y = y;
        this.w = cfg.w; this.h = cfg.h;
        this.hp = cfg.hp; this.maxHp = cfg.hp;
        this.speed = cfg.speed;
        this.dmg = cfg.dmg;
        this.kbMul = cfg.kbMul;
        this.color = cfg.color;
        this.dead = false;
        this.knockVx = 0;
        this.slowTimer = 0;
        this.slowFactor = 1;
        this.walkT = rand(0, 10);
        this.attackCD = 0;
        this._ragdoll = null;
        this._corpseCreated = false;
    }

    update(dt, game) {
        if (this.dead) {
            // spawn ragdoll on first dead frame, mark corpse handled
            if (this._ragdoll) {
                if (!game.ragdolls) game.ragdolls = [];
                game.ragdolls.push(this._ragdoll);
                this._ragdoll = null;
                this._corpseCreated = true;
            }
            return;
        }

        // alive: walk + attack
        this.knockVx *= Math.pow(0.04, dt);
        // Slow effect decay
        if (this.slowTimer > 0) {
            this.slowTimer -= dt;
            if (this.slowTimer <= 0) { this.slowTimer = 0; this.slowFactor = 1; }
        }
        const slowMul = this.slowTimer > 0 ? this.slowFactor : 1;
        this.x += (-this.speed * slowMul + this.knockVx) * dt;
        this.walkT += dt * 3.5 * slowMul;

        if (this.x < PLAYER_X + 30) {
            this.attackCD -= dt;
            if (this.attackCD <= 0) {
                this.attackCD = 1.0;
                game.player.hp -= this.dmg;
                game.shakeAdd(3);
                for (let i = 0; i < 3; i++) {
                    game.particles.push(new DebrisChunk(game.player.x + rand(-8, 8), game.player.y - rand(25, 55)));
                }
                this.events.emit('player:hit', this.dmg);
            }
        }
        if (this.x < -100) this.dead = true;
    }

    hit(dmg, knockback, hitX, hitY, hitAngle) {
        this.hp -= dmg;
        this.knockVx = knockback * this.kbMul;
        this.events.emit('enemy:hit', { dmg, knockback, hitX, hitY, hitAngle });
        if (this.hp <= 0) this._die(dmg, knockback, hitY);
    }

    _die(dmg, knockback, hitY) {
        const headTop = this.y - this.h * 0.68;
        const legTop  = this.y - this.h * 0.22;
        let zone = 'body';
        if (hitY !== undefined && hitY < headTop) zone = 'head';
        else if (hitY !== undefined && hitY > legTop) zone = 'legs';

        this._ragdoll = new Ragdoll(this.x, this.y, this.w, this.h, this.color, zone, knockback * this.kbMul, dmg);
        this.dead = true;
        this._corpseCreated = false;
        this.events.emit('enemy:death', { x: this.x, y: this.y, w: this.w, h: this.h, zone, dmg });
    }

    draw(ctx) {
        if (this.dead) return;
        const x = this.x, y = this.y;
        const w = this.w, h = this.h;

        // alive — walking
        const bob = Math.sin(this.walkT) * 2;
        const legOff = Math.sin(this.walkT) * 4;
        ctx.fillStyle = COL.zombieDark;
        ctx.fillRect(x - w * 0.3 + legOff, y - 5, w * 0.3, 5);
        ctx.fillRect(x + w * 0.1 - legOff, y - 5, w * 0.3, 5);

        ctx.fillStyle = this.color;
        ctx.fillRect(x - w / 2, y - h * 0.78 + bob, w, h * 0.55);
        ctx.fillStyle = COL.zombieCloth;
        ctx.fillRect(x - w / 2 + 2, y - h * 0.6 + bob, w - 4, h * 0.15);

        ctx.fillStyle = this.color;
        ctx.fillRect(x - w / 2 - 8, y - h * 0.65 + bob + Math.sin(this.walkT + 1) * 3, 8, 5);
        ctx.fillRect(x - w / 2 - 6, y - h * 0.5 + bob + Math.sin(this.walkT) * 3, 6, 5);

        const headR = w * 0.38;
        const headY = y - h * 0.78 - headR + bob;
        ctx.fillStyle = this.color;
        ctx.beginPath(); ctx.arc(x, headY, headR, 0, TAU); ctx.fill();
        ctx.fillStyle = COL.zombieEye;
        ctx.beginPath(); ctx.arc(x - 3, headY - 1, 1.5, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(x + 3, headY - 1, 1.5, 0, TAU); ctx.fill();

        if (this.hp < this.maxHp) {
            const bw = w * 1.3, bh = 2;
            ctx.fillStyle = '#1a1a1a';
            ctx.fillRect(x - bw / 2, headY - headR - 8, bw, bh);
            ctx.fillStyle = '#777';
            ctx.fillRect(x - bw / 2, headY - headR - 8, bw * clamp(this.hp / this.maxHp, 0, 1), bh);
        }
        // Slow indicator — stagger marks above head
        if (this.slowTimer > 0) {
            const alpha = clamp(this.slowTimer / MELEE_SLOW_DURATION, 0, 1) * 0.4;
            ctx.globalAlpha = alpha;
            ctx.strokeStyle = '#aaa';
            ctx.lineWidth = 1;
            const sy = headY - headR - 14;
            for (let i = 0; i < 3; i++) {
                const sx = x - 6 + i * 6 + Math.sin(this.walkT * 4 + i) * 2;
                ctx.beginPath();
                ctx.moveTo(sx - 2, sy);
                ctx.lineTo(sx, sy - 4);
                ctx.lineTo(sx + 2, sy);
                ctx.stroke();
            }
            ctx.globalAlpha = 1;
        }
    }
}

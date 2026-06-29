import { W, H, GROUND_Y, MAX_SHELLS, MAX_CORPSES, MAX_PARTICLES, COL, ZOMBIE_TYPES } from '../config.js';
import { rand, clamp } from '../utils.js';
import { input } from '../input.js';
import { Event } from './Event.js';
import { Player, Enemy, Corpse, Ragdoll } from '../entities/entities.js';
import { DebrisChunk, BloodPool, DustPuff, BloodSpray } from '../effects/effects.js';
import { HUD, Crosshair } from '../ui/ui.js';

// ═══════════════════════════════════════════════════════════
// WAVE MANAGER
// ═══════════════════════════════════════════════════════════

class WaveManager {
    constructor(events) {
        this.events = events;
        this.wave = 0;
        this.state = 'countdown';
        this.timer = 2.5;
        this.toSpawn = [];
        this.spawnTimer = 0;
    }

    update(dt, game) {
        switch (this.state) {
            case 'countdown':
                this.timer -= dt;
                if (this.timer <= 0) this._startWave();
                break;
            case 'active':
                if (this.toSpawn.length > 0) {
                    this.spawnTimer -= dt;
                    if (this.spawnTimer <= 0) {
                        const s = this.toSpawn.shift();
                        const enemy = new Enemy(s.type, s.x, s.y, this.events);
                        game.enemies.push(enemy);
                        this.spawnTimer = rand(0.8, 2.0);
                    }
                }
                if (this.toSpawn.length === 0 && game.enemies.every(e => e.dead && e._corpseCreated)) {
                    this.state = 'complete';
                    this.timer = 3.0;
                }
                break;
            case 'complete':
                this.timer -= dt;
                if (this.timer <= 0) {
                    this.wave++;
                    this.state = 'countdown';
                    this.timer = 2.5;
                    game.enemies = [];
                }
                break;
        }
    }

    _startWave() {
        this.state = 'active';
        this.wave++;
        const w = this.wave;
        const count = 3 + w * 2;
        this.toSpawn = [];
        for (let i = 0; i < count; i++) {
            const isHeavy = w >= 2 && Math.random() < Math.min(0.35, w * 0.08);
            this.toSpawn.push({
                type: isHeavy ? 'heavy' : 'normal',
                x: W + 60 + rand(0, 400),
                y: GROUND_Y,
            });
        }
        this.spawnTimer = 0.5;
    }

    drawHUD(ctx) {
        if (this.state === 'countdown') {
            const nextW = this.wave + 1;
            const a = clamp(1 - (this.timer - 1.5), 0, 1);
            ctx.globalAlpha = a;
            ctx.font = 'bold 32px "Courier New",monospace';
            ctx.textAlign = 'center';
            ctx.fillStyle = COL.hud;
            ctx.fillText(`WAVE ${nextW}`, W / 2, H / 2 - 12);
            ctx.font = '14px "Courier New",monospace';
            ctx.fillStyle = COL.hudDim;
            ctx.fillText('INCOMING', W / 2, H / 2 + 12);
            ctx.globalAlpha = 1;
        }
        if (this.state === 'complete') {
            ctx.globalAlpha = clamp(this.timer / 1.5, 0, 1);
            ctx.font = 'bold 24px "Courier New",monospace';
            ctx.textAlign = 'center';
            ctx.fillStyle = COL.hud;
            ctx.fillText('WAVE CLEAR', W / 2, H / 2);
            ctx.globalAlpha = 1;
        }
    }
}

// ═══════════════════════════════════════════════════════════
// GAME — orchestrator, not a god object
// Owns entity arrays + event bus, delegates behavior to entities
// ═══════════════════════════════════════════════════════════

export class Game {
    constructor() {
        this.canvas = document.getElementById('c');
        this.canvas.width = W;
        this.canvas.height = H;
        this.ctx = this.canvas.getContext('2d');

        // Event bus — systems communicate through this
        this.events = new Event();

        // Entity arrays
        this.player = new Player(this.events);
        this.bullets = [];
        this.enemies = [];
        this.particles = [];
        this.shells = [];
        this.corpses = [];
        this.ragdolls = [];
        this.kills = 0;
        this.waveNum = 0;

        // Systems
        this.waves = new WaveManager(this.events);
        this.hud = new HUD();
        this.crosshair = new Crosshair();

        // Camera
        this.shakeX = 0; this.shakeY = 0; this.shakeInt = 0;
        this.hitstop = 0;
        this.lastT = 0;
        this.gameOver = false;

        // Wire up events
        this._wireEvents();
    }

    // Public API used by entities/systems
    shakeAdd(v) { this.shakeInt = Math.min(this.shakeInt + v, 6); }

    _wireEvents() {
        // When enemy is hit → impact flash + debris burst + blood spray + dust
        this.events.on('enemy:hit', ({ dmg, knockback, hitX, hitY, hitAngle }) => {
            const intensity = dmg / 20;
            // Debris chunks — 渣子 spraying forward
            const chunkCount = Math.floor(3 + intensity * 1.5);
            for (let i = 0; i < chunkCount; i++) {
                this.particles.push(new DebrisChunk(hitX + rand(-3, 3), hitY + rand(-3, 3), hitAngle));
            }
            // Blood spray — directional streaks
            const sprayCount = Math.floor(2 + intensity);
            for (let i = 0; i < sprayCount; i++) {
                this.particles.push(new BloodSpray(hitX, hitY, hitAngle));
            }
            // Dust puffs — lingering cloud at impact
            for (let i = 0; i < 2; i++) {
                this.particles.push(new DustPuff(hitX, hitY));
            }
            this.shakeAdd(1.5 + intensity * 0.5);
            this.hitstop = 0.035 + intensity * 0.01;
        });

        // When enemy dies → bigger debris burst + blood pool
        this.events.on('enemy:death', ({ x, y, w, h, zone, dmg }) => {
            this.kills++;
            const intensity = dmg / 20;
            const chunkCount = zone === 'head' ? 6 : zone === 'legs' ? 3 : 4;
            for (let i = 0; i < chunkCount; i++) {
                this.particles.push(new DebrisChunk(x + rand(-8, 8), y - rand(6, h * 0.7)));
            }
            for (let i = 0; i < 3; i++) {
                this.particles.push(new BloodSpray(x + rand(-5, 5), y - h * 0.4, 0));
            }
            this.particles.push(new BloodPool(x));
            this.shakeAdd(zone === 'head' ? 4 : zone === 'legs' ? 1.5 : 2.5);
        });

        // When dead body lands → create corpse
        this.events.on('enemy:land', ({ x, w, h, color, rot }) => {
            this.corpses.push(new Corpse(x, GROUND_Y - 4, w * 1.6, h * 0.25, color, rot));
            if (this.corpses.length > MAX_CORPSES) this.corpses.splice(0, this.corpses.length - MAX_CORPSES);
        });
    }

    start() {
        input.init(this.canvas);
        requestAnimationFrame(t => this._loop(t));
    }

    _loop(t) {
        const dt = Math.min((t - this.lastT) / 1000, 0.05);
        this.lastT = t;
        if (this.hitstop > 0) {
            this.hitstop -= dt;
        } else {
            this._update(dt);
        }
        this._render();
        input.endFrame();
        requestAnimationFrame(t2 => this._loop(t2));
    }

    _update(dt) {
        this.player.update(dt, this);

        if (this.player.hp <= 0 && !this.gameOver) {
            this.gameOver = true;
            this.player.hp = 0;
        }
        if (this.gameOver) return;

        // enemies (alive + death flying)
        for (const e of this.enemies) e.update(dt, this);

        // particles
        for (const p of this.particles) p.update(dt);
        this.particles = this.particles.filter(p => !p.dead);
        if (this.particles.length > MAX_PARTICLES) this.particles.splice(0, this.particles.length - MAX_PARTICLES);

        // shells
        for (const s of this.shells) s.update(dt);
        this.shells = this.shells.filter(s => !s.dead);

        // ragdolls — physics runs until they fade out naturally
        for (const r of this.ragdolls) r.update(dt);
        this.ragdolls = this.ragdolls.filter(r => !r.dead);

        // corpses
        for (const c of this.corpses) c.update(dt);
        this.corpses = this.corpses.filter(c => !c.dead);

        // waves
        this.waves.update(dt, this);
        this.waveNum = this.waves.wave;

        // shake
        if (this.shakeInt > 0.2) {
            this.shakeX = (Math.random() - 0.5) * this.shakeInt * 2;
            this.shakeY = (Math.random() - 0.5) * this.shakeInt * 2;
            this.shakeInt *= Math.pow(0.01, dt);
        } else {
            this.shakeX = this.shakeY = this.shakeInt = 0;
        }
    }

    _render() {
        const ctx = this.ctx;
        ctx.save();
        ctx.translate(this.shakeX, this.shakeY);

        // background
        ctx.fillStyle = COL.bg;
        ctx.fillRect(-10, -10, W + 20, H + 20);
        ctx.strokeStyle = COL.grid; ctx.lineWidth = 1;
        for (let gx = 0; gx < W; gx += 48) {
            ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, GROUND_Y); ctx.stroke();
        }
        for (let gy = 48; gy < GROUND_Y; gy += 48) {
            ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
        }

        // ground
        ctx.fillStyle = COL.ground;
        ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
        ctx.strokeStyle = COL.groundLine; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(0, GROUND_Y); ctx.lineTo(W, GROUND_Y); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.012)';
        for (let gx = 0; gx < W; gx += 32) {
            for (let gy = GROUND_Y + 14; gy < H; gy += 20) {
                ctx.fillRect(gx + (gy % 40 === 0 ? 10 : 0), gy, 1.5, 1.5);
            }
        }

        // corpses → shells → ragdolls → enemies → player → particles
        for (const c of this.corpses) c.draw(ctx);
        for (const s of this.shells) s.draw(ctx);
        for (const r of this.ragdolls) r.draw(ctx);
        for (const e of this.enemies) e.draw(ctx);
        if (!this.gameOver) this.player.draw(ctx);
        for (const p of this.particles) p.draw(ctx);
        if (!this.gameOver) this.player.drawMuzzleFlashGlow(ctx);

        ctx.restore();

        // HUD (no shake)
        if (!this.gameOver) {
            this.hud.draw(ctx, this);
            this.waves.drawHUD(ctx);
            if (!input.isTouch) this.crosshair.draw(ctx);
        }
        if (this.gameOver) this._drawGameOver(ctx);
        else {
            // Hide restart button when not game over
            const btn = document.getElementById('btn-restart');
            if (btn) btn.style.display = 'none';
        }
    }

    _drawGameOver(ctx) {
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.fillRect(0, 0, W, H);
        ctx.font = 'bold 48px "Courier New",monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = COL.hud;
        ctx.fillText('YOU DIED', W / 2, H / 2 - 25);
        ctx.font = '16px "Courier New",monospace';
        ctx.fillStyle = COL.hudDim;
        ctx.fillText(`Kills: ${this.kills}   Wave: ${this.waveNum}`, W / 2, H / 2 + 12);
        if (!input.isTouch) {
            ctx.font = '13px "Courier New",monospace';
            ctx.fillStyle = '#666';
            if (Math.sin(performance.now() * 0.005) > 0) ctx.fillText('CLICK TO RESTART', W / 2, H / 2 + 45);
        }
        // Show touch restart button
        const btn = document.getElementById('btn-restart');
        if (btn) btn.style.display = input.isTouch ? 'block' : 'none';
        if (input.clicked) this._restart();
    }

    _restart() {
        input.down = false; input.clicked = false;
        this.player = new Player(this.events);
        this.bullets = []; this.enemies = [];
        this.particles = []; this.shells = [];
        this.corpses = []; this.ragdolls = [];
        this.kills = 0; this.waveNum = 0;
        this.waves = new WaveManager(this.events);
        this.shakeX = this.shakeY = this.shakeInt = 0;
        this.hitstop = 0;
        this.gameOver = false;
    }
}

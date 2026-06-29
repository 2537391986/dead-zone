import { W, H, COL } from '../config.js';
import { clamp } from '../utils.js';
import { input } from '../input.js';

// ═══════════════════════════════════════════════════════════
// HUD (ammo, HP, kills, wave info)
// ═══════════════════════════════════════════════════════════

export class HUD {
    draw(ctx, game) {
        const p = game.player;
        const w = p.weapon;

        // ammo
        ctx.font = 'bold 28px "Courier New",monospace';
        ctx.textAlign = 'right';
        if (w.cfg.type === 'melee') {
            // Melee: show cooldown instead of ammo
            ctx.fillStyle = COL.hudText;
            ctx.fillText('—', W - 50, H - 22);
            if (w.swingState !== 'idle') {
                ctx.font = '10px "Courier New",monospace';
                ctx.fillStyle = '#777';
                ctx.fillText(w.swingState.toUpperCase(), W - 50, H - 40);
            }
        } else {
            const ammoCol = w.ammo <= 3 && w.ammo > 0 ? '#888' : w.ammo === 0 ? '#555' : COL.hudText;
            ctx.fillStyle = ammoCol;
            ctx.fillText(`${w.ammo}`, W - 70, H - 22);
            ctx.font = '16px "Courier New",monospace';
            const reserveCol = w.reserveAmmo <= 0 ? '#555' : '#555';
            ctx.fillStyle = reserveCol;
            ctx.fillText(`/ ${w.reserveAmmo}`, W - 20, H - 22);
        }
        ctx.font = '10px "Courier New",monospace';
        ctx.fillStyle = '#444';
        ctx.fillText(w.cfg.name, W - 20, H - 46);

        if (w.ammo === 0 && w.reserveAmmo <= 0 && !w.reloading) {
            ctx.font = 'bold 13px "Courier New",monospace';
            ctx.textAlign = 'center';
            ctx.fillStyle = '#666';
            ctx.fillText('NO AMMO', W / 2, H - 28);
        } else if (w.ammo === 0 && !w.reloading) {
            ctx.font = 'bold 13px "Courier New",monospace';
            ctx.textAlign = 'center';
            ctx.fillStyle = COL.hud;
            const hint = input.isTouch ? '[ R ] RELOAD' : '[ R ] RELOAD';
            if (Math.sin(performance.now() * 0.008) > 0) ctx.fillText(hint, W / 2, H - 28);
        }
        if (w.reloading) {
            ctx.font = '11px "Courier New",monospace';
            ctx.textAlign = 'center';
            ctx.fillStyle = '#777';
            ctx.fillText('RELOADING', W / 2, H - 48);
            const bw = 100, bh = 3;
            ctx.fillStyle = '#222';
            ctx.fillRect(W / 2 - bw / 2, H - 40, bw, bh);
            ctx.fillStyle = '#888';
            ctx.fillRect(W / 2 - bw / 2, H - 40, bw * w.reloadPhase, bh);
        }

        // HP bar
        const hpW = 120, hpH = 6, hpX = 20, hpY = H - 26;
        ctx.fillStyle = COL.hpBarBg;
        ctx.fillRect(hpX, hpY, hpW, hpH);
        const hpRatio = clamp(p.hp / p.maxHp, 0, 1);
        ctx.fillStyle = hpRatio > 0.5 ? '#888' : hpRatio > 0.25 ? '#666' : '#444';
        ctx.fillRect(hpX, hpY, hpW * hpRatio, hpH);
        ctx.strokeStyle = '#333'; ctx.lineWidth = 1;
        ctx.strokeRect(hpX, hpY, hpW, hpH);
        ctx.font = '10px "Courier New",monospace';
        ctx.textAlign = 'left';
        ctx.fillStyle = COL.hudDim;
        ctx.fillText(`HP ${Math.max(0, Math.ceil(p.hp))}`, hpX, hpY - 4);

        // kills + wave
        ctx.font = '12px "Courier New",monospace';
        ctx.fillStyle = COL.hudDim;
        ctx.fillText(`KILLS ${game.kills}`, 20, 26);
        ctx.fillText(`WAVE ${game.waveNum}`, 20, 42);
        const alive = game.enemies.filter(e => !e.dead).length;
        if (alive > 0) {
            ctx.fillStyle = '#555';
            ctx.fillText(`REMAIN ${alive}`, 20, 58);
        }
    }
}

// ═══════════════════════════════════════════════════════════
// CROSSHAIR
// ═══════════════════════════════════════════════════════════

export class Crosshair {
    draw(ctx) {
        const mx = input.mx, my = input.my;
        ctx.strokeStyle = COL.crosshair;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(mx, my, 8, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = COL.crosshairDot;
        ctx.beginPath(); ctx.arc(mx, my, 1.5, 0, Math.PI * 2); ctx.fill();
        const g = 4, len = 6;
        ctx.beginPath();
        ctx.moveTo(mx - g - len, my); ctx.lineTo(mx - g, my);
        ctx.moveTo(mx + g, my); ctx.lineTo(mx + g + len, my);
        ctx.moveTo(mx, my - g - len); ctx.lineTo(mx, my - g);
        ctx.moveTo(mx, my + g); ctx.lineTo(mx, my + g + len);
        ctx.stroke();
    }
}

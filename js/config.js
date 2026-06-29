// ─── CANVAS ───────────────────────────────────────────────
export const W = 960, H = 540;
export const GROUND_Y = 440;
export const PLAYER_X = 130;

// ─── PHYSICS ──────────────────────────────────────────────
export const GRAVITY = 700;
export const SHELL_GRAVITY = 550;

// ─── LIMITS ───────────────────────────────────────────────
export const MAX_SHELLS = 250;
export const MAX_CORPSES = 25;
export const MAX_PARTICLES = 300;

// ─── COLORS (industrial black/white/gray) ─────────────────
export const COL = {
    bg: '#0c0c0c', ground: '#161616', groundLine: '#2a2a2a',
    grid: 'rgba(255,255,255,0.02)',
    player: '#d8d8d8', playerMid: '#999', playerDark: '#666',
    zombie: '#6a6a6a', zombieDark: '#484848', zombieCloth: '#3a3a3a',
    zombieEye: '#fff',
    blood: '#555', bloodDark: '#333',
    debris: '#888', debrisDark: '#555', debrisLight: '#aaa',
    muzzleCore: '#fff', muzzleInner: '#ddd', muzzleOuter: '#aaa',
    shell: '#999', shellDark: '#666',
    mag: '#3a3a3a', magDetail: '#555',
    bullet: '#ccc', bulletTrail: '#555',
    trailCore: '#bbb', trailSmoke: '#444',
    hud: '#fff', hudDim: '#888', hudText: '#bbb',
    crosshair: 'rgba(255,255,255,0.8)', crosshairDot: '#fff',
    hpBar: '#888', hpBarBg: '#2a2a2a',
};

// ─── ZOMBIE TYPES ─────────────────────────────────────────
export const ZOMBIE_TYPES = {
    normal: { hp: 80, speed: 48, dmg: 10, w: 22, h: 52, kbMul: 1.0, color: COL.zombie },
    heavy:  { hp: 220, speed: 32, dmg: 18, w: 32, h: 68, kbMul: 0.4, color: '#555' },
};

// ─── WEAPON EXTRAS ────────────────────────────────────────
export const WEAPON_RESERVE = {
    pistol: 48, shotgun: 24, rifle: 120, sniper: 15, melee: 0,
};
export const WEAPON_HEADSHOT_MUL = {
    pistol: 2.0, shotgun: 1.5, rifle: 2.0, sniper: 2.5, melee: 1.0,
};
export const MELEE_SLOW_DURATION = 2.5;
export const MELEE_SLOW_FACTOR = 0.3;

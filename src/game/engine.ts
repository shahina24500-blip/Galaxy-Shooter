/**
 * Galaxy Shooter - Core Canvas 2D Game Engine
 * Cyberpunk aesthetic with procedural vector graphics, particles, and boss AI
 * Structured 1-5 Enemy Waves (+20% enemy scale) -> Wave 6 Boss (100 coins)
 * 7-11 Enemy Waves -> Wave 12 Boss (100 coins)
 * 13-17 Enemy Waves -> Wave 18 Boss (100 coins)
 * 19-20 Enemy Waves -> Wave 21 Extreme Final Boss (200 coins)
 * Persistent Hangar Shop: Shield & Health upgrades up to Level 20!
 */

import { sound } from './audio';
import {
  GameState,
  Player,
  Bullet,
  Enemy,
  Boss,
  PowerUp,
  Particle,
  Shockwave,
  FloatingText,
  Star,
  NebulaCloud,
  EnemyType,
  PowerUpType,
  Asteroid,
  Difficulty
} from './types';

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private animFrameId: number | null = null;
  private lastTime: number = 0;

  // Viewport
  public width: number = 800;
  public height: number = 600;
  private dpr: number = 1;

  // State & Settings
  public state: GameState = 'loading';
  public difficulty: Difficulty = 'nightmare';
  public score: number = 0;
  public highScore: number = 0;
  public wave: number = 1;
  public enemiesDefeated: number = 0;
  public shotsFired: number = 0;
  public shotsHit: number = 0;
  public combo: number = 1;
  public comboTimer: number = 0;
  private maxCombo: number = 1;
  public grazeCount: number = 0;

  // Economy & Hangar Shop Upgrades (Persisted)
  public coins: number = 0;
  public shieldLevel: number = 1; // 1 to 20
  public healthLevel: number = 1; // 1 to 20

  // Wave Quota Progression
  public enemiesTotalForWave: number = 12;
  public enemiesSpawnedInWave: number = 0;
  public waveTransitioning: boolean = false;
  private waveTransitionTimer: number = 0;

  // Entities
  public player: Player;
  private bullets: Bullet[] = [];
  private enemies: Enemy[] = [];
  private asteroids: Asteroid[] = [];
  private powerUps: PowerUp[] = [];
  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];
  private floatingTexts: FloatingText[] = [];
  public boss: Boss | null = null;
  private stars: Star[] = [];
  private nebulae: NebulaCloud[] = [];

  // Spawners & Progression
  private enemySpawnTimer: number = 0;
  private asteroidSpawnTimer: number = 0;
  private enemyIdCounter: number = 0;
  public bossWarning: boolean = false;
  private bossWarningTimer: number = 0;
  private bossSpawnedForWave: boolean = false;

  // Screen shake & hitstop
  private screenShake: number = 0;
  private hitstopTimer: number = 0;
  private screenFlash: number = 0;
  private screenFlashColor: string = 'rgba(255, 0, 100, 0.3)';

  // Input states
  private keys: Record<string, boolean> = {};
  public isTouch: boolean = false;
  public touchHolding: boolean = false;
  private touchOffset: { x: number; y: number } = { x: 0, y: 0 };
  private touchLastPos: { x: number; y: number } = { x: 0, y: 0 };

  private hudSyncTimer: number = 0;

  // Callbacks for UI sync
  public onStateChange?: (state: GameState) => void;
  public onHudUpdate?: (data: {
    score: number;
    highScore: number;
    wave: number;
    isBossWave: boolean;
    enemiesLeftInWave: number;
    coins: number;
    hp: number;
    maxHp: number;
    shield: number;
    maxShield: number;
    bombs: number;
    weaponLevel: number;
    weaponTimer: number;
    weaponMaxTimer: number;
    combo: number;
    difficulty: Difficulty;
    shieldLevel: number;
    healthLevel: number;
    bossHp?: number;
    bossMaxHp?: number;
    bossPhase?: number;
  }) => void;
  public onBossWarning?: (active: boolean) => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not get 2D context');
    this.ctx = ctx;

    this.highScore = parseInt(localStorage.getItem('galaxy_shooter_hs') || '0', 10);
    this.reloadUpgrades();

    this.player = this.createDefaultPlayer();

    this.handleResize();
    this.initStars();
    this.bindEvents();
  }

  public reloadUpgrades() {
    this.coins = parseInt(localStorage.getItem('galaxy_shooter_coins') || '0', 10);
    this.shieldLevel = Math.max(1, Math.min(20, parseInt(localStorage.getItem('galaxy_shooter_shield_lvl') || '1', 10)));
    this.healthLevel = Math.max(1, Math.min(20, parseInt(localStorage.getItem('galaxy_shooter_health_lvl') || '1', 10)));
  }

  public static getUpgradeCost(currentLevel: number): number {
    if (currentLevel >= 20) return 0;
    // Level 1 -> 2 costs 200, each next level costs 50% more: 200 * 1.5^(level-1)
    return Math.round(200 * Math.pow(1.5, currentLevel - 1));
  }

  public buyUpgrade(type: 'shield' | 'health'): boolean {
    this.reloadUpgrades();
    const currentLevel = type === 'shield' ? this.shieldLevel : this.healthLevel;
    if (currentLevel >= 20) return false;

    const cost = GameEngine.getUpgradeCost(currentLevel);
    if (this.coins < cost) return false;

    this.coins -= cost;
    localStorage.setItem('galaxy_shooter_coins', String(this.coins));

    if (type === 'shield') {
      this.shieldLevel++;
      localStorage.setItem('galaxy_shooter_shield_lvl', String(this.shieldLevel));
    } else {
      this.healthLevel++;
      localStorage.setItem('galaxy_shooter_health_lvl', String(this.healthLevel));
    }

    sound.playCoin();
    // Refresh player stats
    const maxShield = 80 + (this.shieldLevel - 1) * 15;
    const maxHp = 80 + (this.healthLevel - 1) * 15;
    this.player.maxShield = maxShield;
    this.player.shield = maxShield;
    this.player.maxHp = maxHp;
    this.player.hp = maxHp;

    this.triggerSyncHud();
    return true;
  }

  public isBossWave(w: number = this.wave): boolean {
    return w === 6 || w === 12 || w === 18 || w >= 21;
  }

  private createDefaultPlayer(): Player {
    this.reloadUpgrades();
    const maxShield = 80 + (this.shieldLevel - 1) * 15;
    const maxHp = 80 + (this.healthLevel - 1) * 15;

    return {
      x: this.width / 2,
      y: this.height - 90,
      targetX: this.width / 2,
      targetY: this.height - 90,
      w: 38,
      h: 46,
      speed: 7.2,
      hp: maxHp,
      maxHp: maxHp,
      shield: maxShield,
      maxShield: maxShield,
      shieldRechargeDelay: 0,
      cooldown: 0,
      weaponLevel: 1,
      weaponTimer: 0,
      weaponMaxTimer: 10,
      rapidFireTimer: 0,
      bombs: 1,
      invulnerableTimer: 0,
      tilt: 0
    };
  }

  private initStars() {
    this.stars = [];
    const count = Math.min(180, Math.floor((this.width * this.height) / 4500));
    for (let i = 0; i < count; i++) {
      const layer = Math.random();
      const speed = layer < 0.6 ? 0.8 + Math.random() * 0.8 : layer < 0.9 ? 1.8 + Math.random() * 1.5 : 3.5 + Math.random() * 2.5;
      const size = layer < 0.6 ? 1 : layer < 0.9 ? 1.8 : 2.5;
      const colors = ['#ffffff', '#00f0ff', '#ff00aa', '#80d0ff'];
      this.stars.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        size,
        speed,
        brightness: 0.3 + Math.random() * 0.7,
        color: colors[Math.floor(Math.random() * colors.length)]
      });
    }

    this.nebulae = [
      { x: this.width * 0.2, y: this.height * 0.3, radius: 180, color: 'rgba(0, 180, 255, 0.04)', speed: 0.2 },
      { x: this.width * 0.75, y: this.height * 0.6, radius: 240, color: 'rgba(255, 0, 150, 0.035)', speed: 0.15 },
      { x: this.width * 0.45, y: this.height * 0.85, radius: 200, color: 'rgba(90, 0, 255, 0.04)', speed: 0.25 }
    ];
  }

  public handleResize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;

    this.canvas.width = this.width * this.dpr;
    this.canvas.height = this.height * this.dpr;
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;

    this.ctx.resetTransform?.();
    this.ctx.scale(this.dpr, this.dpr);

    if (this.player.x > this.width) this.player.x = this.width / 2;
    if (this.player.y > this.height) this.player.y = this.height - 90;
  }

  private bindEvents() {
    window.addEventListener('resize', () => {
      this.handleResize();
      this.initStars();
    });

    window.addEventListener('keydown', (e) => {
      this.keys[e.key.toLowerCase()] = true;
      this.keys[e.code] = true;

      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
      }

      if (this.state === 'playing') {
        if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
          this.togglePause();
        } else if (e.key === 'b' || e.key === 'B' || e.key === 'e' || e.key === 'E') {
          this.triggerBomb();
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.key.toLowerCase()] = false;
      this.keys[e.code] = false;
    });

    window.addEventListener('blur', () => {
      this.keys = {};
      this.touchHolding = false;
    });

    this.canvas.addEventListener('touchstart', (e) => {
      if (this.state !== 'playing') return;
      this.isTouch = true;
      this.touchHolding = true;
      const t = e.touches[0];
      const rect = this.canvas.getBoundingClientRect();
      const clientX = t.clientX - rect.left;
      const clientY = t.clientY - rect.top;

      this.touchLastPos = { x: clientX, y: clientY };
      this.touchOffset = {
        x: this.player.x - clientX,
        y: this.player.y - clientY
      };
      sound.init();
    }, { passive: false });

    this.canvas.addEventListener('touchmove', (e) => {
      if (this.state !== 'playing' || !this.touchHolding) return;
      e.preventDefault();
      const t = e.touches[0];
      const rect = this.canvas.getBoundingClientRect();
      const clientX = t.clientX - rect.left;
      const clientY = t.clientY - rect.top;

      this.touchLastPos = { x: clientX, y: clientY };
      this.player.targetX = clientX + this.touchOffset.x;
      this.player.targetY = clientY + this.touchOffset.y;
    }, { passive: false });

    const endTouch = () => {
      this.touchHolding = false;
    };
    this.canvas.addEventListener('touchend', endTouch);
    this.canvas.addEventListener('touchcancel', endTouch);
  }

  // --- Game Lifecycle ---

  public start() {
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  public destroy() {
    if (this.animFrameId !== null) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
  }

  public startNewGame() {
    sound.init();
    sound.setBossMode(false);
    this.reloadUpgrades();

    this.score = 0;
    this.wave = 1;
    this.enemiesDefeated = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.grazeCount = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.maxCombo = 1;
    this.boss = null;
    this.bossWarning = false;
    this.bossSpawnedForWave = false;

    // Reset wave quota
    this.initWaveQuota(1);

    this.bullets = [];
    this.enemies = [];
    this.asteroids = [];
    this.powerUps = [];
    this.particles = [];
    this.shockwaves = [];
    this.floatingTexts = [];

    this.player = this.createDefaultPlayer();
    this.state = 'playing';
    this.onStateChange?.('playing');
    this.onBossWarning?.(false);
    this.triggerSyncHud();

    this.spawnFloatingText(this.width / 2, this.height / 2 - 40, 'SECTOR 1: WAVE 1 INITIALIZED', '#00f0ff', 22);
  }

  private initWaveQuota(w: number) {
    this.waveTransitioning = false;
    this.waveTransitionTimer = 0;
    this.enemiesSpawnedInWave = 0;
    this.bossSpawnedForWave = false;

    if (this.isBossWave(w)) {
      this.enemiesTotalForWave = 0; // Boss only!
    } else {
      // 12 enemies on wave 1, scaling up per wave
      this.enemiesTotalForWave = 12 + ((w - 1) % 5) * 3;
    }
  }

  public togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this.onStateChange?.('paused');
    } else if (this.state === 'paused') {
      this.state = 'playing';
      this.lastTime = performance.now();
      this.onStateChange?.('playing');
    }
  }

  public triggerBomb(): boolean {
    if (this.player.bombs <= 0 || this.state !== 'playing') return false;

    this.player.bombs--;
    sound.playBomb();

    this.screenShake = 24;
    this.screenFlash = 1.0;
    this.screenFlashColor = 'rgba(0, 240, 255, 0.5)';

    this.shockwaves.push({
      x: this.player.x,
      y: this.player.y,
      radius: 20,
      maxRadius: Math.max(this.width, this.height) * 1.2,
      thickness: 20,
      color: '#00f0ff',
      alpha: 1.0,
      speed: 18
    });

    const enemyBulletCount = this.bullets.filter(b => !b.isPlayer).length;
    this.bullets = this.bullets.filter(b => b.isPlayer);
    if (enemyBulletCount > 0) {
      this.addScore(enemyBulletCount * 15);
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const en = this.enemies[i];
      en.hp -= 30;
      en.hitFlash = 12;
      this.createSparks(en.x, en.y, '#00f0ff', 8);
      if (en.hp <= 0) {
        this.destroyEnemy(en, i);
      }
    }

    for (let i = this.asteroids.length - 1; i >= 0; i--) {
      const ast = this.asteroids[i];
      ast.hp -= 35;
      if (ast.hp <= 0) {
        this.destroyAsteroid(ast, i, false);
      }
    }

    if (this.boss) {
      this.boss.hp -= 40;
      this.boss.hitFlash = 15;
      this.spawnFloatingText(this.boss.x, this.boss.y, '-40 EMP BOMB', '#00f0ff', 20);
      if (this.boss.hp <= 0) {
        this.destroyBoss();
      }
    }

    this.spawnFloatingText(this.player.x, this.player.y - 40, 'EMP DETONATED!', '#00f0ff', 20);
    this.triggerSyncHud();
    return true;
  }

  // --- Main Game Loop ---

  private loop = (time: number) => {
    this.animFrameId = requestAnimationFrame(this.loop);

    const rawDt = (time - this.lastTime) / 1000;
    this.lastTime = time;
    const dt = Math.min(rawDt, 0.05);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.render();
      return;
    }

    if (this.state === 'playing') {
      this.update(dt);
    }

    this.render();
  };

  // --- Logic Updates ---

  private update(dt: number) {
    this.updatePlayer(dt);
    this.updateBullets(dt);
    this.updateSpawners(dt);
    this.updateEnemies(dt);
    this.updateAsteroids(dt);

    if (this.boss) {
      this.updateBoss(dt);
    }

    this.updatePowerUps(dt);
    this.updateFX(dt);

    // Wave transition countdown
    if (this.waveTransitioning) {
      this.waveTransitionTimer -= dt;
      if (this.waveTransitionTimer <= 0) {
        this.advanceToNextWave();
      }
    }

    // Check if regular enemy wave is cleared
    if (!this.isBossWave() && !this.waveTransitioning) {
      if (this.enemiesSpawnedInWave >= this.enemiesTotalForWave && this.enemies.length === 0) {
        this.triggerWaveCompleted();
      }
    }

    // Combo Decay
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 1;
        this.triggerSyncHud();
      }
    }

    // Stars & Nebula
    for (const s of this.stars) {
      s.y += s.speed * (this.state === 'playing' ? 1.5 : 0.5);
      if (s.y > this.height) {
        s.y = 0;
        s.x = Math.random() * this.width;
      }
    }
    for (const neb of this.nebulae) {
      neb.y += neb.speed;
      if (neb.y - neb.radius > this.height) {
        neb.y = -neb.radius;
        neb.x = Math.random() * this.width;
      }
    }

    if (this.screenShake > 0) {
      this.screenShake = Math.max(0, this.screenShake - dt * 45);
    }
    if (this.screenFlash > 0) {
      this.screenFlash = Math.max(0, this.screenFlash - dt * 2.5);
    }

    // Throttle HUD sync for active countdown timers (weapon 10s countdown, rapid fire, etc.)
    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.08) {
      this.hudSyncTimer = 0;
      this.triggerSyncHud();
    }
  }

  private triggerWaveCompleted() {
    this.waveTransitioning = true;
    this.waveTransitionTimer = 2.4;
    sound.playPowerUp();

    this.spawnFloatingText(this.width / 2, this.height / 2 - 20, `WAVE ${this.wave} PURGED!`, '#00ffcc', 24);
  }

  public advanceToNextWave() {
    this.wave++;
    this.initWaveQuota(this.wave);

    if (this.isBossWave(this.wave)) {
      // Trigger Epic Boss Encounter
      this.triggerBossWarning();
    } else {
      // Scale player weapon based on wave progression:
      // Wave 2: 3x Triple Lasers for exactly 10 seconds, then reverts to 1x
      // Wave 4: Quad Cannons for 10 seconds
      if (this.wave === 2) {
        this.player.weaponLevel = 2; // 3x Triple Lasers
        this.player.weaponTimer = 10.0; // 10 seconds duration
        this.player.weaponMaxTimer = 10.0;
        this.spawnFloatingText(this.player.x, this.player.y - 35, '3X TRIPLE FIRE ENGAGED (10s)!', '#ffff00', 16);
      } else if (this.wave === 4) {
        this.player.weaponLevel = 3;
        this.player.weaponTimer = 10.0;
        this.player.weaponMaxTimer = 10.0;
        this.spawnFloatingText(this.player.x, this.player.y - 35, 'QUAD CANNONS ENGAGED (10s)!', '#ffff00', 16);
      } else if (this.wave === 5) {
        this.player.rapidFireTimer = 10.0;
        this.spawnFloatingText(this.player.x, this.player.y - 35, 'OVERCLOCK ENGAGED (10s)', '#ff00aa', 16);
      }

      const threatScale = (this.wave - 1) * 20;
      this.spawnFloatingText(this.width / 2, this.height / 2 - 20, `WAVE ${this.wave} (ENEMY THREAT +${threatScale}%)`, '#ffaa00', 20);
    }

    this.triggerSyncHud();
  }

  private updatePlayer(dt: number) {
    const p = this.player;

    let dx = 0;
    let dy = 0;
    if (this.keys['arrowleft'] || this.keys['a']) dx -= 1;
    if (this.keys['arrowright'] || this.keys['d']) dx += 1;
    if (this.keys['arrowup'] || this.keys['w']) dy -= 1;
    if (this.keys['arrowdown'] || this.keys['s']) dy += 1;

    if (dx !== 0 && dy !== 0) {
      const len = Math.SQRT2;
      dx /= len;
      dy /= len;
    }

    if (dx !== 0 || dy !== 0) {
      p.x += dx * p.speed;
      p.y += dy * p.speed;
      p.tilt = dx * 0.35;
    } else if (this.isTouch && this.touchHolding) {
      const tdx = p.targetX - p.x;
      const tdy = p.targetY - p.y;
      p.x += tdx * 0.22;
      p.y += tdy * 0.22;
      p.tilt = Math.max(-0.4, Math.min(0.4, tdx * 0.05));
    } else {
      p.tilt *= 0.8;
    }

    p.x = Math.max(p.w / 2 + 8, Math.min(this.width - p.w / 2 - 8, p.x));
    p.y = Math.max(p.h / 2 + 20, Math.min(this.height - p.h / 2 - 10, p.y));

    if (Math.random() < 0.85) {
      this.particles.push({
        x: p.x + (Math.random() - 0.5) * 8,
        y: p.y + p.h / 2 - 2,
        vx: (Math.random() - 0.5) * 1.5,
        vy: 3 + Math.random() * 4,
        size: 3 + Math.random() * 3,
        alpha: 0.9,
        color: Math.random() < 0.6 ? '#00f0ff' : '#ff00aa',
        decay: 0.04
      });
    }

    if (p.invulnerableTimer > 0) p.invulnerableTimer -= dt;
    if (p.rapidFireTimer > 0) {
      p.rapidFireTimer -= dt;
      if (p.rapidFireTimer <= 0) {
        p.rapidFireTimer = 0;
        this.spawnFloatingText(p.x, p.y - 30, 'RAPID FIRE EXPIRED', '#ffaa00', 13);
      }
    }

    // 10s Weapon Upgrade timer countdown (e.g. 1x -> 3x reverting after 10s)
    if (p.weaponTimer > 0) {
      p.weaponTimer -= dt;
      if (p.weaponTimer <= 0) {
        p.weaponTimer = 0;
        p.weaponLevel = 1; // Reverts back to 1x twin lasers
        this.spawnFloatingText(p.x, p.y - 30, '3X FIRE EXPIRED: REVERTED TO 1X', '#ffaa00', 14);
        sound.playShieldHit();
        this.triggerSyncHud();
      }
    }

    // Shield passive recharge: 5.5s delay
    if (p.shieldRechargeDelay > 0) {
      p.shieldRechargeDelay -= dt;
    } else if (p.shield < p.maxShield) {
      p.shield = Math.min(p.maxShield, p.shield + dt * 8);
      this.triggerSyncHud();
    }

    const fireInterval = p.rapidFireTimer > 0 ? 0.09 : 0.16;
    p.cooldown -= dt;
    const wantsToShoot = this.keys[' '] || this.keys['space'] || this.touchHolding || true;
    if (wantsToShoot && p.cooldown <= 0) {
      this.firePlayerLasers();
      p.cooldown = fireInterval;
    }
  }

  private firePlayerLasers() {
    const p = this.player;
    this.shotsFired++;
    const isRapid = p.rapidFireTimer > 0;
    const bulletSpeed = isRapid ? 18 : 15;
    const baseDamage = isRapid ? 9 : 11;
    const glow = isRapid ? '#ff00aa' : '#00f0ff';
    const mainColor = '#ffffff';

    if (p.weaponLevel === 1) {
      this.bullets.push(
        { x: p.x - 10, y: p.y - 18, vx: 0, vy: -bulletSpeed, w: 4, h: 18, damage: baseDamage, isPlayer: true, color: mainColor, glowColor: glow },
        { x: p.x + 10, y: p.y - 18, vx: 0, vy: -bulletSpeed, w: 4, h: 18, damage: baseDamage, isPlayer: true, color: mainColor, glowColor: glow }
      );
      sound.playLaser(isRapid ? 'rapid' : 'normal');
    } else if (p.weaponLevel === 2) {
      this.bullets.push(
        { x: p.x, y: p.y - 20, vx: 0, vy: -bulletSpeed, w: 5, h: 20, damage: baseDamage + 2, isPlayer: true, color: mainColor, glowColor: glow },
        { x: p.x - 14, y: p.y - 16, vx: -2.2, vy: -bulletSpeed * 0.95, w: 4, h: 16, damage: baseDamage, isPlayer: true, color: mainColor, glowColor: glow },
        { x: p.x + 14, y: p.y - 16, vx: 2.2, vy: -bulletSpeed * 0.95, w: 4, h: 16, damage: baseDamage, isPlayer: true, color: mainColor, glowColor: glow }
      );
      sound.playLaser(isRapid ? 'rapid' : 'spread');
    } else if (p.weaponLevel === 3) {
      this.bullets.push(
        { x: p.x - 7, y: p.y - 20, vx: -0.6, vy: -bulletSpeed, w: 4, h: 20, damage: baseDamage + 1, isPlayer: true, color: mainColor, glowColor: glow },
        { x: p.x + 7, y: p.y - 20, vx: 0.6, vy: -bulletSpeed, w: 4, h: 20, damage: baseDamage + 1, isPlayer: true, color: mainColor, glowColor: glow },
        { x: p.x - 18, y: p.y - 14, vx: -3.2, vy: -bulletSpeed * 0.9, w: 4, h: 16, damage: baseDamage, isPlayer: true, color: mainColor, glowColor: glow },
        { x: p.x + 18, y: p.y - 14, vx: 3.2, vy: -bulletSpeed * 0.9, w: 4, h: 16, damage: baseDamage, isPlayer: true, color: mainColor, glowColor: glow }
      );
      sound.playLaser(isRapid ? 'rapid' : 'spread');
    } else {
      this.bullets.push(
        { x: p.x, y: p.y - 22, vx: 0, vy: -bulletSpeed * 1.1, w: 7, h: 26, damage: baseDamage + 6, isPlayer: true, color: '#ffff00', glowColor: '#ffaa00', penetrating: true },
        { x: p.x - 12, y: p.y - 18, vx: -1.8, vy: -bulletSpeed, w: 4, h: 18, damage: baseDamage + 2, isPlayer: true, color: mainColor, glowColor: glow },
        { x: p.x + 12, y: p.y - 18, vx: 1.8, vy: -bulletSpeed, w: 4, h: 18, damage: baseDamage + 2, isPlayer: true, color: mainColor, glowColor: glow },
        { x: p.x - 22, y: p.y - 14, vx: -4.0, vy: -bulletSpeed * 0.9, w: 4, h: 16, damage: baseDamage, isPlayer: true, color: mainColor, glowColor: glow },
        { x: p.x + 22, y: p.y - 14, vx: 4.0, vy: -bulletSpeed * 0.9, w: 4, h: 16, damage: baseDamage, isPlayer: true, color: mainColor, glowColor: glow }
      );
      sound.playLaser('heavy');
    }
  }

  private updateBullets(dt: number) {
    const p = this.player;

    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];

      if (!b.isPlayer && b.homing) {
        const targetAngle = Math.atan2(p.y - b.y, p.x - b.x);
        const currentAngle = Math.atan2(b.vy, b.vx);
        let diff = targetAngle - currentAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const turn = Math.max(-0.045, Math.min(0.045, diff));
        const newAngle = currentAngle + turn;
        const spd = Math.hypot(b.vx, b.vy);
        b.vx = Math.cos(newAngle) * spd;
        b.vy = Math.sin(newAngle) * spd;

        if (Math.random() < 0.6) {
          this.particles.push({
            x: b.x,
            y: b.y,
            vx: (Math.random() - 0.5) * 1.5,
            vy: (Math.random() - 0.5) * 1.5,
            size: 3,
            alpha: 0.8,
            color: '#ff5500',
            decay: 0.05
          });
        }
      }

      b.x += b.vx;
      b.y += b.vy;

      if (b.y < -50 || b.y > this.height + 50 || b.x < -40 || b.x > this.width + 40) {
        this.bullets.splice(i, 1);
        continue;
      }

      if (b.isPlayer) {
        let bulletConsumed = false;

        for (let j = this.enemies.length - 1; j >= 0; j--) {
          const en = this.enemies[j];
          if (
            Math.abs(b.x - en.x) < (b.w + en.w) / 2 &&
            Math.abs(b.y - en.y) < (b.h + en.h) / 2
          ) {
            this.shotsHit++;
            en.hp -= b.damage;
            en.hitFlash = 6;
            this.createSparks(b.x, b.y, b.glowColor, 4);

            if (!b.penetrating) bulletConsumed = true;
            if (en.hp <= 0) this.destroyEnemy(en, j);
            break;
          }
        }

        if (!bulletConsumed) {
          for (let k = this.asteroids.length - 1; k >= 0; k--) {
            const ast = this.asteroids[k];
            if (Math.hypot(b.x - ast.x, b.y - ast.y) < ast.radius + b.w / 2) {
              this.shotsHit++;
              ast.hp -= b.damage;
              ast.hitFlash = 4;
              this.createSparks(b.x, b.y, '#ffaa00', 4);
              if (!b.penetrating) bulletConsumed = true;
              if (ast.hp <= 0) {
                this.destroyAsteroid(ast, k, true);
              }
              break;
            }
          }
        }

        if (!bulletConsumed && this.boss) {
          const boss = this.boss;
          if (
            Math.abs(b.x - boss.x) < (boss.w / 2 + 10) &&
            Math.abs(b.y - boss.y) < (boss.h / 2 + 10)
          ) {
            this.shotsHit++;
            boss.hp -= b.damage;
            boss.hitFlash = 5;
            this.createSparks(b.x, b.y, '#ffaa00', 5);

            if (!b.penetrating) bulletConsumed = true;
            if (boss.hp <= 0) this.destroyBoss();
          }
        }

        if (bulletConsumed) {
          this.bullets.splice(i, 1);
          continue;
        }
      } else {
        const dist = Math.hypot(b.x - p.x, b.y - p.y);

        if (dist > p.w / 2 + 2 && dist < p.w / 2 + 22 && !b.homing) {
          this.grazeCount++;
          this.addScore(30);
          this.comboTimer = Math.max(this.comboTimer, 2.0);
          if (Math.random() < 0.3) {
            this.createSparks(b.x, b.y, '#00f0ff', 2);
            this.spawnFloatingText(b.x, b.y, '+GRAZE', '#00f0ff', 11);
          }
        }

        if (p.invulnerableTimer <= 0 && dist < p.w / 2 + 2) {
          this.bullets.splice(i, 1);
          this.damagePlayer(b.damage);
          continue;
        }
      }
    }
  }

  private updateSpawners(dt: number) {
    if (this.boss || this.waveTransitioning) return;

    if (this.isBossWave()) {
      if (!this.bossSpawnedForWave) {
        this.triggerBossWarning();
      }
      return;
    }

    // Only spawn up to wave quota
    if (this.enemiesSpawnedInWave >= this.enemiesTotalForWave) {
      return; // Wait for remaining enemies to be defeated
    }

    this.enemySpawnTimer += dt;
    const spawnRate = Math.max(0.45, 1.2 - ((this.wave - 1) % 6) * 0.12);

    if (this.enemySpawnTimer >= spawnRate) {
      this.enemySpawnTimer = 0;
      this.spawnRandomEnemy();

      // Chance for synchronized pair on later wave stages
      if (this.wave >= 3 && Math.random() < 0.35 && this.enemiesSpawnedInWave < this.enemiesTotalForWave) {
        setTimeout(() => this.spawnRandomEnemy(), 180);
      }
    }

    this.asteroidSpawnTimer += dt;
    if (this.asteroidSpawnTimer >= 4.0) {
      this.asteroidSpawnTimer = 0;
      this.spawnAsteroid();
    }
  }

  private triggerBossWarning() {
    this.bossSpawnedForWave = true;
    this.bossWarning = true;
    this.bossWarningTimer = 3.2;
    this.onBossWarning?.(true);
    sound.playBossWarning();
    this.screenFlash = 1.0;
    this.screenFlashColor = 'rgba(255, 0, 50, 0.45)';
    this.screenShake = 18;
  }

  private initBoss() {
    this.bossWarning = false;
    this.onBossWarning?.(false);
    sound.setBossMode(true);

    const isFinalOmega = this.wave >= 21;
    let maxHp = 700;
    if (this.wave === 6) maxHp = 700;
    else if (this.wave === 12) maxHp = 1300;
    else if (this.wave === 18) maxHp = 2200;
    else if (isFinalOmega) maxHp = 4000; // Brutal final boss!

    this.boss = {
      x: this.width / 2,
      y: -140,
      targetX: this.width / 2,
      targetY: 130,
      vx: 0,
      vy: 0,
      w: Math.min(260, this.width * 0.72),
      h: isFinalOmega ? 110 : 96,
      hp: maxHp,
      maxHp: maxHp,
      phase: 1,
      dir: 1,
      shootTimer: 0,
      specialTimer: 0,
      laserCharging: false,
      laserFiring: false,
      laserTimer: 0,
      laserAngle: Math.PI / 2,
      hitFlash: 0,
      wingAngle: 0
    };

    this.triggerSyncHud();
    const bossTitle = isFinalOmega
      ? '⚠️ OMEGA MOTHER-SHIP: ULTIMATE COMBAT ⚠️'
      : `SECTOR ${Math.ceil(this.wave / 6)} DREADNOUGHT BOSS`;
    this.spawnFloatingText(this.width / 2, 160, bossTitle, '#ff0055', 22);
  }

  private spawnRandomEnemy() {
    if (this.enemiesSpawnedInWave >= this.enemiesTotalForWave) return;
    this.enemiesSpawnedInWave++;
    this.enemyIdCounter++;

    // Enemy upgrade scaling (+20% stat increase per wave over Wave 1)
    const enemyScale = 1.0 + (this.wave - 1) * 0.20;

    const roll = Math.random();
    let type: EnemyType = 'drone';

    if (this.wave >= 4 && roll < 0.22) {
      type = 'cruiser';
    } else if (this.wave >= 3 && roll < 0.44) {
      type = 'sniper';
    } else if (this.wave >= 2 && roll < 0.68) {
      type = 'scout';
    } else if (this.wave >= 2 && roll < 0.85) {
      type = 'kamikaze';
    } else {
      type = 'drone';
    }

    const margin = 50;
    const x = margin + Math.random() * (this.width - margin * 2);
    const y = -40;

    let baseHp = 18;
    let w = 32;
    let h = 32;
    let speed = 2.8;
    let color = '#ff0055';
    let points = 30;
    let shootInterval = 1.1;

    if (type === 'scout') {
      baseHp = 28;
      w = 36;
      h = 36;
      speed = 3.6;
      color = '#00f0ff';
      points = 60;
      shootInterval = 0.95;
    } else if (type === 'cruiser') {
      baseHp = 80;
      w = 56;
      h = 52;
      speed = 1.5;
      color = '#ffaa00';
      points = 150;
      shootInterval = 1.4;
    } else if (type === 'kamikaze') {
      baseHp = 22;
      w = 30;
      h = 30;
      speed = 4.8;
      color = '#ff00ff';
      points = 50;
      shootInterval = 999;
    } else if (type === 'sniper') {
      baseHp = 35;
      w = 40;
      h = 38;
      speed = 1.8;
      color = '#ff0033';
      points = 90;
      shootInterval = 1.8;
    }

    const finalHp = Math.round(baseHp * enemyScale);
    const finalSpeed = speed * Math.min(1.6, 1.0 + (this.wave - 1) * 0.08);

    this.enemies.push({
      id: this.enemyIdCounter,
      type,
      x,
      y,
      vx: (Math.random() - 0.5) * 2,
      vy: finalSpeed,
      w,
      h,
      hp: finalHp,
      maxHp: finalHp,
      shootCooldown: Math.random() * 0.6 + 0.2,
      shootInterval: Math.max(0.6, shootInterval / (1 + (this.wave - 1) * 0.08)),
      color,
      points,
      phase: Math.random() * Math.PI * 2,
      hitFlash: 0
    });

    this.triggerSyncHud();
  }

  private updateEnemies(dt: number) {
    const p = this.player;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const en = this.enemies[i];
      en.phase += dt * 3.5;
      if (en.hitFlash > 0) en.hitFlash -= 1;

      if (en.type === 'scout') {
        en.x += Math.sin(en.phase) * 4.4;
        en.y += en.vy;
      } else if (en.type === 'kamikaze') {
        const dx = p.x - en.x;
        const dy = p.y - en.y;
        const dist = Math.hypot(dx, dy) || 1;
        en.x += (dx / dist) * en.vy * 0.9;
        en.y += (dy / dist) * en.vy * 0.9;
      } else if (en.type === 'sniper') {
        if (en.y < 120) en.y += en.vy;
        en.x += Math.sin(en.phase * 0.6) * 2.5;
      } else {
        en.x += en.vx;
        en.y += en.vy;
      }

      if (en.x < en.w / 2 || en.x > this.width - en.w / 2) {
        en.vx *= -1;
      }

      en.shootCooldown -= dt;
      if (en.shootCooldown <= 0 && en.y > 10 && en.y < this.height - 80) {
        en.shootCooldown = en.shootInterval;
        this.fireEnemyLasers(en);
      }

      if (p.invulnerableTimer <= 0) {
        const crashDist = Math.hypot(en.x - p.x, en.y - p.y);
        if (crashDist < (en.w + p.w) / 2.3) {
          this.createSparks(en.x, en.y, '#ffaa00', 16);
          this.destroyEnemy(en, i);
          this.damagePlayer(35);
          continue;
        }
      }

      if (en.y > this.height + 60) {
        this.enemies.splice(i, 1);
        this.triggerSyncHud();
      }
    }

    if (this.bossWarning) {
      this.bossWarningTimer -= dt;
      if (this.bossWarningTimer <= 0) {
        this.initBoss();
      }
    }
  }

  private fireEnemyLasers(en: Enemy) {
    sound.playEnemyLaser();
    const p = this.player;

    if (en.type === 'cruiser') {
      for (let angle of [-0.5, -0.25, 0, 0.25, 0.5]) {
        this.bullets.push({
          x: en.x,
          y: en.y + en.h / 2,
          vx: Math.sin(angle) * 5.8,
          vy: Math.cos(angle) * 5.8,
          w: 5,
          h: 12,
          damage: 16,
          isPlayer: false,
          color: '#ffaa00',
          glowColor: '#ff5500'
        });
      }
      if (this.wave >= 4) {
        this.bullets.push({
          x: en.x,
          y: en.y + en.h / 2,
          vx: 0,
          vy: 3.5,
          w: 8,
          h: 18,
          damage: 24,
          isPlayer: false,
          color: '#ff0033',
          glowColor: '#ff0055',
          homing: true
        });
      }
    } else if (en.type === 'sniper') {
      const angle = Math.atan2(p.y - en.y, p.x - en.x);
      const spd = 12.0;
      this.bullets.push({
        x: en.x,
        y: en.y + en.h / 2,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        w: 6,
        h: 22,
        damage: 26,
        isPlayer: false,
        color: '#ff0033',
        glowColor: '#ff0000'
      });
      this.screenShake = 6;
    } else if (en.type === 'scout') {
      const angle = Math.atan2(p.y - en.y, p.x - en.x);
      const spd = 7.5;
      this.bullets.push(
        { x: en.x - 8, y: en.y + 12, vx: Math.cos(angle) * spd, vy: Math.sin(angle) * spd, w: 4, h: 14, damage: 14, isPlayer: false, color: '#00f0ff', glowColor: '#0088ff' },
        { x: en.x + 8, y: en.y + 12, vx: Math.cos(angle) * spd, vy: Math.sin(angle) * spd, w: 4, h: 14, damage: 14, isPlayer: false, color: '#00f0ff', glowColor: '#0088ff' }
      );
    } else {
      const angle = Math.atan2(p.y - en.y, p.x - en.x);
      const spd = 6.2;
      this.bullets.push({
        x: en.x,
        y: en.y + 14,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        w: 4,
        h: 12,
        damage: 14,
        isPlayer: false,
        color: '#ff0055',
        glowColor: '#ff00aa'
      });
    }
  }

  private spawnAsteroid(parent?: Asteroid) {
    this.enemyIdCounter++;
    const isFragment = !!parent;
    const radius = isFragment ? parent.radius * 0.55 : 24 + Math.random() * 22;
    const x = isFragment ? parent.x + (Math.random() - 0.5) * 20 : 40 + Math.random() * (this.width - 80);
    const y = isFragment ? parent.y : -radius - 10;
    const speed = isFragment ? 4.0 + Math.random() * 2 : 2.2 + Math.random() * 2.2;
    const angle = isFragment ? Math.random() * Math.PI * 2 : Math.PI / 2 + (Math.random() - 0.5) * 0.8;

    const numVerts = 8;
    const vertices: { x: number; y: number }[] = [];
    for (let i = 0; i < numVerts; i++) {
      const vAngle = (i / numVerts) * Math.PI * 2;
      const r = radius * (0.75 + Math.random() * 0.5);
      vertices.push({
        x: Math.cos(vAngle) * r,
        y: Math.sin(vAngle) * r
      });
    }

    this.asteroids.push({
      id: this.enemyIdCounter,
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius,
      hp: isFragment ? 15 : 40,
      points: isFragment ? 25 : 60,
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.08,
      vertices,
      hitFlash: 0
    });
  }

  private updateAsteroids(dt: number) {
    const p = this.player;

    for (let i = this.asteroids.length - 1; i >= 0; i--) {
      const ast = this.asteroids[i];
      ast.x += ast.vx;
      ast.y += ast.vy;
      ast.rotation += ast.rotSpeed;
      if (ast.hitFlash > 0) ast.hitFlash -= 1;

      if (p.invulnerableTimer <= 0) {
        if (Math.hypot(ast.x - p.x, ast.y - p.y) < ast.radius + p.w / 2.2) {
          this.createSparks(ast.x, ast.y, '#ffaa00', 16);
          this.destroyAsteroid(ast, i, false);
          this.damagePlayer(35);
          continue;
        }
      }

      if (ast.y > this.height + ast.radius + 20 || ast.x < -ast.radius - 20 || ast.x > this.width + ast.radius + 20) {
        this.asteroids.splice(i, 1);
      }
    }
  }

  private destroyAsteroid(ast: Asteroid, index: number, shotByPlayer: boolean) {
    this.asteroids.splice(index, 1);
    sound.playExplosion('small');
    this.createSparks(ast.x, ast.y, '#ffaa00', 16);

    if (shotByPlayer) {
      this.addScore(ast.points * this.combo);
      this.spawnFloatingText(ast.x, ast.y, `+${ast.points}`, '#ffaa00', 13);
      if (ast.radius > 26) {
        this.spawnAsteroid(ast);
        this.spawnAsteroid(ast);
      }
    }
  }

  private updateBoss(dt: number) {
    const boss = this.boss!;
    const p = this.player;
    if (boss.hitFlash > 0) boss.hitFlash -= 1;

    if (boss.y < boss.targetY) {
      boss.y += (boss.targetY - boss.y) * 0.05 + 0.8;
    }

    boss.wingAngle = Math.sin(performance.now() * 0.003) * 0.15;

    boss.x += boss.dir * (this.wave >= 21 ? 3.6 : 3.0);
    if (boss.x < boss.w / 2 + 20) {
      boss.dir = 1;
    } else if (boss.x > this.width - boss.w / 2 - 20) {
      boss.dir = -1;
    }

    if (boss.hp < boss.maxHp * 0.5 && boss.phase === 1) {
      boss.phase = 2;
      this.screenFlash = 1.0;
      this.screenFlashColor = 'rgba(255, 0, 50, 0.55)';
      this.screenShake = 20;
      sound.playBossWarning();
      this.spawnFloatingText(boss.x, boss.y, 'OVERDRIVE ENGAGED!', '#ff0055', 22);

      [-70, 70].forEach((offset) => {
        this.enemyIdCounter++;
        this.enemies.push({
          id: this.enemyIdCounter,
          type: 'drone',
          x: boss.x + offset,
          y: boss.y + 40,
          vx: offset > 0 ? 1.5 : -1.5,
          vy: 2.5,
          w: 30,
          h: 30,
          hp: 25,
          maxHp: 25,
          shootCooldown: 0.5,
          shootInterval: 1.0,
          color: '#ff0055',
          points: 40,
          phase: 0,
          hitFlash: 0
        });
      });
    }

    boss.shootTimer += dt;
    const shootThreshold = boss.phase === 2 ? 0.45 : 0.75;
    if (boss.shootTimer >= shootThreshold) {
      boss.shootTimer = 0;
      sound.playEnemyLaser();

      if (boss.phase === 1) {
        for (let angle of [-0.45, -0.22, 0, 0.22, 0.45]) {
          this.bullets.push({
            x: boss.x,
            y: boss.y + 40,
            vx: Math.sin(angle) * 6.5,
            vy: Math.cos(angle) * 6.5,
            w: 5,
            h: 14,
            damage: 16,
            isPlayer: false,
            color: '#ffaa00',
            glowColor: '#ff5500'
          });
        }
      } else {
        // Spiral Bullet Hell Barrage
        const baseAngle = (performance.now() * 0.005) % (Math.PI * 2);
        const count = this.wave >= 21 ? 6 : 4;
        for (let i = 0; i < count; i++) {
          const a = baseAngle + (i * Math.PI * 2) / count;
          this.bullets.push({
            x: boss.x,
            y: boss.y + 35,
            vx: Math.cos(a) * 6.5,
            vy: Math.sin(a) * 6.5,
            w: 6,
            h: 14,
            damage: 18,
            isPlayer: false,
            color: '#ff0055',
            glowColor: '#ff00aa'
          });
        }

        if (Math.random() < 0.3) {
          this.bullets.push({
            x: boss.x - 40,
            y: boss.y + 35,
            vx: -2,
            vy: 4.5,
            w: 8,
            h: 18,
            damage: 25,
            isPlayer: false,
            color: '#ff0033',
            glowColor: '#ff0000',
            homing: true
          });
          this.bullets.push({
            x: boss.x + 40,
            y: boss.y + 35,
            vx: 2,
            vy: 4.5,
            w: 8,
            h: 18,
            damage: 25,
            isPlayer: false,
            color: '#ff0033',
            glowColor: '#ff0000',
            homing: true
          });
        }
      }
    }

    if (boss.phase === 2) {
      boss.specialTimer += dt;
      if (boss.specialTimer >= 3.6 && !boss.laserCharging && !boss.laserFiring) {
        boss.laserCharging = true;
        boss.laserTimer = 0.8;
        sound.playBossWarning();
      }

      if (boss.laserCharging) {
        boss.laserTimer -= dt;
        if (boss.laserTimer <= 0) {
          boss.laserCharging = false;
          boss.laserFiring = true;
          boss.laserTimer = 2.2;
          this.screenShake = 16;
        }
      }

      if (boss.laserFiring) {
        boss.laserTimer -= dt;
        const targetAngle = Math.atan2(p.y - boss.y, p.x - boss.x);
        boss.laserAngle += (targetAngle - boss.laserAngle) * 0.055;

        const angleDiff = Math.abs(targetAngle - boss.laserAngle);
        if (angleDiff < 0.2 && p.invulnerableTimer <= 0) {
          this.damagePlayer(dt * 85);
        }

        if (boss.laserTimer <= 0) {
          boss.laserFiring = false;
          boss.specialTimer = 0;
        }
      }
    }

    this.triggerSyncHud();
  }

  private destroyEnemy(en: Enemy, index: number) {
    this.enemiesDefeated++;
    this.enemies.splice(index, 1);

    this.comboTimer = 2.8;
    this.combo = Math.min(5, this.combo + 1);
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;

    const earned = en.points * this.combo;
    this.addScore(earned);

    sound.playExplosion(en.type === 'cruiser' ? 'medium' : 'small');
    this.createSparks(en.x, en.y, en.color, en.type === 'cruiser' ? 24 : 14);

    this.spawnFloatingText(en.x, en.y, `+${earned}`, this.combo > 1 ? '#00f0ff' : '#ffffff', 14);

    // Drops weapon overclocks/bombs ONLY — NO Shield or Health drops!
    const dropRate = en.type === 'cruiser' ? 0.45 : en.type === 'sniper' ? 0.25 : 0.08;
    if (Math.random() < dropRate) {
      this.spawnPowerUp(en.x, en.y);
    }

    this.triggerSyncHud();
  }

  private destroyBoss() {
    sound.playExplosion('boss');
    sound.setBossMode(false);
    this.screenShake = 35;
    this.screenFlash = 1.0;
    this.screenFlashColor = 'rgba(255, 200, 0, 0.7)';

    for (let i = 0; i < 80; i++) {
      this.particles.push({
        x: this.boss!.x + (Math.random() - 0.5) * this.boss!.w,
        y: this.boss!.y + (Math.random() - 0.5) * this.boss!.h,
        vx: (Math.random() - 0.5) * 18,
        vy: (Math.random() - 0.5) * 18,
        size: 4 + Math.random() * 6,
        alpha: 1.0,
        color: ['#ffaa00', '#ff0055', '#00f0ff', '#ffffff'][Math.floor(Math.random() * 4)],
        decay: 0.015,
        glow: true
      });
    }

    this.shockwaves.push({
      x: this.boss!.x,
      y: this.boss!.y,
      radius: 10,
      maxRadius: Math.max(this.width, this.height),
      thickness: 26,
      color: '#ffaa00',
      alpha: 1.0,
      speed: 20
    });

    // Reward Coins based on Wave
    // Wave 6, 12, 18 -> 100 Coins
    // Wave 21 (Final Omega Boss) -> 200 Coins!
    const isWave21 = this.wave >= 21;
    const coinReward = isWave21 ? 200 : 100;

    this.coins += coinReward;
    localStorage.setItem('galaxy_shooter_coins', String(this.coins));
    sound.playCoin();

    const bossReward = (isWave21 ? 5000 : 2500) * this.combo;
    this.addScore(bossReward);

    this.spawnFloatingText(this.boss!.x, this.boss!.y - 20, `BOSS PURGED! +${bossReward}`, '#ffaa00', 26);
    this.spawnFloatingText(this.boss!.x, this.boss!.y + 20, `+${coinReward} BOUNTY COINS!`, '#ffd700', 24);

    // Drop tactical bomb & multi-shot — strictly NO shield drops!
    this.spawnPowerUp(this.boss!.x - 30, this.boss!.y, 'multishot');
    this.spawnPowerUp(this.boss!.x + 30, this.boss!.y, 'bomb');

    this.boss = null;
    this.bossSpawnedForWave = false;

    if (isWave21) {
      // Victory screen for completing the ultimate challenge!
      setTimeout(() => {
        this.state = 'victory';
        this.onStateChange?.('victory');
        this.triggerSyncHud();
      }, 2500);
    } else {
      setTimeout(() => {
        if (this.state === 'playing') {
          this.advanceToNextWave();
        }
      }, 2400);
    }
  }

  private damagePlayer(amount: number) {
    const p = this.player;
    p.shieldRechargeDelay = 5.5;

    this.screenShake = 14;
    this.hitstopTimer = 0.04;

    if (p.shield > 0) {
      sound.playShieldHit();
      p.shield -= amount;
      this.createSparks(p.x, p.y, '#00f0ff', 12);
      if (p.shield < 0) {
        p.hp += p.shield;
        p.shield = 0;
      }
    } else {
      sound.playPlayerHit();
      p.hp -= amount;
      this.screenFlash = 0.85;
      this.screenFlashColor = 'rgba(255, 0, 50, 0.5)';
      this.createSparks(p.x, p.y, '#ff0055', 20);
    }

    if (p.hp <= 0) {
      p.hp = 0;
      this.gameOver();
    }

    this.triggerSyncHud();
  }

  // Strictly NO shield or health drops!
  private spawnPowerUp(x: number, y: number, forcedType?: PowerUpType) {
    const types: PowerUpType[] = ['multishot', 'rapid', 'bomb', 'overcharge'];
    const type = forcedType || types[Math.floor(Math.random() * types.length)];

    this.powerUps.push({
      x,
      y,
      vy: 2.2,
      type,
      w: 28,
      h: 28,
      duration: 10.0,
      rotation: 0
    });
  }

  private updatePowerUps(dt: number) {
    const p = this.player;

    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      const pw = this.powerUps[i];
      pw.rotation += dt * 3;
      pw.duration -= dt;

      const dx = p.x - pw.x;
      const dy = p.y - pw.y;
      const dist = Math.hypot(dx, dy);

      if (dist < 110) {
        pw.x += (dx / dist) * 5.5;
        pw.y += (dy / dist) * 5.5;
      } else {
        pw.y += pw.vy;
      }

      if (dist < p.w / 2 + pw.w / 2) {
        this.collectPowerUp(pw);
        this.powerUps.splice(i, 1);
        continue;
      }

      if (pw.y > this.height + 40 || pw.duration <= 0) {
        this.powerUps.splice(i, 1);
      }
    }
  }

  private collectPowerUp(pw: PowerUp) {
    sound.playPowerUp();
    const p = this.player;

    if (pw.type === 'multishot') {
      p.weaponLevel = Math.min(4, Math.max(2, p.weaponLevel + 1));
      p.weaponTimer = 10.0; // 10 seconds duration
      p.weaponMaxTimer = 10.0;
      const names = ['', 'TWIN (1x)', '3X TRIPLE SPREAD', 'QUAD CANNONS (4x)', 'HYPER OVERCHARGE'];
      this.spawnFloatingText(p.x, p.y - 30, `${names[p.weaponLevel]} (10s)!`, '#ffff00', 16);
    } else if (pw.type === 'rapid') {
      p.rapidFireTimer = 10.0;
      this.spawnFloatingText(p.x, p.y - 30, 'RAPID OVERCLOCK (10s)!', '#ff00aa', 16);
    } else if (pw.type === 'bomb') {
      p.bombs = Math.min(4, p.bombs + 1);
      this.spawnFloatingText(p.x, p.y - 30, '+1 EMP BOMB', '#00ffcc', 16);
    } else if (pw.type === 'overcharge') {
      p.weaponLevel = 4;
      p.weaponTimer = 10.0;
      p.weaponMaxTimer = 10.0;
      p.rapidFireTimer = 10.0;
      this.spawnFloatingText(p.x, p.y - 30, 'MAX OVERCHARGE (10s)!', '#ffaa00', 18);
    }

    this.createSparks(pw.x, pw.y, '#00ffcc', 16);
    this.addScore(100);
    this.triggerSyncHud();
  }

  private updateFX(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.alpha -= p.decay;
      if (p.alpha <= 0) {
        this.particles.splice(i, 1);
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.radius += sw.speed;
      sw.alpha = Math.max(0, 1 - sw.radius / sw.maxRadius);
      if (sw.radius >= sw.maxRadius || sw.alpha <= 0) {
        this.shockwaves.splice(i, 1);
      }
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y += ft.vy;
      ft.alpha -= dt * 0.9;
      if (ft.alpha <= 0) {
        this.floatingTexts.splice(i, 1);
      }
    }
  }

  private addScore(amount: number) {
    this.score += amount;
    if (this.score > this.highScore) {
      this.highScore = this.score;
      localStorage.setItem('galaxy_shooter_hs', String(this.highScore));
    }
  }

  private gameOver() {
    this.state = 'gameover';
    sound.playExplosion('boss');
    this.onStateChange?.('gameover');
    this.triggerSyncHud();
  }

  public createSparks(x: number, y: number, color: string, count: number = 10) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2 + Math.random() * 6;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 2 + Math.random() * 3,
        alpha: 1.0,
        color,
        decay: 0.03 + Math.random() * 0.03
      });
    }
  }

  public spawnFloatingText(x: number, y: number, text: string, color: string, size: number = 14) {
    this.floatingTexts.push({
      x,
      y,
      vy: -1.2,
      text,
      color,
      alpha: 1.0,
      size
    });
  }

  private triggerSyncHud() {
    const enemiesLeft = this.isBossWave()
      ? 1
      : Math.max(0, this.enemiesTotalForWave - this.enemiesSpawnedInWave + this.enemies.length);

    this.onHudUpdate?.({
      score: this.score,
      highScore: this.highScore,
      wave: this.wave,
      isBossWave: this.isBossWave(),
      enemiesLeftInWave: enemiesLeft,
      coins: this.coins,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      shield: this.player.shield,
      maxShield: this.player.maxShield,
      bombs: this.player.bombs,
      weaponLevel: this.player.weaponLevel,
      weaponTimer: this.player.weaponTimer,
      weaponMaxTimer: this.player.weaponMaxTimer,
      combo: this.combo,
      difficulty: this.difficulty,
      shieldLevel: this.shieldLevel,
      healthLevel: this.healthLevel,
      bossHp: this.boss?.hp,
      bossMaxHp: this.boss?.maxHp,
      bossPhase: this.boss?.phase
    });
  }

  // --- Rendering ---

  private render() {
    const ctx = this.ctx;
    ctx.save();

    if (this.screenShake > 0) {
      const shakeX = (Math.random() - 0.5) * this.screenShake;
      const shakeY = (Math.random() - 0.5) * this.screenShake;
      ctx.translate(shakeX, shakeY);
    }

    ctx.fillStyle = '#02020a';
    ctx.fillRect(0, 0, this.width, this.height);

    for (const neb of this.nebulae) {
      const grad = ctx.createRadialGradient(neb.x, neb.y, 10, neb.x, neb.y, neb.radius);
      grad.addColorStop(0, neb.color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(neb.x, neb.y, neb.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const s of this.stars) {
      ctx.fillStyle = s.color;
      ctx.globalAlpha = s.brightness;
      ctx.fillRect(s.x, s.y, s.size, s.size);
    }
    ctx.globalAlpha = 1.0;

    for (const sw of this.shockwaves) {
      ctx.save();
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = sw.thickness * sw.alpha;
      ctx.globalAlpha = sw.alpha;
      ctx.shadowColor = sw.color;
      ctx.shadowBlur = 15;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const ast of this.asteroids) {
      this.renderAsteroid(ast);
    }

    for (const pw of this.powerUps) {
      this.renderPowerUp(pw);
    }

    for (const b of this.bullets) {
      this.renderBullet(b);
    }

    for (const en of this.enemies) {
      this.renderEnemy(en);
    }

    if (this.boss) {
      this.renderBoss(this.boss);
    }

    if (this.state === 'playing' || this.state === 'paused') {
      this.renderPlayer();
    }

    for (const p of this.particles) {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = p.alpha;
      if (p.glow) {
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 8;
      }
      ctx.fillRect(p.x, p.y, p.size, p.size);
      ctx.shadowBlur = 0;
    }
    ctx.globalAlpha = 1.0;

    for (const ft of this.floatingTexts) {
      ctx.save();
      ctx.globalAlpha = ft.alpha;
      ctx.font = `bold ${ft.size}px 'Rajdhani', sans-serif`;
      ctx.fillStyle = ft.color;
      ctx.shadowColor = ft.color;
      ctx.shadowBlur = 10;
      ctx.textAlign = 'center';
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    if (this.screenFlash > 0) {
      ctx.fillStyle = this.screenFlashColor;
      ctx.globalAlpha = this.screenFlash;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.globalAlpha = 1.0;
    }

    ctx.restore();
  }

  private renderPlayer() {
    const ctx = this.ctx;
    const p = this.player;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.tilt);

    if (p.invulnerableTimer > 0 && Math.floor(performance.now() / 80) % 2 === 0) {
      ctx.globalAlpha = 0.5;
    }

    ctx.shadowColor = '#00f0ff';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#061c28';
    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.moveTo(0, -p.h / 2);
    ctx.lineTo(p.w / 2, p.h / 2 - 8);
    ctx.lineTo(p.w / 3, p.h / 2);
    ctx.lineTo(0, p.h / 2 - 8);
    ctx.lineTo(-p.w / 3, p.h / 2);
    ctx.lineTo(-p.w / 2, p.h / 2 - 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#00f0ff';
    ctx.fillRect(-p.w / 2, p.h / 2 - 16, 3, 10);
    ctx.fillRect(p.w / 2 - 3, p.h / 2 - 16, 3, 10);

    ctx.fillStyle = '#00ffcc';
    ctx.beginPath();
    ctx.ellipse(0, -6, 5, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    const flameLength = 12 + Math.random() * 8;
    ctx.fillStyle = '#00f0ff';
    ctx.beginPath();
    ctx.moveTo(-7, p.h / 2);
    ctx.lineTo(-4, p.h / 2 + flameLength);
    ctx.lineTo(-1, p.h / 2);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(1, p.h / 2);
    ctx.lineTo(4, p.h / 2 + flameLength);
    ctx.lineTo(7, p.h / 2);
    ctx.fill();

    if (p.shield > 0) {
      const shieldRatio = p.shield / p.maxShield;
      ctx.strokeStyle = `rgba(0, 240, 255, ${0.2 + shieldRatio * 0.4})`;
      ctx.lineWidth = 2;
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(0, 0, p.w * 0.85, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 3X Fire Overcharge aura and countdown indicator
    if (p.weaponTimer > 0 && p.weaponLevel > 1) {
      const timerRatio = Math.max(0, Math.min(1, p.weaponTimer / (p.weaponMaxTimer || 10)));
      ctx.strokeStyle = `rgba(255, 204, 0, ${0.4 + 0.4 * Math.sin(performance.now() * 0.015)})`;
      ctx.lineWidth = 2.5;
      ctx.shadowColor = '#ffcc00';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(0, 0, p.w * 0.72, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * timerRatio);
      ctx.stroke();

      // Wingtip golden plasma nodes
      ctx.fillStyle = '#ffee00';
      ctx.shadowColor = '#ffbb00';
      ctx.shadowBlur = 8;
      ctx.fillRect(-p.w / 2 - 2, p.h / 2 - 18, 3, 8);
      ctx.fillRect(p.w / 2 - 1, p.h / 2 - 18, 3, 8);
    }

    ctx.restore();
  }

  private renderBullet(b: Bullet) {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = b.color;
    ctx.shadowColor = b.glowColor;
    ctx.shadowBlur = 10;

    if (b.homing) {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(Math.atan2(b.vy, b.vx) + Math.PI / 2);
      ctx.fillStyle = '#ff0033';
      ctx.shadowColor = '#ff0055';
      ctx.beginPath();
      ctx.moveTo(0, -b.h / 2);
      ctx.lineTo(b.w / 2, b.h / 2);
      ctx.lineTo(-b.w / 2, b.h / 2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (b.penetrating) {
      ctx.fillRect(b.x - b.w / 2, b.y, b.w, b.h);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(b.x - b.w / 2, b.y, b.w, b.h);
    } else {
      ctx.fillRect(b.x - b.w / 2, b.y, b.w, b.h);
    }

    ctx.restore();
  }

  private renderEnemy(en: Enemy) {
    const ctx = this.ctx;
    const p = this.player;
    ctx.save();
    ctx.translate(en.x, en.y);

    if (en.hitFlash > 0) {
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 15;
    } else {
      ctx.fillStyle = en.color;
      ctx.shadowColor = en.color;
      ctx.shadowBlur = 12;
    }

    if (en.type === 'sniper') {
      if (en.shootCooldown < 0.8) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 0, 50, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(p.x - en.x, p.y - en.y);
        ctx.stroke();
        ctx.restore();
      }

      ctx.beginPath();
      ctx.moveTo(0, en.h / 2 + 6);
      ctx.lineTo(en.w / 2, -en.h / 2);
      ctx.lineTo(0, -en.h / 4);
      ctx.lineTo(-en.w / 2, -en.h / 2);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#00f0ff';
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (en.type === 'scout') {
      ctx.beginPath();
      ctx.moveTo(0, en.h / 2);
      ctx.lineTo(en.w / 2, 0);
      ctx.lineTo(0, -en.h / 2);
      ctx.lineTo(-en.w / 2, 0);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#02020a';
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (en.type === 'cruiser') {
      ctx.beginPath();
      ctx.moveTo(0, en.h / 2 + 4);
      ctx.lineTo(en.w / 2, en.h / 4);
      ctx.lineTo(en.w / 2 - 4, -en.h / 2);
      ctx.lineTo(-en.w / 2 + 4, -en.h / 2);
      ctx.lineTo(-en.w / 2, en.h / 4);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ff0055';
      ctx.fillRect(-en.w / 2 + 2, en.h / 4, 4, 8);
      ctx.fillRect(en.w / 2 - 6, en.h / 4, 4, 8);
    } else if (en.type === 'kamikaze') {
      const pulse = Math.sin(en.phase * 2) * 3;
      ctx.beginPath();
      const spikes = 6;
      for (let s = 0; s < spikes * 2; s++) {
        const radius = s % 2 === 0 ? en.w / 2 + pulse : en.w / 4;
        const angle = (s / (spikes * 2)) * Math.PI * 2;
        const sx = Math.cos(angle) * radius;
        const sy = Math.sin(angle) * radius;
        if (s === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(0, en.h / 2);
      ctx.lineTo(-en.w / 2, -en.h / 2);
      ctx.lineTo(0, -en.h / 3);
      ctx.lineTo(en.w / 2, -en.h / 2);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  private renderAsteroid(ast: Asteroid) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(ast.x, ast.y);
    ctx.rotate(ast.rotation);

    if (ast.hitFlash > 0) {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#ffffff';
    } else {
      ctx.fillStyle = '#1c1524';
      ctx.strokeStyle = '#ffaa00';
    }

    ctx.lineWidth = 2;
    ctx.shadowColor = '#ffaa00';
    ctx.shadowBlur = 8;

    ctx.beginPath();
    ast.vertices.forEach((v, idx) => {
      if (idx === 0) ctx.moveTo(v.x, v.y);
      else ctx.lineTo(v.x, v.y);
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  private renderBoss(boss: Boss) {
    const ctx = this.ctx;
    const isOmega = this.wave >= 21;
    ctx.save();
    ctx.translate(boss.x, boss.y);

    if (boss.laserCharging) {
      ctx.strokeStyle = 'rgba(255, 0, 50, 0.5)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(0, 30);
      ctx.lineTo(
        Math.cos(boss.laserAngle) * this.height,
        Math.sin(boss.laserAngle) * this.height
      );
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (boss.laserFiring) {
      ctx.save();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = isOmega ? 22 : 16;
      ctx.shadowColor = '#ff0055';
      ctx.shadowBlur = 25;
      ctx.beginPath();
      ctx.moveTo(0, 30);
      ctx.lineTo(
        Math.cos(boss.laserAngle) * this.height * 1.5,
        Math.sin(boss.laserAngle) * this.height * 1.5
      );
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 0, 80, 0.55)';
      ctx.lineWidth = isOmega ? 45 : 36;
      ctx.stroke();
      ctx.restore();
    }

    const isHit = boss.hitFlash > 0;
    ctx.fillStyle = isHit ? '#ffffff' : boss.phase === 2 ? '#2b030e' : '#0c0f20';
    ctx.strokeStyle = boss.phase === 2 ? '#ff0055' : isOmega ? '#ffd700' : '#00f0ff';
    ctx.lineWidth = 3;
    ctx.shadowColor = boss.phase === 2 ? '#ff0055' : isOmega ? '#ffd700' : '#00f0ff';
    ctx.shadowBlur = 18;

    ctx.beginPath();
    ctx.moveTo(0, 48);
    ctx.lineTo(boss.w * 0.22, 16);
    ctx.lineTo(boss.w * 0.45, -20);
    ctx.lineTo(boss.w * 0.3, -40);
    ctx.lineTo(-boss.w * 0.3, -40);
    ctx.lineTo(-boss.w * 0.45, -20);
    ctx.lineTo(-boss.w * 0.22, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.rotate(boss.wingAngle);
    ctx.fillStyle = boss.phase === 2 ? '#400818' : '#141830';
    ctx.beginPath();
    ctx.moveTo(-boss.w * 0.2, 0);
    ctx.lineTo(-boss.w * 0.55, 30);
    ctx.lineTo(-boss.w * 0.48, -25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(boss.w * 0.2, 0);
    ctx.lineTo(boss.w * 0.55, 30);
    ctx.lineTo(boss.w * 0.48, -25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    const corePulse = Math.sin(performance.now() * 0.008) * 4;
    ctx.fillStyle = boss.phase === 2 ? '#ff0055' : isOmega ? '#ffd700' : '#ffaa00';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(0, 0, 14 + corePulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private renderPowerUp(pw: PowerUp) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(pw.x, pw.y);
    ctx.rotate(pw.rotation);

    const colors: Record<PowerUpType, string> = {
      multishot: '#ffff00',
      rapid: '#ff00aa',
      bomb: '#00ffcc',
      overcharge: '#ffaa00'
    };
    const c = colors[pw.type];

    ctx.strokeStyle = c;
    ctx.lineWidth = 2;
    ctx.shadowColor = c;
    ctx.shadowBlur = 12;
    ctx.fillStyle = 'rgba(2, 2, 10, 0.85)';

    ctx.beginPath();
    ctx.moveTo(0, -pw.h / 2);
    ctx.lineTo(pw.w / 2, 0);
    ctx.lineTo(0, pw.h / 2);
    ctx.lineTo(-pw.w / 2, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = c;
    ctx.font = 'bold 12px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label: Record<PowerUpType, string> = {
      multishot: 'M',
      rapid: 'R',
      bomb: 'B',
      overcharge: 'O'
    };
    ctx.fillText(label[pw.type], 0, 0);

    ctx.restore();
  }
}

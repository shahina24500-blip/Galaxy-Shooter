/**
 * Types and interfaces for Galaxy Shooter
 */

export type GameState = 'loading' | 'lobby' | 'playing' | 'paused' | 'gameover' | 'victory';

export type Difficulty = 'arcade' | 'nightmare';

export type WeaponType = 'twin' | 'triple' | 'quad' | 'hyper';

export type EnemyType = 'drone' | 'scout' | 'cruiser' | 'kamikaze' | 'sniper';

export type PowerUpType = 'multishot' | 'rapid' | 'bomb' | 'overcharge';

export interface Asteroid {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  points: number;
  rotation: number;
  rotSpeed: number;
  vertices: { x: number; y: number }[];
  hitFlash: number;
}

export interface Star {
  x: number;
  y: number;
  size: number;
  speed: number;
  brightness: number;
  color: string;
}

export interface NebulaCloud {
  x: number;
  y: number;
  radius: number;
  color: string;
  speed: number;
}

export interface Player {
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  w: number;
  h: number;
  speed: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  shieldRechargeDelay: number;
  cooldown: number;
  weaponLevel: number; // 1 to 4
  weaponTimer: number; // Duration (10.0s) for 3x fire upgrade before reverting to 1x
  weaponMaxTimer: number; // Total duration for current boost
  rapidFireTimer: number;
  bombs: number;
  invulnerableTimer: number;
  tilt: number;
}

export interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  damage: number;
  isPlayer: boolean;
  color: string;
  glowColor: string;
  penetrating?: boolean;
  homing?: boolean;
  homingTurnRate?: number;
  curve?: number;
}

export interface Enemy {
  id: number;
  type: EnemyType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  shootCooldown: number;
  shootInterval: number;
  color: string;
  points: number;
  phase: number;
  hitFlash: number;
}

export interface Boss {
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  phase: 1 | 2;
  dir: number;
  shootTimer: number;
  specialTimer: number;
  laserCharging: boolean;
  laserFiring: boolean;
  laserTimer: number;
  laserAngle: number;
  hitFlash: number;
  wingAngle: number;
}

export interface PowerUp {
  x: number;
  y: number;
  vy: number;
  type: PowerUpType;
  w: number;
  h: number;
  duration: number;
  rotation: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  color: string;
  decay: number;
  glow?: boolean;
}

export interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  thickness: number;
  color: string;
  alpha: number;
  speed: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  alpha: number;
  size: number;
}

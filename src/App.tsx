/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { GameEngine } from './game/engine';
import { sound } from './game/audio';
import { GameState } from './game/types';
import {
  Volume2,
  VolumeX,
  Shield,
  Zap,
  Bomb,
  Pause,
  Play,
  RotateCcw,
  Crosshair,
  Award,
  HelpCircle,
  X,
  Radio,
  Flame,
  Coins,
  ShoppingCart,
  Wrench,
  Trophy,
  ChevronRight
} from 'lucide-react';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  // UI States
  const [gameState, setGameState] = useState<GameState>('loading');
  const [loadProgress, setLoadProgress] = useState(0);
  const [loadText, setLoadText] = useState('INITIALIZING DEFENSE SYSTEMS...');
  const [isMuted, setIsMuted] = useState(sound.getIsMuted());
  const [showControls, setShowControls] = useState(false);
  const [showShop, setShowShop] = useState(false);
  const [bossWarning, setBossWarning] = useState(false);

  // HUD data
  const [hud, setHud] = useState({
    score: 0,
    highScore: 0,
    wave: 1,
    isBossWave: false,
    enemiesLeftInWave: 12,
    coins: 0,
    hp: 80,
    maxHp: 80,
    shield: 80,
    maxShield: 80,
    bombs: 1,
    weaponLevel: 1,
    weaponTimer: 0,
    weaponMaxTimer: 10,
    combo: 1,
    difficulty: 'nightmare' as 'arcade' | 'nightmare',
    shieldLevel: 1,
    healthLevel: 1,
    bossHp: undefined as number | undefined,
    bossMaxHp: undefined as number | undefined,
    bossPhase: undefined as number | undefined
  });

  // End game stats
  const [endStats, setEndStats] = useState({
    finalScore: 0,
    waveReached: 1,
    enemiesKilled: 0,
    accuracy: 0,
    rank: 'B',
    isNewHigh: false,
    coinsEarned: 0
  });

  // Initialize Game Engine on mount
  useEffect(() => {
    if (!canvasRef.current) return;

    const engine = new GameEngine(canvasRef.current);
    engineRef.current = engine;
    (window as any).__engine = engine;

    engine.onStateChange = (newState) => {
      setGameState(newState);
      if (newState === 'gameover' || newState === 'victory') {
        const accuracy = engine.shotsFired > 0 ? Math.round((engine.shotsHit / engine.shotsFired) * 100) : 0;
        let rank = 'C';
        if (accuracy > 70 && engine.score > 2500) rank = 'S';
        else if (accuracy > 50 && engine.score > 1200) rank = 'A';
        else if (engine.score > 500) rank = 'B';

        setEndStats({
          finalScore: engine.score,
          waveReached: engine.wave,
          enemiesKilled: engine.enemiesDefeated,
          accuracy: Math.min(100, accuracy),
          rank: newState === 'victory' ? 'S+' : rank,
          isNewHigh: engine.score >= engine.highScore && engine.score > 0,
          coinsEarned: engine.coins
        });
      }
    };

    engine.onHudUpdate = (data) => {
      setHud({
        score: data.score,
        highScore: data.highScore,
        wave: data.wave,
        isBossWave: data.isBossWave,
        enemiesLeftInWave: data.enemiesLeftInWave,
        coins: data.coins,
        hp: Math.max(0, Math.round(data.hp)),
        maxHp: data.maxHp,
        shield: Math.max(0, Math.round(data.shield)),
        maxShield: data.maxShield,
        bombs: data.bombs,
        weaponLevel: data.weaponLevel,
        weaponTimer: data.weaponTimer || 0,
        weaponMaxTimer: data.weaponMaxTimer || 10,
        combo: data.combo,
        difficulty: data.difficulty,
        shieldLevel: data.shieldLevel,
        healthLevel: data.healthLevel,
        bossHp: data.bossHp,
        bossMaxHp: data.bossMaxHp,
        bossPhase: data.bossPhase
      });
    };

    engine.onBossWarning = (active) => {
      setBossWarning(active);
    };

    engine.start();

    // Diagnostics sequence
    const diagnostics = [
      'INITIALIZING DEFENSE ARRAY...',
      'CALIBRATING PHOTON CANNONS...',
      'SYNCHRONIZING SHIELD MATRIX...',
      'CHECKING HANGAR STORAGE...',
      'SYSTEM ONLINE & COMBAT READY.'
    ];

    let currentStep = 0;
    const interval = setInterval(() => {
      setLoadProgress((prev) => {
        const next = prev + 18 + Math.floor(Math.random() * 12);
        if (next >= 100) {
          clearInterval(interval);
          setTimeout(() => {
            setGameState('lobby');
            engine.state = 'lobby';
          }, 350);
          return 100;
        }
        if (currentStep < diagnostics.length - 1 && next > (currentStep + 1) * 20) {
          currentStep++;
          setLoadText(diagnostics[currentStep]);
        }
        return next;
      });
    }, 120);

    return () => {
      clearInterval(interval);
      engine.destroy();
      sound.stop();
    };
  }, []);

  const handleStartGame = () => {
    sound.init();
    setIsMuted(sound.getIsMuted());
    engineRef.current?.startNewGame();
  };

  const handleToggleSound = () => {
    sound.init();
    const muted = !sound.toggleMute();
    setIsMuted(muted);
  };

  const handleTogglePause = () => {
    engineRef.current?.togglePause();
  };

  const handleTriggerBomb = () => {
    engineRef.current?.triggerBomb();
  };

  const handleReturnToLobby = () => {
    if (engineRef.current) {
      engineRef.current.state = 'lobby';
      engineRef.current.reloadUpgrades();
    }
    sound.setBossMode(false);
    setGameState('lobby');
  };

  const handleBuyUpgrade = (type: 'shield' | 'health') => {
    if (!engineRef.current) return;
    engineRef.current.buyUpgrade(type);
  };

  const shieldUpgradeCost = GameEngine.getUpgradeCost(hud.shieldLevel);
  const healthUpgradeCost = GameEngine.getUpgradeCost(hud.healthLevel);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#02020a] select-none font-sans text-white">
      {/* 1. Underlying Canvas Viewport */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full block z-0"
      />

      {/* 2. CRT Scanline Overlay */}
      <div className="absolute inset-0 pointer-events-none z-10 crt-overlay opacity-60" />

      {/* 3. BOSS WARNING BANNER */}
      {bossWarning && (
        <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 z-40 text-center pointer-events-none animate-pulse">
          <div className="inline-block bg-red-950/90 border-2 border-red-500 box-glow-magenta px-8 py-5 rounded-md backdrop-blur-md">
            <div className="flex items-center justify-center gap-2 text-red-500 font-arcade text-lg sm:text-2xl mb-2">
              <Radio className="w-7 h-7 animate-spin text-red-500" />
              <span>WARNING: CRITICAL BOSS</span>
            </div>
            <p className="font-cyber font-black tracking-widest text-white text-xl sm:text-3xl">
              {hud.wave >= 21 ? 'OMEGA MOTHERSHIP DETECTED' : 'SECTOR DREADNOUGHT DETECTED'}
            </p>
            <p className="font-mono text-red-400 text-xs sm:text-sm mt-1 tracking-wider">
              BOUNTY: {hud.wave >= 21 ? '200 COINS' : '100 COINS'} ON TOTAL PURGE
            </p>
          </div>
        </div>
      )}

      {/* 4. ACTIVE GAME HUD (Low-occlusion, perimeter styled) */}
      {(gameState === 'playing' || gameState === 'paused') && (
        <div className="absolute inset-0 z-20 pointer-events-none flex flex-col justify-between p-3 sm:p-5">
          {/* Top Bar: Telemetry, Boss Bar, Score, Pause */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              {/* Left Cluster: Health & Shield Gauges */}
              <div className="flex flex-col gap-1 bg-black/60 backdrop-blur-sm border border-cyan-500/30 rounded p-2.5 min-w-[150px] sm:min-w-[200px]">
                {/* Shield Bar */}
                <div className="flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <div className="flex-1">
                    <div className="flex justify-between text-[10px] font-arcade text-cyan-400 mb-0.5">
                      <span>SHIELD (L{hud.shieldLevel})</span>
                      <span>{hud.shield}/{hud.maxShield}</span>
                    </div>
                    <div className="w-full h-1.5 bg-cyan-950/80 rounded-full overflow-hidden border border-cyan-500/40">
                      <div
                        className="h-full bg-cyan-400 shadow-[0_0_8px_#00f0ff] transition-all duration-150"
                        style={{ width: `${(hud.shield / hud.maxShield) * 100}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Hull HP Bar */}
                <div className="flex items-center gap-1.5 mt-1">
                  <Flame className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                  <div className="flex-1">
                    <div className="flex justify-between text-[10px] font-arcade text-rose-400 mb-0.5">
                      <span>HULL (L{hud.healthLevel})</span>
                      <span>{hud.hp}/{hud.maxHp}</span>
                    </div>
                    <div className="w-full h-1.5 bg-rose-950/80 rounded-full overflow-hidden border border-rose-500/40">
                      <div
                        className="h-full bg-rose-500 shadow-[0_0_8px_#ff0055] transition-all duration-150"
                        style={{ width: `${(hud.hp / hud.maxHp) * 100}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Center Cluster: Wave, Enemies Quota & Score */}
              <div className="flex flex-col items-center">
                <div className="bg-black/60 border border-cyan-500/30 px-4 py-1.5 rounded text-center backdrop-blur-sm">
                  <span className="font-arcade text-[10px] sm:text-xs text-cyan-400 tracking-wider">
                    SCORE
                  </span>
                  <div className="font-cyber font-black text-xl sm:text-2xl text-white tracking-widest tabular-nums glow-cyan">
                    {hud.score.toLocaleString()}
                  </div>
                </div>

                <div className="flex items-center gap-2 mt-1">
                  <span className="text-[10px] font-arcade text-amber-400">
                    WAVE {hud.wave}
                  </span>
                  {hud.isBossWave ? (
                    <span className="text-[9px] font-arcade px-1.5 py-0.5 rounded bg-rose-950 text-rose-400 border border-rose-500 animate-pulse">
                      ⚠️ BOSS FIGHT
                    </span>
                  ) : (
                    <span className="text-[9px] font-arcade px-1.5 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-500/40">
                      HOSTILES: {hud.enemiesLeftInWave}
                    </span>
                  )}
                </div>
              </div>

              {/* Right Cluster: Coins, Controls & Audio */}
              <div className="flex items-center gap-2 pointer-events-auto">
                <div className="bg-black/60 border border-amber-500/40 px-3 py-1.5 rounded flex items-center gap-1.5 backdrop-blur-sm" title="Bounty Coins">
                  <Coins className="w-4 h-4 text-amber-400" />
                  <span className="font-arcade text-xs text-amber-300 tabular-nums font-bold">
                    {hud.coins}
                  </span>
                </div>

                <button
                  onClick={handleToggleSound}
                  className="p-2 sm:p-2.5 bg-black/60 border border-cyan-500/30 hover:border-cyan-400 rounded text-cyan-300 hover:text-cyan-100 transition-all backdrop-blur-sm cursor-pointer"
                  title="Toggle Audio"
                >
                  {isMuted ? <VolumeX className="w-4 h-4 sm:w-5 sm:h-5 text-zinc-500" /> : <Volume2 className="w-4 h-4 sm:w-5 sm:h-5 text-cyan-400" />}
                </button>
                <button
                  onClick={handleTogglePause}
                  className="p-2 sm:p-2.5 bg-black/60 border border-cyan-500/30 hover:border-cyan-400 rounded text-cyan-300 hover:text-cyan-100 transition-all backdrop-blur-sm cursor-pointer"
                  title="Pause Game (P / Esc)"
                >
                  {gameState === 'paused' ? <Play className="w-4 h-4 sm:w-5 sm:h-5" /> : <Pause className="w-4 h-4 sm:w-5 sm:h-5" />}
                </button>
              </div>
            </div>

            {/* Boss Health Bar (Top Center) */}
            {hud.bossHp !== undefined && hud.bossMaxHp !== undefined && (
              <div className="mx-auto w-full max-w-md bg-black/80 border border-red-500/60 p-2 rounded box-glow-magenta backdrop-blur-sm animate-pulse">
                <div className="flex justify-between items-center text-[10px] font-arcade text-red-400 mb-1">
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-red-500 animate-ping inline-block" />
                    {hud.wave >= 21 ? 'OMEGA MOTHERSHIP [ULTIMATE]' : 'SECTOR DREADNOUGHT'} {hud.bossPhase === 2 ? '[OVERDRIVE]' : ''}
                  </span>
                  <span>{Math.max(0, Math.round((hud.bossHp / hud.bossMaxHp) * 100))}%</span>
                </div>
                <div className="w-full h-2.5 bg-red-950/80 rounded-full overflow-hidden border border-red-500/40">
                  <div
                    className="h-full bg-gradient-to-r from-red-600 via-rose-500 to-amber-500 transition-all duration-100"
                    style={{ width: `${Math.max(0, (hud.bossHp / hud.bossMaxHp) * 100)}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Bottom Bar: EMP Bomb & Weapon Status & Multiplier */}
          <div className="flex items-end justify-between">
            {/* Left: Weapon Level & 10s Countdown Bar & Multiplier */}
            <div className="flex flex-col gap-1.5 bg-black/70 border border-cyan-500/40 rounded p-2.5 backdrop-blur-md min-w-[155px]">
              <div className="flex items-center justify-between text-[10px] font-arcade text-amber-400">
                <div className="flex items-center gap-1.5">
                  <Zap className={`w-3.5 h-3.5 ${hud.weaponTimer > 0 && hud.weaponLevel > 1 ? 'text-amber-300 animate-pulse' : 'text-cyan-400'}`} />
                  <span>
                    {hud.weaponLevel === 1
                      ? '1X TWIN FIRE'
                      : hud.weaponLevel === 2
                      ? '3X TRIPLE FIRE'
                      : hud.weaponLevel === 3
                      ? '4X QUAD FIRE'
                      : 'HYPER OVERCHARGE'}
                  </span>
                </div>
              </div>

              {/* 10-Second 3X Overcharge Countdown Gauge */}
              {hud.weaponTimer > 0 && hud.weaponLevel > 1 && (
                <div className="flex flex-col gap-1 bg-amber-950/40 border border-amber-500/30 rounded px-1.5 py-1">
                  <div className="flex items-center justify-between text-[9px] font-arcade text-amber-300">
                    <span className="flex items-center gap-1">
                      <Flame className="w-2.5 h-2.5 text-amber-400 animate-bounce" /> 3X BOOST
                    </span>
                    <span className="font-bold text-yellow-300">{hud.weaponTimer.toFixed(1)}s</span>
                  </div>
                  <div className="w-full h-1.5 bg-black/80 rounded-full overflow-hidden border border-amber-500/40">
                    <div
                      className="h-full bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-200 transition-all duration-75"
                      style={{
                        width: `${Math.max(0, Math.min(100, (hud.weaponTimer / (hud.weaponMaxTimer || 10)) * 100))}%`
                      }}
                    />
                  </div>
                </div>
              )}

              {hud.combo > 1 && (
                <div className="flex items-center gap-1 text-[11px] font-arcade text-cyan-300 animate-bounce">
                  <span>COMBO x{hud.combo}</span>
                </div>
              )}
            </div>

            {/* Right: Tactical EMP Bomb Trigger */}
            <div className="pointer-events-auto">
              <button
                onClick={handleTriggerBomb}
                disabled={hud.bombs <= 0}
                className={`flex items-center gap-2 px-4 py-2.5 rounded font-arcade text-xs transition-all border cursor-pointer ${
                  hud.bombs > 0
                    ? 'bg-cyan-950/80 border-cyan-400 text-cyan-300 hover:bg-cyan-500 hover:text-black box-glow-cyan active:scale-95'
                    : 'bg-zinc-900/60 border-zinc-700 text-zinc-500 cursor-not-allowed'
                }`}
              >
                <Bomb className="w-4 h-4 text-cyan-400" />
                <span>EMP BOMB ({hud.bombs})</span>
                <span className="hidden sm:inline text-[9px] opacity-75 font-mono">[B / E]</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. LOADING SCREEN */}
      {gameState === 'loading' && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#03040f]/95 backdrop-blur-md p-6 text-center">
          <div className="max-w-md w-full">
            <h1 className="font-cyber font-black text-3xl sm:text-5xl tracking-widest text-cyan-400 glow-cyan mb-2">
              GALAXY SHOOTER
            </h1>
            <p className="font-arcade text-xs sm:text-sm text-rose-500 tracking-wider mb-8">
              CYBER DEFENSE INITIATIVE
            </p>

            <div className="w-full bg-cyan-950/60 border-2 border-cyan-400/80 rounded-sm p-1.5 box-glow-cyan mb-4">
              <div
                className="h-3 bg-gradient-to-r from-cyan-400 via-indigo-500 to-rose-500 transition-all duration-150 rounded-sm"
                style={{ width: `${loadProgress}%` }}
              />
            </div>

            <div className="flex justify-between items-center font-arcade text-[10px] sm:text-xs text-cyan-300/80">
              <span className="truncate max-w-[260px] text-left">{loadText}</span>
              <span>{loadProgress}%</span>
            </div>
          </div>
        </div>
      )}

      {/* 6. LOBBY / MAIN MENU */}
      {gameState === 'lobby' && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#02020a]/85 backdrop-blur-md p-6 text-center">
          <div className="max-w-lg w-full flex flex-col items-center">
            {/* Title Lockup */}
            <div className="mb-5 relative">
              <h1 className="font-cyber font-black text-4xl sm:text-6xl tracking-wider text-cyan-400 glow-cyan leading-tight">
                GALAXY<br />
                <span className="text-rose-500 glow-magenta">SHOOTER</span>
              </h1>
              <div className="mt-2 text-xs sm:text-sm font-arcade text-amber-400 tracking-widest">
                CYBERPUNK BOSS BOUNTY EDITION
              </div>
            </div>

            {/* Persistent Coin & High Score bar */}
            <div className="flex items-center gap-4 bg-black/60 border border-cyan-500/40 px-5 py-2.5 rounded-md mb-6 box-glow-cyan">
              <div className="flex items-center gap-1.5">
                <Coins className="w-4 h-4 text-amber-400" />
                <span className="font-arcade text-xs text-zinc-300">BOUNTY COINS:</span>
                <span className="font-cyber font-black text-sm sm:text-base text-amber-300 tabular-nums">
                  {hud.coins}
                </span>
              </div>
              <div className="w-px h-4 bg-zinc-700" />
              <div className="flex items-center gap-1.5">
                <Award className="w-4 h-4 text-cyan-400" />
                <span className="font-arcade text-xs text-zinc-300">RECORD:</span>
                <span className="font-cyber font-black text-sm sm:text-base text-cyan-300 tabular-nums">
                  {hud.highScore.toLocaleString()}
                </span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col gap-3 w-full max-w-xs">
              <button
                onClick={handleStartGame}
                className="w-full py-4 px-6 bg-cyan-500 hover:bg-cyan-400 text-black font-arcade text-sm rounded transition-all box-glow-cyan active:scale-95 cursor-pointer font-bold tracking-wider"
              >
                DEPLOY FIGHTER
              </button>

              {/* HANGAR UPGRADE SHOP BUTTON */}
              <button
                onClick={() => {
                  engineRef.current?.reloadUpgrades();
                  setShowShop(true);
                }}
                className="w-full py-3.5 px-6 bg-gradient-to-r from-amber-950/80 to-amber-900/60 hover:from-amber-900 hover:to-amber-800 border-2 border-amber-400 text-amber-300 font-arcade text-xs rounded transition-all flex items-center justify-center gap-2 box-glow-amber cursor-pointer"
              >
                <ShoppingCart className="w-4 h-4 text-amber-400" />
                <span>CYBER HANGAR SHOP</span>
              </button>

              <button
                onClick={handleToggleSound}
                className="w-full py-2.5 px-6 bg-cyan-950/60 hover:bg-cyan-900/60 border border-cyan-400/60 text-cyan-300 font-arcade text-xs rounded transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                <span>SOUND: {isMuted ? 'MUTED' : 'ENABLED'}</span>
              </button>

              <button
                onClick={() => setShowControls(true)}
                className="w-full py-2.5 px-6 bg-zinc-900/60 hover:bg-zinc-800/60 border border-zinc-700 text-zinc-300 font-arcade text-xs rounded transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <HelpCircle className="w-4 h-4 text-cyan-400" />
                <span>MISSION BRIEFING</span>
              </button>
            </div>

            <div className="mt-6 text-xs font-mono text-zinc-500">
              Waves 1-5 Enemies · Wave 6 Boss (100 🪙) · Wave 21 Omega Boss (200 🪙)
            </div>
          </div>
        </div>
      )}

      {/* 7. CYBER HANGAR UPGRADE SHOP MODAL */}
      {showShop && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-md p-4">
          <div className="max-w-lg w-full bg-[#0a0d18] border-2 border-amber-400 p-6 rounded-md box-glow-amber relative text-left max-h-[92vh] overflow-y-auto">
            <button
              onClick={() => {
                setShowShop(false);
                engineRef.current?.reloadUpgrades();
              }}
              className="absolute top-4 right-4 text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Shop Header */}
            <div className="flex items-center gap-2.5 mb-2">
              <Wrench className="w-6 h-6 text-amber-400" />
              <h2 className="font-arcade text-sm sm:text-base text-amber-400">
                CYBER HANGAR UPGRADE SHOP
              </h2>
            </div>

            <p className="font-mono text-xs text-zinc-400 mb-5 leading-relaxed">
              In combat, hostile units <span className="text-rose-400 font-bold">no longer drop Shield or Health</span> items! Upgrade your permanent Deflector Matrix and Hull Armor up to <span className="text-amber-400 font-bold">Level 20</span> using Bounty Coins earned from Sector Bosses.
            </p>

            {/* Coin Balance Banner */}
            <div className="bg-amber-950/40 border border-amber-500/50 p-3 rounded flex items-center justify-between mb-5">
              <span className="font-arcade text-xs text-zinc-300">AVAILABLE BOUNTY COINS:</span>
              <div className="flex items-center gap-1.5 font-cyber font-black text-lg text-amber-300 tabular-nums">
                <Coins className="w-5 h-5 text-amber-400" />
                <span>{hud.coins}</span>
              </div>
            </div>

            <div className="space-y-4">
              {/* UPGRADE 1: DEFLECTOR SHIELD */}
              <div className="bg-black/60 border border-cyan-500/40 p-4 rounded-md">
                <div className="flex justify-between items-start mb-2">
                  <div className="flex items-center gap-2">
                    <Shield className="w-5 h-5 text-cyan-400" />
                    <div>
                      <h3 className="font-arcade text-xs text-cyan-300">ENERGY DEFLECTOR SHIELD</h3>
                      <p className="font-mono text-[11px] text-zinc-400">
                        Absorbs hostile lasers &amp; plasma impacts
                      </p>
                    </div>
                  </div>
                  <span className="font-arcade text-xs text-amber-400 font-bold">
                    LVL {hud.shieldLevel} / 20
                  </span>
                </div>

                <div className="flex justify-between text-xs font-mono text-zinc-300 mb-1.5">
                  <span>Current Capacity: <b className="text-cyan-400">{80 + (hud.shieldLevel - 1) * 15} Shield</b></span>
                  {hud.shieldLevel < 20 && (
                    <span className="text-amber-400">+15 on upgrade</span>
                  )}
                </div>

                <div className="w-full h-2 bg-zinc-800 rounded-full overflow-hidden mb-3.5 border border-zinc-700">
                  <div
                    className="h-full bg-cyan-400 shadow-[0_0_8px_#00f0ff] transition-all"
                    style={{ width: `${(hud.shieldLevel / 20) * 100}%` }}
                  />
                </div>

                <button
                  onClick={() => handleBuyUpgrade('shield')}
                  disabled={hud.shieldLevel >= 20 || hud.coins < shieldUpgradeCost}
                  className={`w-full py-2.5 px-4 font-arcade text-xs rounded transition-all flex items-center justify-center gap-2 ${
                    hud.shieldLevel >= 20
                      ? 'bg-zinc-800 text-zinc-500 cursor-not-allowed border border-zinc-700'
                      : hud.coins >= shieldUpgradeCost
                      ? 'bg-cyan-500 hover:bg-cyan-400 text-black font-bold box-glow-cyan cursor-pointer active:scale-95'
                      : 'bg-zinc-900 border border-zinc-700 text-zinc-500 cursor-not-allowed'
                  }`}
                >
                  {hud.shieldLevel >= 20 ? (
                    <span>★ MAX LEVEL REACHED (LVL 20) ★</span>
                  ) : (
                    <>
                      <span>UPGRADE SHIELD MATRIX</span>
                      <span className="text-amber-950 font-black">[{shieldUpgradeCost} 🪙]</span>
                    </>
                  )}
                </button>
              </div>

              {/* UPGRADE 2: HULL ARMOR (HEALTH) */}
              <div className="bg-black/60 border border-rose-500/40 p-4 rounded-md">
                <div className="flex justify-between items-start mb-2">
                  <div className="flex items-center gap-2">
                    <Flame className="w-5 h-5 text-rose-500" />
                    <div>
                      <h3 className="font-arcade text-xs text-rose-400">TITANIUM HULL ARMOR</h3>
                      <p className="font-mono text-[11px] text-zinc-400">
                        Structural integrity when shields collapse
                      </p>
                    </div>
                  </div>
                  <span className="font-arcade text-xs text-amber-400 font-bold">
                    LVL {hud.healthLevel} / 20
                  </span>
                </div>

                <div className="flex justify-between text-xs font-mono text-zinc-300 mb-1.5">
                  <span>Current Hull HP: <b className="text-rose-400">{80 + (hud.healthLevel - 1) * 15} HP</b></span>
                  {hud.healthLevel < 20 && (
                    <span className="text-amber-400">+15 on upgrade</span>
                  )}
                </div>

                <div className="w-full h-2 bg-zinc-800 rounded-full overflow-hidden mb-3.5 border border-zinc-700">
                  <div
                    className="h-full bg-rose-500 shadow-[0_0_8px_#ff0055] transition-all"
                    style={{ width: `${(hud.healthLevel / 20) * 100}%` }}
                  />
                </div>

                <button
                  onClick={() => handleBuyUpgrade('health')}
                  disabled={hud.healthLevel >= 20 || hud.coins < healthUpgradeCost}
                  className={`w-full py-2.5 px-4 font-arcade text-xs rounded transition-all flex items-center justify-center gap-2 ${
                    hud.healthLevel >= 20
                      ? 'bg-zinc-800 text-zinc-500 cursor-not-allowed border border-zinc-700'
                      : hud.coins >= healthUpgradeCost
                      ? 'bg-rose-500 hover:bg-rose-400 text-black font-bold box-glow-magenta cursor-pointer active:scale-95'
                      : 'bg-zinc-900 border border-zinc-700 text-zinc-500 cursor-not-allowed'
                  }`}
                >
                  {hud.healthLevel >= 20 ? (
                    <span>★ MAX LEVEL REACHED (LVL 20) ★</span>
                  ) : (
                    <>
                      <span>UPGRADE TITANIUM HULL</span>
                      <span className="text-rose-950 font-black">[{healthUpgradeCost} 🪙]</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <button
              onClick={() => {
                setShowShop(false);
                engineRef.current?.reloadUpgrades();
              }}
              className="mt-6 w-full py-3 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 font-arcade text-xs text-zinc-200 rounded transition-all cursor-pointer"
            >
              CLOSE HANGAR TERMINAL
            </button>
          </div>
        </div>
      )}

      {/* 8. CONTROLS / BRIEFING MODAL */}
      {showControls && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-md p-4">
          <div className="max-w-md w-full bg-[#0a0d18] border-2 border-cyan-400 p-6 rounded-md box-glow-cyan relative text-left max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setShowControls(false)}
              className="absolute top-4 right-4 text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h2 className="font-arcade text-sm sm:text-base text-cyan-400 mb-4 flex items-center gap-2">
              <Crosshair className="w-5 h-5 text-rose-500" />
              <span>TACTICAL BRIEFING</span>
            </h2>

            <div className="space-y-4 font-mono text-xs sm:text-sm text-zinc-300">
              <div className="border-b border-zinc-800 pb-3">
                <p className="font-bold text-amber-400 font-arcade text-xs mb-1">🛸 WAVE &amp; BOSS STRUCTURE</p>
                <p>• <span className="text-white font-bold">Waves 1-5:</span> Hostile enemy purge. Each wave enemies get <span className="text-rose-400 font-bold">+20% stronger</span>.</p>
                <p>• <span className="text-yellow-300 font-bold">Wave 2 &amp; Power-Ups:</span> Grants <span className="text-amber-300 font-bold">3X Triple Fire</span> for <span className="text-yellow-400 font-bold">10 seconds</span> before reverting back to 1X.</p>
                <p>• <span className="text-yellow-400 font-bold">Wave 6:</span> Sector 1 Boss fight! Defeating grants <span className="text-amber-300 font-bold">100 Coins</span>.</p>
                <p>• <span className="text-yellow-400 font-bold">Waves 12 &amp; 18:</span> Sector Bosses granting <span className="text-amber-300 font-bold">100 Coins</span> each.</p>
                <p>• <span className="text-rose-400 font-bold">Wave 21:</span> ⚠️ <b>THE OMEGA MOTHER-SHIP!</b> Extremely difficult final boss granting <span className="text-amber-300 font-bold">200 Coins</span> &amp; Supreme Victory!</p>
              </div>

              <div className="border-b border-zinc-800 pb-3">
                <p className="font-bold text-cyan-300 font-arcade text-xs mb-1">🛒 CYBER HANGAR SHOP</p>
                <p>• Enemies <span className="text-rose-400 font-bold">never drop shield or health</span>.</p>
                <p>• Spend Bounty Coins in the Lobby Shop to upgrade Shield &amp; Hull up to Level 20!</p>
              </div>

              <div>
                <p className="font-bold text-cyan-300 font-arcade text-xs mb-1">🕹️ CONTROLS</p>
                <p>• Desktop: <span className="text-white font-bold">WASD / Arrows</span> to move, <span className="text-white font-bold">Spacebar</span> to shoot, <span className="text-white font-bold">B</span> for EMP Bomb.</p>
                <p>• Mobile: <span className="text-white font-bold">Touch &amp; Drag</span> ship to steer with automatic fire.</p>
              </div>
            </div>

            <button
              onClick={() => setShowControls(false)}
              className="mt-6 w-full py-3 bg-cyan-500 hover:bg-cyan-400 text-black font-arcade text-xs font-bold rounded transition-all cursor-pointer"
            >
              CONFIRM &amp; RETURN
            </button>
          </div>
        </div>
      )}

      {/* 9. PAUSE MODAL */}
      {gameState === 'paused' && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-black/85 backdrop-blur-md p-6 text-center">
          <div className="max-w-xs w-full bg-[#0a0d18] border-2 border-cyan-500 p-6 rounded-md box-glow-cyan">
            <h2 className="font-arcade text-lg text-cyan-400 mb-6 tracking-widest">
              SIMULATION PAUSED
            </h2>

            <div className="flex flex-col gap-3">
              <button
                onClick={handleTogglePause}
                className="w-full py-3 bg-cyan-500 hover:bg-cyan-400 text-black font-arcade text-xs font-bold rounded transition-all cursor-pointer"
              >
                RESUME COMBAT
              </button>

              <button
                onClick={handleToggleSound}
                className="w-full py-2.5 bg-black/60 border border-cyan-500/40 hover:border-cyan-400 text-cyan-300 font-arcade text-xs rounded transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                <span>AUDIO: {isMuted ? 'MUTED' : 'ON'}</span>
              </button>

              <button
                onClick={handleStartGame}
                className="w-full py-2.5 bg-zinc-900/80 border border-zinc-700 hover:border-zinc-500 text-zinc-300 font-arcade text-xs rounded transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>RESTART MISSION</span>
              </button>

              <button
                onClick={handleReturnToLobby}
                className="w-full py-2.5 bg-rose-950/40 border border-rose-500/50 hover:bg-rose-900/50 text-rose-300 font-arcade text-xs rounded transition-all cursor-pointer"
              >
                ABORT TO BASE
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 10. VICTORY SCREEN (Defeating Wave 21 Omega Boss!) */}
      {gameState === 'victory' && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-black/90 backdrop-blur-md p-6 text-center">
          <div className="max-w-md w-full bg-[#0d0714] border-2 border-amber-400 p-6 sm:p-8 rounded-md box-glow-amber">
            <Trophy className="w-14 h-14 text-amber-400 mx-auto mb-3 animate-bounce" />
            <h2 className="font-arcade text-xl sm:text-2xl text-amber-400 glow-amber mb-2">
              OMEGA BOSS PURGED!
            </h2>
            <p className="font-arcade text-[10px] sm:text-xs text-cyan-300 mb-6">
              SUPREME COMMANDER VICTORY · GALAXY SECURED
            </p>

            <div className="inline-block bg-amber-500/20 border border-amber-400 text-amber-300 font-arcade text-xs px-4 py-2 rounded mb-5 animate-pulse">
              ★ +200 GRAND BOUNTY COINS CLAIMED! ★
            </div>

            <div className="grid grid-cols-2 gap-3 mb-6 bg-black/60 p-4 rounded border border-zinc-800 text-left">
              <div>
                <span className="font-arcade text-[10px] text-zinc-400 block">FINAL SCORE</span>
                <span className="font-cyber font-black text-xl text-cyan-300 tabular-nums">
                  {endStats.finalScore.toLocaleString()}
                </span>
              </div>
              <div>
                <span className="font-arcade text-[10px] text-zinc-400 block">PILOT RANK</span>
                <span className="font-cyber font-black text-xl text-amber-400">
                  {endStats.rank}
                </span>
              </div>
              <div>
                <span className="font-arcade text-[10px] text-zinc-400 block">TOTAL COINS</span>
                <span className="font-mono text-sm text-amber-300 font-bold flex items-center gap-1">
                  <Coins className="w-3.5 h-3.5 text-amber-400" />
                  {hud.coins}
                </span>
              </div>
              <div>
                <span className="font-arcade text-[10px] text-zinc-400 block">SECTOR CLEARED</span>
                <span className="font-mono text-sm text-zinc-200">
                  WAVE 21 (OMEGA)
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <button
                onClick={() => {
                  setGameState('lobby');
                  engineRef.current?.reloadUpgrades();
                  setShowShop(true);
                }}
                className="w-full py-4 bg-amber-400 hover:bg-amber-300 text-black font-arcade text-xs sm:text-sm font-bold rounded transition-all box-glow-amber cursor-pointer"
              >
                VISIT HANGAR SHOP
              </button>
              <button
                onClick={handleStartGame}
                className="w-full py-3 bg-cyan-500 hover:bg-cyan-400 text-black font-arcade text-xs font-bold rounded transition-all box-glow-cyan cursor-pointer"
              >
                PLAY AGAIN
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 11. GAME OVER SCREEN */}
      {gameState === 'gameover' && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-black/90 backdrop-blur-md p-6 text-center">
          <div className="max-w-md w-full bg-[#0d0714] border-2 border-rose-500/80 p-6 sm:p-8 rounded-md box-glow-magenta">
            <h2 className="font-arcade text-xl sm:text-2xl text-rose-500 glow-magenta mb-2">
              VESSEL COMPROMISED
            </h2>
            <p className="font-arcade text-[10px] sm:text-xs text-zinc-400 mb-6">
              M.I.A. IN HOSTILE SECTOR
            </p>

            {endStats.isNewHigh && (
              <div className="inline-block bg-amber-500/20 border border-amber-400 text-amber-300 font-arcade text-xs px-3 py-1 rounded mb-4 animate-bounce">
                ★ NEW HIGH SCORE RECORD! ★
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 mb-6 bg-black/60 p-4 rounded border border-zinc-800 text-left">
              <div>
                <span className="font-arcade text-[10px] text-zinc-400 block">FINAL SCORE</span>
                <span className="font-cyber font-black text-xl text-cyan-300 tabular-nums">
                  {endStats.finalScore.toLocaleString()}
                </span>
              </div>
              <div>
                <span className="font-arcade text-[10px] text-zinc-400 block">SECTOR WAVE</span>
                <span className="font-mono text-sm text-zinc-200">
                  WAVE {endStats.waveReached}
                </span>
              </div>
              <div>
                <span className="font-arcade text-[10px] text-zinc-400 block">PURGED HOSTILES</span>
                <span className="font-mono text-sm text-zinc-200">
                  {endStats.enemiesKilled} SHIPS
                </span>
              </div>
              <div>
                <span className="font-arcade text-[10px] text-zinc-400 block">BOUNTY COINS</span>
                <span className="font-mono text-sm text-amber-300 font-bold flex items-center gap-1">
                  <Coins className="w-3.5 h-3.5 text-amber-400" />
                  {hud.coins}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <button
                onClick={() => {
                  setGameState('lobby');
                  engineRef.current?.reloadUpgrades();
                  setShowShop(true);
                }}
                className="w-full py-3.5 bg-amber-500 hover:bg-amber-400 text-black font-arcade text-xs sm:text-sm font-bold rounded transition-all box-glow-amber cursor-pointer"
              >
                UPGRADE IN SHOP (🪙 {hud.coins})
              </button>
              <button
                onClick={handleStartGame}
                className="w-full py-3.5 bg-cyan-500 hover:bg-cyan-400 text-black font-arcade text-xs font-bold rounded transition-all box-glow-cyan active:scale-95 cursor-pointer"
              >
                RE-DEPLOY FIGHTER
              </button>
              <button
                onClick={handleReturnToLobby}
                className="w-full py-2.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 font-arcade text-xs rounded transition-all cursor-pointer"
              >
                RETURN TO LOBBY
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

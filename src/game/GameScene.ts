import { isViewHidden, onPauseRequest } from '../platform/platform';
import Phaser from 'phaser';
import { PlayerMovement } from './PlayerMovement';
import { artImage, drawStage, Performer } from './art';
import { ARENA, setupArenaCamera, shakeArena } from './viewport';
import { GameState } from './logic/GameState';
import { MetaProgress } from './logic/MetaProgress';
import { CriticManager } from './entities/CriticManager';
import { BonusManager } from './entities/BonusManager';
import { AudioSystem } from './audio/AudioSystem';
import { ParticleManager } from './vfx/ParticleManager';
import { UIManager } from './ui/UIManager';
import { DebugPanel } from './ui/DebugPanel';
import { TouchControls } from './ui/TouchControls';
import { GAME_CONFIG, type BeatRating } from './logic/rules';
import { track, nextRunNumber } from '../analytics';

export class GameScene extends Phaser.Scene {
  private runSource = 'menu';
  private state!: GameState;
  private particles!: ParticleManager;
  private ui!: UIManager;
  private bonusManager!: BonusManager;
  private debugPanel?: DebugPanel;
  private touch!: TouchControls;

  private showman!: Performer;
  private rhythmRing!: Phaser.GameObjects.Arc;
  private shrinkingRing!: Phaser.GameObjects.Arc;
  private spotlight!: Phaser.GameObjects.Image;
  private critics!: CriticManager;

  private spotlightPointer!: Phaser.GameObjects.Text | null;
  private slowMoVignette!: Phaser.GameObjects.Rectangle;

  private movement!: PlayerMovement;
  private spaceKey!: Phaser.Input.Keyboard.Key;
  private pauseKeyP!: Phaser.Input.Keyboard.Key;
  private pauseKeyEsc!: Phaser.Input.Keyboard.Key;
  private casualModeKey!: Phaser.Input.Keyboard.Key;
  private menuKey!: Phaser.Input.Keyboard.Key;

  private respawnTimer = 0;
  private ringFeedbackTimer = 0;
  private wasInWindow = false;
  private canRestart = false;
  private lastTouchMode = false;

  constructor() {
    super('GameScene');
  }

  init(data?: { source?: string }): void {
    this.runSource = data?.source ?? 'menu';
  }

  create(): void {
    setupArenaCamera(this);
    this.state = new GameState();
    this.trackRunStart();
    this.createGameSystems();
    this.resetSceneTimers();
    this.createStage();
    this.setupPlayerControls();
    this.listenForMenuChoices();
    const unsubscribe = onPauseRequest(() => {
      if (this.state.phase === 'PLAYING') this.togglePauseState();
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsubscribe);
  }

  private trackRunStart(): void {
    const upgrades = MetaProgress.load().upgrades;
    const upgradeLevels = `L${upgrades.extraLife}_M${upgrades.magnet}_B${upgrades.bonusMaster}_R${upgrades.rhythmGrace}`;
    track('run_started', {
      run_id: this.state.runId,
      source: this.runSource,
      run_number: nextRunNumber(),
      style_id: this.state.mods.styleId,
      upgrades_levels: upgradeLevels,
    });
  }

  private createGameSystems(): void {
    this.particles = new ParticleManager(this);
    this.critics = new CriticManager(this);
    this.bonusManager = new BonusManager(this);
    this.ui = new UIManager(this);
    if (GAME_CONFIG.DEBUG) this.debugPanel = new DebugPanel(this);

    this.touch = new TouchControls(this, {
      onPauseToggle: () => this.togglePauseState(),
      onModeToggle: () => this.toggleCasualState(),
    });
    this.lastTouchMode = this.touch.isActive;
    this.ui.setTouchMode(this.touch.isActive);

    // Применяем мета-модификаторы (жизни и стартовый хайп) к HUD
    this.ui.updateLives(this.state.lives, this.state.maxLives);
    this.ui.updateScore(this.state);
    this.ui.updatePhase(this.state.currentStage, this.state.spotlightsCaught);
  }

  private resetSceneTimers(): void {
    this.respawnTimer = 0;
    this.ringFeedbackTimer = 0;
    this.wasInWindow = false;
    this.canRestart = false;
  }

  private createStage(): void {
    const { width, height } = ARENA;
    drawStage(this);

    this.slowMoVignette = this.add.rectangle(width / 2, height / 2, width, height, 0x0284c7, 0)
        .setDepth(1.2);

    this.spotlight = artImage(this, width * 0.78, height * 0.5, 'SPOTLIGHT', 62);

    this.spotlightPointer = this.add.text(this.spotlight.x, this.spotlight.y + 44, '★ К СВЕТУ! ★', {
      fontFamily: "'Jost', sans-serif",
      fontSize: '14px',
      color: '#fef08a',
      fontStyle: 'bold',
    }).setOrigin(0.5);

    this.showman = new Performer(this, width * 0.25, height * 0.5, this.state.mods.styleId);

    this.rhythmRing = this.add.circle(this.showman.x, this.showman.y, 36, 0xfbbf24, 0.08);
    this.rhythmRing.setStrokeStyle(2, 0xfbbf24, 0.45).setDepth(1.9);

    this.shrinkingRing = this.add.circle(this.showman.x, this.showman.y, 36, 0xffffff, 0);
    this.shrinkingRing.setStrokeStyle(2, 0xffffff, 0.85).setDepth(1.9);

    this.critics.spawnFirstCriticWithHint();
  }

  private setupPlayerControls(): void {
    this.movement = new PlayerMovement(this.input.keyboard!, this.touch, this.showman, this.particles, {
      left: 24, right: ARENA.width - 24, top: 76, bottom: ARENA.height - 45,
    });
    this.spaceKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.pauseKeyP = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.P);
    this.pauseKeyEsc = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
    this.casualModeKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.C);
    this.menuKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.M);

    this.input.keyboard!.addCapture([
      Phaser.Input.Keyboard.KeyCodes.SPACE,
      Phaser.Input.Keyboard.KeyCodes.UP,
      Phaser.Input.Keyboard.KeyCodes.DOWN,
      Phaser.Input.Keyboard.KeyCodes.LEFT,
      Phaser.Input.Keyboard.KeyCodes.RIGHT,
    ]);

    this.input.keyboard!.once('keydown', () => AudioSystem.warmup());
  }

  private listenForMenuChoices(): void {
    this.events.on('resume-requested', () => {
      if (this.state.phase === 'PAUSED') this.togglePauseState();
    });

    this.events.on('endless-finish', () => this.finishEndless());

    this.events.on('victory-finish', () => {
      if (this.state.phase !== 'VICTORY_CHOICE') return;
      track('victory_reached', {
        run_id: this.state.runId,
        choice: 'finish',
        applause: this.state.applause,
        duration_sec: Math.round(this.state.gameTime),
      });
      this.settleRun('victory_exit');
      this.scene.start('MenuScene');
    });

    this.events.on('victory-continue', () => {
      if (this.state.phase !== 'VICTORY_CHOICE') return;
      track('victory_reached', {
        run_id: this.state.runId,
        choice: 'endless_bish',
        applause: this.state.applause,
        duration_sec: Math.round(this.state.gameTime),
      });
      this.state.isEndlessBish = true;
      this.state.phase = 'PLAYING';
      this.touch.setGameplayVisible(true);
      this.ui.updateScore(this.state);
      this.ui.showPhaseAlert(4);
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.events.off('resume-requested');
      this.events.off('endless-finish');
      this.events.off('victory-finish');
      this.events.off('victory-continue');
    });
  }

  private readonly readDebugMetrics = () => ({
    bpm: this.state.getCurrentBpm(),
    beatWindowMs: this.state.getCurrentBeatWindow() * 1000,
    enemiesCount: this.critics.count,
    particlesActive: this.particles.activeCount,
    particlesPool: this.particles.poolSize,
    stage: this.state.currentStage,
    act: this.state.act,
    hype: this.state.hype,
    isCasual: this.state.isCasualMode,
  });

  update(_time: number, delta: number): void {
    const seconds = Math.min(delta / 1000, 0.05);

    this.debugPanel?.update(seconds, this.readDebugMetrics);

    if (this.touch.isActive !== this.lastTouchMode) {
      this.lastTouchMode = this.touch.isActive;
      this.ui.setTouchMode(this.touch.isActive);
    }

    if (
        Phaser.Input.Keyboard.JustDown(this.pauseKeyP) ||
        Phaser.Input.Keyboard.JustDown(this.pauseKeyEsc)
    ) {
      this.togglePauseState();
    }

    const menuPressed = Phaser.Input.Keyboard.JustDown(this.menuKey);
    if (this.state.phase === 'PAUSED' || this.state.phase === 'VICTORY_CHOICE') {
      if (menuPressed) this.finishEndless();
      this.touch.update(false, false);
      return;
    }

    if (this.state.phase === 'GAME_OVER') {
      this.updateGameOverScreen(seconds, menuPressed);
      return;
    }

    this.respawnCriticIfNeeded(seconds);
    if (Phaser.Input.Keyboard.JustDown(this.casualModeKey)) {
      this.toggleCasualState();
    }

    this.updateStatusEffects(seconds);
    this.handleRhythm(seconds);
    this.handleMovement(seconds);
    this.updateCritics(seconds);
    if (this.state.runSettled) return;
    this.bonusManager.update(seconds);
    this.checkBonusCollision();
    this.particles.update(seconds);
    this.checkSpotlightCollision();
  }

  private updateGameOverScreen(seconds: number, menuPressed: boolean): void {
    this.particles.update(seconds);
    this.touch.setGameplayVisible(false);
    if (!this.canRestart) return;

    if (Phaser.Input.Keyboard.JustDown(this.spaceKey)) {
      this.scene.restart({ source: 'retry_space' });
    } else if (menuPressed) {
      this.scene.start('MenuScene');
    }
  }

  private respawnCriticIfNeeded(seconds: number): void {
    if (this.critics.count > 0) {
      this.respawnTimer = 0;
      return;
    }

    this.respawnTimer += seconds;
    if (this.respawnTimer >= 1.5) {
      this.critics.spawnSingleCritic(this.state.currentStage, this.state.isCasualMode);
      this.respawnTimer = 0;
    }
  }

  private updateStatusEffects(seconds: number): void {
    if (this.state.invulnerableTimer > 0) {
      this.state.invulnerableTimer -= seconds;
      this.showman.setAlpha(Math.sin(this.time.now * 0.03) > 0 ? 0.62 : 1);
    } else {
      this.showman.setAlpha(1);
    }

    this.slowMoVignette.setAlpha(this.state.isSlowMo ? 0.18 : 0);
    this.ui.updateSlowMo(this.state.slowMoTimer);
  }

  private togglePauseState(): void {
    if (this.state.phase === 'GAME_OVER' || this.state.phase === 'VICTORY_CHOICE') return;
    if (this.state.phase === 'PAUSED' && isViewHidden()) return;
    const isPaused = this.state.togglePause();
    if (!isPaused) AudioSystem.resume();
    this.ui.setPauseVisible(isPaused, this.state.isEndlessBish, this.state.rewardPreview);
    this.touch.setGameplayVisible(!isPaused);
  }

  private finishEndless(): void {
    if (this.state.phase !== 'PAUSED' || !this.state.isEndlessBish) return;
    this.settleRun('endless_exit');
    this.scene.start('MenuScene');
  }

  private toggleCasualState(): void {
    if (this.state.phase !== 'PLAYING') return;
    const isCasual = this.state.toggleCasualMode();
    if (isCasual) this.state.usedCasualInRun = true;
    track('casual_mode_toggled', {
      run_id: this.state.runId,
      enabled: isCasual,
      stage: this.state.currentStage,
    });
    this.ui.updateMode(isCasual);
    this.touch.updateModeLabel(isCasual);
    this.ui.showRhythmFeedback(
        isCasual ? 'РЕЖИМ РЕПЕТИЦИИ ВКЛЮЧЕН' : 'ШОУ (СТАНДАРТ)',
        isCasual ? '#22c55e' : '#facc15'
    );
  }

  private handleRhythm(seconds: number): void {
    const tick = this.state.updateBeat(seconds);
    const beatTime = 60 / this.state.getCurrentBpm();
    const windowRatio = this.state.getCurrentBeatWindow() / beatTime;
    const inWindow = this.state.evaluateBeat().hit;

    const scale = 2.2 - tick.progress * 1.2;
    this.shrinkingRing.setScale(scale);
    this.shrinkingRing.setAlpha(0.25 + tick.progress * 0.75);

    this.ui.updateBeatBar(tick.progress, windowRatio, inWindow, tick.isBeat);
    this.touch.update(inWindow, tick.isBeat);

    if (this.ringFeedbackTimer > 0) {
      this.ringFeedbackTimer -= seconds;
    } else if (inWindow !== this.wasInWindow) {
      this.wasInWindow = inWindow;
      if (inWindow) {
        this.rhythmRing.setStrokeStyle(3, 0x4ade80, 1);
        this.shrinkingRing.setStrokeStyle(3, 0xfef08a, 1);
      } else {
        this.rhythmRing.setStrokeStyle(2, 0xfbbf24, 0.45);
        this.shrinkingRing.setStrokeStyle(2, 0xffffff, 0.85);
      }
    }

    if (tick.isBeat) {
      if (tick.isKick) AudioSystem.kick();
      else AudioSystem.tambourine();

      this.critics.onBeat(tick.isKick);

      this.tweens.killTweensOf(this.rhythmRing);
      this.rhythmRing.setScale(1.15);
      this.tweens.add({ targets: this.rhythmRing, scale: 1, duration: 140 });

      this.tweens.killTweensOf(this.showman);
      this.showman.setScale(1);
      this.tweens.add({
        targets: this.showman,
        scaleX: 1.22,
        scaleY: 0.82,
        yoyo: true,
        duration: 110,
        ease: 'Quad.easeInOut',
      });
    }

    this.rhythmRing.setPosition(this.showman.x, this.showman.y);
    this.shrinkingRing.setPosition(this.showman.x, this.showman.y);
  }

  private handleMovement(seconds: number): void {
    const dashPressed = Phaser.Input.Keyboard.JustDown(this.spaceKey) || this.touch.consumeDashPressed();
    if (dashPressed && !this.movement.isDashing) this.tryDash();
    this.movement.update(seconds, GAME_CONFIG.playerSpeed * this.state.mods.speedMult);
  }

  private tryDash(): void {
    const beat = this.state.evaluateBeat();
    this.state.recordDashAttempt(beat.hit);
    this.ringFeedbackTimer = 0.16;

    if (beat.hit) {
      this.movement.startDash(GAME_CONFIG.onBeatDashDuration + this.state.mods.dashDurationBonus);
      this.rewardOnBeatDash(beat.rating);
    } else if (this.state.isCasualMode) {
      this.movement.startDash(GAME_CONFIG.casualMissDashDuration + this.state.mods.dashDurationBonus);
      this.ui.showRhythmFeedback('БЕЗОПАСНЫЙ ШАГ', '#22c55e');
    } else {
      this.shrinkingRing.setStrokeStyle(2, 0xef4444, 0.9);
      this.ui.showRhythmFeedback(`${beat.rating}!`, '#ef4444');
    }
  }

  private rewardOnBeatDash(rating: BeatRating): void {
    AudioSystem.perfectChime();
    const earned = this.state.registerHitOnBeatBonus();
    const bonus = GAME_CONFIG.onBeatPoints * this.state.hype;
    const perfect = rating === 'ОТЛИЧНО';
    this.shrinkingRing.setStrokeStyle(3, perfect ? 0xfacc15 : 0x4ade80, 1);
    this.ui.showRhythmFeedback(`${rating}! +${bonus}`, perfect ? '#facc15' : '#4ade80');

    if (earned) {
      this.ui.showFloatingScore(this.showman.x, this.showman.y, bonus);
      this.ui.updateScore(this.state);
    } else {
      this.ui.showRhythmFeedback('★ К СОФИТУ! ★', '#fbbf24');
    }
    shakeArena(this, 70, 0.01);
  }

  private updateCritics(seconds: number): void {
    this.critics.update(seconds, this.showman.x, this.showman.y, this.time.now, this.state.isSlowMo);

    const isLethal = this.movement.canHitCritic;
    const collision = this.critics.checkPlayerCollision(this.showman.x, this.showman.y, isLethal);

    if (collision.playerKilled && this.state.invulnerableTimer <= 0) {
      const damage = this.state.takeDamage();
      AudioSystem.damageSound();
      this.ui.updateLives(damage.remainingLives, this.state.maxLives);
      this.ui.updateScore(this.state);

      if (!damage.survives) {
        this.finishDefeat();
        return;
      }
      this.cameras.main.flash(220, 225, 29, 72, false);
      shakeArena(this, 120, 0.015);
      this.ui.showRhythmFeedback('ОШИБКА! ЗАЛ НЕДОВОЛЕН', '#ef4444');
    }

    if (collision.armorBrokenAt) {
      this.particles.createConfettiExplosion(collision.armorBrokenAt.x, collision.armorBrokenAt.y);
      AudioSystem.perfectChime();
      this.state.registerArmorBroken();
      this.ui.updateScore(this.state);
      this.ui.showFloatingText(collision.armorBrokenAt.x, collision.armorBrokenAt.y, 'БРОНЯ СБИТА!', '#c084fc');
      shakeArena(this, 90, 0.01);
    }

    if (collision.defeatedAt) {
      this.particles.createConfettiExplosion(collision.defeatedAt.x, collision.defeatedAt.y);
      this.state.registerCriticDefeated();
      this.ui.updateScore(this.state);
      shakeArena(this, 120, 0.015);

      this.bonusManager.trySpawnFromCritic(
          collision.defeatedAt.x,
          collision.defeatedAt.y,
          this.state.lives,
          this.state.maxLives,
          this.state.mods.bonusDropBonus
      );
    }
  }

  private finishDefeat(): void {
    const earned = this.settleRun(this.state.isEndlessBish ? 'defeat_in_endless' : 'defeat');
    this.particles.createConfettiExplosion(this.showman.x, this.showman.y);
    this.showman.setVisible(false);
    this.rhythmRing.setVisible(false);
    this.shrinkingRing.setVisible(false);
    this.cameras.main.flash(350, 255, 255, 255, false);
    shakeArena(this, 300, 0.03);

    this.time.delayedCall(1000, () => {
      this.canRestart = true;
      this.ui.showGameOver(
          this.state.applause,
          this.getRomanAct(this.state.act),
          this.state.bestApplause,
          earned
      );
    });
  }

  private checkBonusCollision(): void {
    const pickup = this.bonusManager.checkCollision(
        this.showman.x,
        this.showman.y,
        this.state.mods.pickupRadiusBonus
    );
    if (!pickup) return;

    AudioSystem.bonusChime();
    this.particles.createConfettiExplosion(pickup.x, pickup.y);

    if (pickup.type === 'SLOW_MO') {
      this.state.activateSlowMo();
      AudioSystem.slowMoSound();
      this.ui.showRhythmFeedback('⌛ ВРЕМЯ ЗАМЕРЛО!', '#38bdf8');
      this.cameras.main.flash(180, 56, 189, 248, false);
    } else if (pickup.type === 'HEAL') {
      const healed = this.state.heal(1);
      this.ui.updateLives(this.state.lives, this.state.maxLives);
      this.ui.showRhythmFeedback(healed ? '❤️ БИС! +1 ЖИЗНЬ' : '❤️ ПОЛНОЕ ЗДОРОВЬЕ', '#f43f5e');
      this.cameras.main.flash(180, 244, 63, 94, false);
    } else if (pickup.type === 'SHOCKWAVE') {
      AudioSystem.shockwaveSound();
      const destroyed = this.critics.triggerShockwave(this.showman.x, this.showman.y, 250);
      destroyed.forEach(pos => {
        this.particles.createConfettiExplosion(pos.x, pos.y);
        this.state.registerCriticDefeated();
      });
      this.ui.updateScore(this.state);
      shakeArena(this, 200, 0.025);
      this.ui.showRhythmFeedback('⚡ ОВАЦИЯ! ЗАЛ В ВОСТОРГЕ', '#facc15');
    }
  }

  private checkSpotlightCollision(): void {
    const distance = Phaser.Math.Distance.Between(this.showman.x, this.showman.y, this.spotlight.x, this.spotlight.y);
    const withinReach = distance < 36 + this.state.mods.pickupRadiusBonus;
    if (!withinReach) return;

    AudioSystem.spotlightChime();

    const result = this.state.registerSpotlightCaught();
    this.ui.updatePhase(this.state.currentStage, this.state.spotlightsCaught);
    this.ui.updateScore(this.state);

    if (this.state.currentStage === 1) {
      const left = GAME_CONFIG.phase2TargetSpotlights - this.state.spotlightsCaught;
      const msg = left === 1
          ? 'ЕЩЁ 1 СОФИТ ДО ФАЗЫ 2!'
          : `СОФИТ ${this.state.spotlightsCaught}/${GAME_CONFIG.phase2TargetSpotlights}`;
      this.ui.showFloatingText(this.spotlight.x, this.spotlight.y, msg, '#fef08a');
    }

    if (result.phaseSwitched) {
      this.enterNextPhase();
    }

    if (this.spotlightPointer) {
      this.spotlightPointer.destroy();
      this.spotlightPointer = null;
    }

    this.particles.createConfettiExplosion(this.spotlight.x, this.spotlight.y);
    this.cameras.main.flash(90, 254, 240, 138, false);

    this.spotlight.setPosition(
        Phaser.Math.Between(80, ARENA.width - 80),
        Phaser.Math.Between(110, ARENA.height - 95)
    );

    const maxEnemies = Math.min(6, 2 + this.state.act);
    if (this.critics.count < maxEnemies) {
      this.critics.spawnSingleCritic(this.state.currentStage, this.state.isCasualMode);
    }

    if (result.isNewAct) {
      this.ui.updateAct(this.getRomanAct(this.state.act));
      this.cameras.main.flash(200, 217, 119, 6, false);
    }
  }

  private enterNextPhase(): void {
    track(`phase_${this.state.currentStage}_reached`, {
      run_id: this.state.runId,
      duration_sec: Math.round(this.state.gameTime),
    });

    if (this.state.currentStage === 4 && !this.state.victoryReached) {
      this.state.victoryReached = true;
      this.state.phase = 'VICTORY_CHOICE';
      this.touch.setGameplayVisible(false);
      this.particles.createConfettiExplosion(this.showman.x, this.showman.y);
      this.ui.updateScore(this.state);
      this.ui.showVictoryChoice(this.state.applause, this.state.rewardPreview);
    } else {
      this.ui.showPhaseAlert(this.state.currentStage);
    }
  }

  private getRomanAct(act: number): string {
    const romans = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
    return romans[act - 1] || act.toString();
  }

  private settleRun(outcome: 'defeat' | 'defeat_in_endless' | 'victory_exit' | 'endless_exit'): number {
    // Клик и клавиша могут сработать до смены сцены. Начисляем награду один раз.
    if (this.state.runSettled) return 0;
    this.state.runSettled = true;
    this.state.triggerGameOver();

    track('game_over', {
      run_id: this.state.runId,
      stage: this.state.currentStage,
      act: this.state.act,
      spotlights_caught: this.state.spotlightsCaught,
      applause: this.state.applause,
      duration_sec: Math.round(this.state.gameTime),
      outcome,
      dashes_total: this.state.dashesTotal,
      dashes_on_beat: this.state.dashesOnBeat,
      used_casual: this.state.usedCasualInRun,
    });
    return MetaProgress.rewardRun(this.state.applause, this.state.victoryReached, this.state.isEndlessBish);
  }
}

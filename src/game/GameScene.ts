import Phaser from 'phaser';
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
import { GAME_CONFIG } from './logic/rules';
import { track, nextRunNumber } from '../analytics';

export class GameScene extends Phaser.Scene {
  private state!: GameState;
  private particles!: ParticleManager;
  private ui!: UIManager;
  private bonusManager!: BonusManager;
  private debugPanel!: DebugPanel;
  private touch!: TouchControls;

  private showman!: Performer;
  private rhythmRing!: Phaser.GameObjects.Arc;
  private shrinkingRing!: Phaser.GameObjects.Arc;
  private spotlight!: Phaser.GameObjects.Image;
  private critics!: CriticManager;

  private spotlightPointer!: Phaser.GameObjects.Text | null;
  private slowMoVignette!: Phaser.GameObjects.Rectangle;

  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: Record<'up' | 'down' | 'left' | 'right', Phaser.Input.Keyboard.Key>;
  private spaceKey!: Phaser.Input.Keyboard.Key;
  private pauseKeyP!: Phaser.Input.Keyboard.Key;
  private pauseKeyEsc!: Phaser.Input.Keyboard.Key;
  private keyC!: Phaser.Input.Keyboard.Key;
  private keyM!: Phaser.Input.Keyboard.Key;

  private isDashing = false;
  private dashTimer = 0;
  private dashGraceTimer = 0;
  private lastMoveDir = { x: 1, y: 0 };

  private respawnTimer = 0;
  private ringFeedbackTimer = 0;
  private wasInWindow = false;
  private wasLethal = false;
  private canRestart = false;
  private lastTouchMode = false;

  constructor() {
    super('GameScene');
  }

  private runSource = 'menu';

  init(data?: { source?: string }): void {
    this.runSource = data?.source ?? 'menu';
  }

  create(): void {
    setupArenaCamera(this);
    const { width, height } = ARENA;

    this.state = new GameState();
    const upg = MetaProgress.load().upgrades;
    const upgradesStr = `L${upg.extraLife}_M${upg.magnet}_B${upg.bonusMaster}_R${upg.rhythmGrace}`;
    track('run_started', {
      run_id: this.state.runId,
      source: this.runSource,
      run_number: nextRunNumber(),
      style_id: this.state.mods.styleId,
      upgrades_levels: upgradesStr,
    });
    this.particles = new ParticleManager(this);
    this.critics = new CriticManager(this);
    this.bonusManager = new BonusManager(this);
    this.ui = new UIManager(this);
    this.debugPanel = new DebugPanel(this);

    this.touch = new TouchControls(this, {
      onPauseToggle: () => this.togglePauseState(),
      onModeToggle: () => this.toggleCasualState(),
    });
    this.lastTouchMode = this.touch.isActive;
    this.ui.setTouchMode(this.touch.isActive);

    // Применяем мета-модификаторы (жизни и стартовый хайп) к HUD
    this.ui.updateLives(this.state.lives, this.state.maxLives);
    this.ui.updateScore(0, this.state.hype);
    this.ui.updatePhase(this.state.currentStage, this.state.spotlightsCaught);

    this.isDashing = false;
    this.dashTimer = 0;
    this.dashGraceTimer = 0;
    this.lastMoveDir = { x: 1, y: 0 };
    this.respawnTimer = 0;
    this.ringFeedbackTimer = 0;
    this.wasInWindow = false;
    this.wasLethal = false;
    this.canRestart = false;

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

    this.cursors = this.input.keyboard!.createCursorKeys();
    this.wasd = this.input.keyboard!.addKeys({
      up: Phaser.Input.Keyboard.KeyCodes.W,
      down: Phaser.Input.Keyboard.KeyCodes.S,
      left: Phaser.Input.Keyboard.KeyCodes.A,
      right: Phaser.Input.Keyboard.KeyCodes.D,
    }) as any;
    this.spaceKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.pauseKeyP = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.P);
    this.pauseKeyEsc = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
    this.keyC = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.C);
    this.keyM = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.M);

    this.input.keyboard!.addCapture([
      Phaser.Input.Keyboard.KeyCodes.SPACE,
      Phaser.Input.Keyboard.KeyCodes.UP,
      Phaser.Input.Keyboard.KeyCodes.DOWN,
      Phaser.Input.Keyboard.KeyCodes.LEFT,
      Phaser.Input.Keyboard.KeyCodes.RIGHT,
    ]);

    this.input.keyboard!.once('keydown', () => AudioSystem.warmup());

    // События паузы и победы
    this.events.on('resume-requested', () => {
      if (this.state.phase === 'PAUSED') this.togglePauseState();
    });

    this.events.on('victory-finish', () => {
      track('victory_reached', {
        run_id: this.state.runId,
        choice: 'finish',
        applause: this.state.applause,
        duration_sec: Math.round(this.state.gameTime),
      });
      this.sendGameOverAnalytics('victory_exit');
      MetaProgress.rewardRun(this.state.applause, true, false);
      this.scene.start('MenuScene');
    });

    this.events.on('victory-continue', () => {
      track('victory_reached', {
        run_id: this.state.runId,
        choice: 'endless_bish',
        applause: this.state.applause,
        duration_sec: Math.round(this.state.gameTime),
      });
      this.state.isEndlessBish = true;
      this.state.phase = 'PLAYING';
      this.touch.setGameplayVisible(true);
      this.ui.showPhaseAlert(4);
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.events.off('resume-requested');
      this.events.off('victory-finish');
      this.events.off('victory-continue');
    });

    this.setupAutoPauseOnHide();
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

    this.debugPanel.update(seconds, this.readDebugMetrics);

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

    if (this.state.phase === 'PAUSED' || this.state.phase === 'VICTORY_CHOICE') {
      this.touch.update(false, false);
      return;
    }

    if (this.state.phase === 'GAME_OVER') {
      this.particles.update(seconds);
      this.touch.setGameplayVisible(false);
      if (this.canRestart) {
        if (Phaser.Input.Keyboard.JustDown(this.spaceKey)) {
          this.scene.restart({ source: 'retry_space' });
        } else if (Phaser.Input.Keyboard.JustDown(this.keyM)) {
          this.scene.start('MenuScene');
        }
      }
      return;
    }

    if (this.critics.count === 0) {
      this.respawnTimer += seconds;
      if (this.respawnTimer >= 1.5) {
        this.critics.spawnSingleCritic(this.state.currentStage, this.state.isCasualMode);
        this.respawnTimer = 0;
      }
    } else {
      this.respawnTimer = 0;
    }

    if (Phaser.Input.Keyboard.JustDown(this.keyC)) {
      this.toggleCasualState();
    }

    if (this.state.invulnerableTimer > 0) {
      this.state.invulnerableTimer -= seconds;
      this.showman.setAlpha(Math.sin(this.time.now * 0.03) > 0 ? 0.62 : 1);
    } else {
      this.showman.setAlpha(1);
    }

    this.slowMoVignette.setAlpha(this.state.isSlowMo ? 0.18 : 0);
    this.ui.updateSlowMo(this.state.slowMoTimer);

    this.handleRhythm(seconds);
    this.handleMovement(seconds);
    this.updateCritics(seconds);
    this.bonusManager.update(seconds);
    this.checkBonusCollision();
    this.particles.update(seconds);
    this.checkSpotlightCollision();
  }

  private togglePauseState(): void {
    if (this.state.phase === 'GAME_OVER' || this.state.phase === 'VICTORY_CHOICE') return;
    const isPaused = this.state.togglePause();
    this.ui.setPauseVisible(isPaused);
    this.touch.setGameplayVisible(!isPaused);
  }

  private toggleCasualState(): void {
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

    if (dashPressed && !this.isDashing) {
      const evaluation = this.state.evaluateBeat();
      this.state.recordDashAttempt(evaluation.hit);
      const onBeat = evaluation.hit;
      this.ringFeedbackTimer = 0.16;

      if (onBeat || this.state.isCasualMode) {
        this.isDashing = true;
        this.dashGraceTimer = 0;
        this.dashTimer = (onBeat ? 0.20 : 0.16) + this.state.mods.dashDurationBonus;

        if (onBeat) {
          AudioSystem.perfectChime();
          const earned = this.state.registerHitOnBeatBonus();
          const bonus = 100 * this.state.hype;

          if (evaluation.rating === 'ОТЛИЧНО') {
            this.shrinkingRing.setStrokeStyle(3, 0xfacc15, 1);
            this.ui.showRhythmFeedback(`ОТЛИЧНО! +${bonus}`, '#facc15');
          } else {
            this.shrinkingRing.setStrokeStyle(3, 0x4ade80, 1);
            this.ui.showRhythmFeedback(`ХОРОШО! +${bonus}`, '#4ade80');
          }

          if (earned) {
            this.ui.showFloatingScore(this.showman.x, this.showman.y, bonus);
            this.ui.updateScore(this.state.applause, this.state.hype);
          } else {
            this.ui.showRhythmFeedback('★ К СОФИТУ! ★', '#fbbf24');
          }

          shakeArena(this, 70, 0.01);
        } else {
          this.ui.showRhythmFeedback('БЕЗОПАСНЫЙ ШАГ', '#22c55e');
        }
      } else {
        this.shrinkingRing.setStrokeStyle(2, 0xef4444, 0.9);
        const reason = evaluation.rating === 'РАНО' ? 'РАНО!' : 'ПОЗДНО!';
        this.ui.showRhythmFeedback(reason, '#ef4444');
      }
    }

    const dashSeconds = this.isDashing ? Math.min(seconds, this.dashTimer) : 0;
    if (this.isDashing) {
      this.dashTimer -= dashSeconds;
      this.particles.spawnDanceDust(this.showman.x, this.showman.y);
      if (this.dashTimer <= 0) {
        this.isDashing = false;
        this.dashGraceTimer = GAME_CONFIG.dashGraceDuration - (seconds - dashSeconds);
      }
    } else if (this.dashGraceTimer > 0) {
      this.dashGraceTimer -= seconds;
    }

    const isLethal = this.isDashing || this.dashGraceTimer > 0;
    if (isLethal !== this.wasLethal) {
      this.wasLethal = isLethal;
      this.showman.setDashing(isLethal);
    }

    let dx = 0;
    let dy = 0;
    if (this.cursors.left.isDown || this.wasd.left.isDown) dx -= 1;
    if (this.cursors.right.isDown || this.wasd.right.isDown) dx += 1;
    if (this.cursors.up.isDown || this.wasd.up.isDown) dy -= 1;
    if (this.cursors.down.isDown || this.wasd.down.isDown) dy += 1;

    if (dx === 0 && dy === 0) {
      dx = this.touch.moveX;
      dy = this.touch.moveY;
    }

    const moving = dx !== 0 || dy !== 0;
    if (moving) {
      const length = Math.hypot(dx, dy);
      this.lastMoveDir.x = dx / length;
      this.lastMoveDir.y = dy / length;
    }

    // Если рывок закончился посреди кадра, остаток времени идёт на обычный шаг.
    const walkDistance = moving ? (seconds - dashSeconds) * GAME_CONFIG.playerSpeed * this.state.mods.speedMult : 0;
    const distance = dashSeconds * GAME_CONFIG.dashSpeed + walkDistance;
    this.showman.x += this.lastMoveDir.x * distance;
    this.showman.y += this.lastMoveDir.y * distance;

    this.showman.x = Phaser.Math.Clamp(this.showman.x, 24, ARENA.width - 24);
    this.showman.y = Phaser.Math.Clamp(this.showman.y, 76, ARENA.height - 45);
  }

  private updateCritics(seconds: number): void {
    this.critics.update(seconds, this.showman.x, this.showman.y, this.time.now, this.state.isSlowMo);

    const isLethal = this.isDashing || this.dashGraceTimer > 0;
    const collision = this.critics.checkPlayerCollision(this.showman.x, this.showman.y, isLethal);

    if (collision.playerKilled && this.state.invulnerableTimer <= 0) {
      const damageResult = this.state.takeDamage();

      if (damageResult.tookDamage) {
        AudioSystem.damageSound();
        this.ui.updateLives(damageResult.remainingLives, this.state.maxLives);
        this.ui.updateScore(this.state.applause, this.state.hype);

        if (!damageResult.survives) {
          this.sendGameOverAnalytics(this.state.isEndlessBish ? 'defeat_in_endless' : 'defeat');
          this.particles.createConfettiExplosion(this.showman.x, this.showman.y);
          this.showman.setVisible(false);
          this.rhythmRing.setVisible(false);
          this.shrinkingRing.setVisible(false);
          this.cameras.main.flash(350, 255, 255, 255, false);
          shakeArena(this, 300, 0.03);

          const earned = MetaProgress.rewardRun(
              this.state.applause,
              this.state.victoryReached,
              this.state.isEndlessBish
          );

          this.time.delayedCall(1000, () => {
            this.canRestart = true;
            this.ui.showGameOver(
                this.state.applause,
                this.getRomanAct(this.state.act),
                this.state.bestApplause,
                earned
            );
          });
          return;
        }

        this.cameras.main.flash(220, 225, 29, 72, false);
        shakeArena(this, 120, 0.015);
        this.ui.showRhythmFeedback('ОШИБКА! ЗАЛ НЕДОВОЛЕН', '#ef4444');
      }
    }

    if (collision.armorBrokenAt) {
      this.particles.createConfettiExplosion(collision.armorBrokenAt.x, collision.armorBrokenAt.y);
      AudioSystem.perfectChime();
      this.state.registerArmorBroken();
      this.ui.updateScore(this.state.applause, this.state.hype);
      this.ui.showFloatingText(collision.armorBrokenAt.x, collision.armorBrokenAt.y, 'БРОНЯ СБИТА!', '#c084fc');
      shakeArena(this, 90, 0.01);
    }

    if (collision.defeatedAt) {
      this.particles.createConfettiExplosion(collision.defeatedAt.x, collision.defeatedAt.y);
      this.state.registerCriticDefeated();
      this.ui.updateScore(this.state.applause, this.state.hype);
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
      this.ui.updateScore(this.state.applause, this.state.hype);
      shakeArena(this, 200, 0.025);
      this.ui.showRhythmFeedback('⚡ ОВАЦИЯ! ЗАЛ В ВОСТОРГЕ', '#facc15');
    }
  }

  private checkSpotlightCollision(): void {
    const dist = Phaser.Math.Distance.Between(this.showman.x, this.showman.y, this.spotlight.x, this.spotlight.y);
    if (dist < 36 + this.state.mods.pickupRadiusBonus) {
      AudioSystem.spotlightChime();

      const result = this.state.registerSpotlightCaught();
      this.ui.updatePhase(this.state.currentStage, this.state.spotlightsCaught);
      this.ui.updateScore(this.state.applause, this.state.hype);

      if (this.state.currentStage === 1) {
        const left = GAME_CONFIG.phase2TargetSpotlights - this.state.spotlightsCaught;
        const msg = left === 1
            ? 'ЕЩЁ 1 СОФИТ ДО ФАЗЫ 2!'
            : `СОФИТ ${this.state.spotlightsCaught}/${GAME_CONFIG.phase2TargetSpotlights}`;
        this.ui.showFloatingText(this.spotlight.x, this.spotlight.y, msg, '#fef08a');
      }

      if (result.phaseSwitched) {
        track(`phase_${this.state.currentStage}_reached`, {
          run_id: this.state.runId,
          duration_sec: Math.round(this.state.gameTime),
        });

        if (this.state.currentStage === 4 && !this.state.victoryReached) {
          this.state.victoryReached = true;
          this.state.phase = 'VICTORY_CHOICE';
          this.touch.setGameplayVisible(false);
          this.particles.createConfettiExplosion(this.showman.x, this.showman.y);
          this.ui.showVictoryChoice(this.state.applause);
        } else {
          this.ui.showPhaseAlert(this.state.currentStage);
        }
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
  }

  private setupAutoPauseOnHide(): void {
    const pauseGame = () => {
      AudioSystem.suspend();
      if (this.state.phase === 'PLAYING') {
        this.togglePauseState();
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) pauseGame();
      else AudioSystem.resume();
    };

    const onWindowBlur = () => pauseGame();
    const onWindowFocus = () => AudioSystem.resume();

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('focus', onWindowFocus);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('focus', onWindowFocus);
    });
  }

  private getRomanAct(act: number): string {
    const romans = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
    return romans[act - 1] || act.toString();
  }

  private sendGameOverAnalytics(outcome: 'defeat' | 'defeat_in_endless' | 'victory_exit'): void {
    if (this.state.gameOverTracked) return;
    this.state.gameOverTracked = true;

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
  }

  private sendGameOverAnalytics(outcome: 'defeat' | 'defeat_in_endless' | 'victory_exit'): void {
    if (this.state.gameOverTracked) return;
    this.state.gameOverTracked = true;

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
  }
}
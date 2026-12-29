import { hudRightInset, isViewHidden, onPauseRequest } from '../platform/platform';
import { createMuteButton } from './ui/MuteButton';
import { storage } from '../utils/storage';
import Phaser from 'phaser';
import { PlayerMovement } from './PlayerMovement';
import { artImage, drawStage, Performer } from './art';
import { MetaProgress } from './logic/MetaProgress';
import { ARENA, setupArenaCamera, shakeArena } from './viewport';
import { AudioSystem } from './audio/AudioSystem';
import { ParticleManager } from './vfx/ParticleManager';
import { BeatBar } from './ui/BeatBar';
import { TouchControls } from './ui/TouchControls';
import { GAME_CONFIG, judgeBeat } from './logic/rules';
import { track } from '../analytics';

// Номера шагов также передаются в цели Метрики.
enum Step {
    Walk = 1,
    Rhythm = 2,
    HitCritic = 3,
    CollectSpotlight = 4,
    Finished = 5,
}

export class TutorialScene extends Phaser.Scene {
    private tutorialStartTime = 0;
    private tutorialTrackedFinish = false;

    private step: Step = Step.Walk;
    private stepTransitioning = false;
    private isPaused = false;

    private particles!: ParticleManager;
    private beatBar!: BeatBar;
    private touch!: TouchControls;

    private showman!: Performer;
    private rhythmRing!: Phaser.GameObjects.Arc;
    private shrinkingRing!: Phaser.GameObjects.Arc;
    private pauseOverlay!: Phaser.GameObjects.Container;

    private dummyCritic: Phaser.GameObjects.Image | null = null;
    private dummyLabel: Phaser.GameObjects.Text | null = null;
    private tutorialSpotlight: Phaser.GameObjects.Image | null = null;
    private spotlightLabel: Phaser.GameObjects.Text | null = null;

    private stepCards: Phaser.GameObjects.Container[] = [];
    private instructionText!: Phaser.GameObjects.Text;
    private warningText!: Phaser.GameObjects.Text;

    private movement!: PlayerMovement;
    private spaceKey!: Phaser.Input.Keyboard.Key;
    private escKey!: Phaser.Input.Keyboard.Key;

    private beatTimer = 0;
    private beatCounter = 0;
    private beatHitsCount = 0;

    private ringFeedbackTimer = 0;
    private wasInWindow = false;
    private touchCooldown = 0;
    private lastTouchActive = false;

    constructor() {
        super('TutorialScene');
    }

    create(): void {
        setupArenaCamera(this);
        this.particles = new ParticleManager(this);
        this.resetTutorial();
        this.createStage();
        this.createInstructions();
        this.setupControls();
        this.setStep(Step.Walk);
        createMuteButton(this);
        const unsubscribe = onPauseRequest(() => {
            if (!this.isPaused) this.togglePause();
        });
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsubscribe);

        this.tutorialStartTime = this.time.now;
        this.tutorialTrackedFinish = false;
        track('tutorial_started');
    }

    private resetTutorial(): void {
        this.step = Step.Walk;
        this.stepTransitioning = false;
        this.isPaused = false;
        this.stepCards = [];
        this.dummyCritic = null;
        this.dummyLabel = null;
        this.tutorialSpotlight = null;
        this.spotlightLabel = null;
        this.ringFeedbackTimer = 0;
        this.wasInWindow = false;
        this.touchCooldown = 0;
    }

    private createStage(): void {
        const { width, height } = ARENA;
        drawStage(this);
        this.showman = new Performer(this, width * 0.28, height * 0.56, MetaProgress.getRunModifiers().styleId);

        this.rhythmRing = this.add.circle(this.showman.x, this.showman.y, 36, 0xfbbf24, 0.08);
        this.rhythmRing.setStrokeStyle(2, 0xfbbf24, 0.5).setDepth(1.9);

        this.shrinkingRing = this.add.circle(this.showman.x, this.showman.y, 36, 0xffffff, 0);
        this.shrinkingRing.setStrokeStyle(2, 0xffffff, 0.85).setDepth(1.9);
    }

    private createInstructions(): void {
        const { width, height } = ARENA;
        this.createHeaderCards(width);

        this.instructionText = this.add.text(width / 2, height * 0.25, '', {
            fontFamily: "'Jost', sans-serif",
            fontSize: '22px',
            color: '#fef08a',
            fontStyle: 'bold',
            align: 'center',
            lineSpacing: 6,
            wordWrap: { width: width - 80 },
        }).setOrigin(0.5).setDepth(10);

        this.warningText = this.add.text(width / 2, height * 0.37, '', {
            fontFamily: "'Jost', sans-serif",
            fontSize: '16px',
            color: '#f87171',
            fontStyle: 'bold',
            align: 'center',
            wordWrap: { width: width - 80 },
        }).setOrigin(0.5).setDepth(10);

        // Общая ритм-шкала снизу
        this.beatBar = new BeatBar(this, width / 2, height - 58, 10);
        this.beatBar.setVisible(false);

        // Тапабельная кнопка пропуска репетиции (работает и на мобилке, и на ПК)
        const skipText = this.add.text(width / 2, height - 20, '[ ПРОПУСТИТЬ РЕПЕТИЦИЮ ⏭ ]', {
            fontFamily: "'Jost', sans-serif",
            fontSize: '13px',
            fontStyle: 'bold',
            color: '#94a3b8',
            backgroundColor: '#1f070ecc',
            padding: { x: 10, y: 4 },
        })
            .setOrigin(0.5)
            .setDepth(26)
            .setInteractive({ useHandCursor: true });

        skipText.on('pointerdown', () => {
            if (!this.isPaused && !isViewHidden()) this.startGame(true);
        });
    }

    private setupControls(): void {
        const { width, height } = ARENA;
        // Подключаем мобильное тач-управление
        this.touch = new TouchControls(this, {
            onPauseToggle: () => this.togglePause(),
        });
        this.lastTouchActive = this.touch.isActive;

        this.pauseOverlay = this.createPauseOverlay(width, height);

        this.movement = new PlayerMovement(this.input.keyboard!, this.touch, this.showman, this.particles, {
            left: 30, right: ARENA.width - 30, top: 130, bottom: ARENA.height - 95,
        });
        this.spaceKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
        this.escKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);

        this.input.keyboard!.addCapture([
            Phaser.Input.Keyboard.KeyCodes.SPACE,
            Phaser.Input.Keyboard.KeyCodes.UP,
            Phaser.Input.Keyboard.KeyCodes.DOWN,
            Phaser.Input.Keyboard.KeyCodes.LEFT,
            Phaser.Input.Keyboard.KeyCodes.RIGHT,
        ]);
    }

    update(_time: number, delta: number): void {
        const seconds = Math.min(delta / 1000, 0.05);

        if (Phaser.Input.Keyboard.JustDown(this.escKey)) {
            if (this.isPaused) this.togglePause();
            else this.startGame(true);
            return;
        }

        // Если переключили режим тача клавишей [T] или кнопкой 📱 — обновляем подсказки
        if (this.touch.isActive !== this.lastTouchActive) {
            this.lastTouchActive = this.touch.isActive;
            this.refreshStepInstruction();
        }

        if (this.isPaused) {
            this.touch.update(false, false);
            return;
        }

        if (this.touchCooldown > 0) this.touchCooldown -= seconds;

        this.handleRhythm(seconds);
        this.handleMovement(seconds);
        this.particles.update(seconds);

        if (this.stepTransitioning) return;

        switch (this.step) {
            case Step.Walk:
                if (this.movement.hasMoveInput) this.scheduleNextStep(Step.Rhythm);
                break;
            case Step.HitCritic:
                this.checkDummyCollision();
                break;
            case Step.CollectSpotlight:
                this.checkSpotlightPickup();
                break;
        }
    }

    private scheduleNextStep(nextStep: Step): void {
        this.stepTransitioning = true;
        this.time.delayedCall(450, () => this.setStep(nextStep));
    }

    private checkDummyCollision(): void {
        if (!this.dummyCritic) return;
        const distance = Phaser.Math.Distance.Between(
            this.showman.x, this.showman.y, this.dummyCritic.x, this.dummyCritic.y
        );
        if (distance >= 38) return;

        if (this.movement.canHitCritic) {
            this.particles.createConfettiExplosion(this.dummyCritic.x, this.dummyCritic.y);
            this.dummyCritic.destroy();
            this.dummyCritic = null;
            this.dummyLabel?.destroy();
            this.dummyLabel = null;
            this.warningText.setText('');
            AudioSystem.perfectChime();
            shakeArena(this, 120, 0.015);
            this.scheduleNextStep(Step.CollectSpotlight);
        } else if (this.touchCooldown <= 0) {
            this.touchCooldown = 0.7;
            const angle = Phaser.Math.Angle.Between(this.dummyCritic.x, this.dummyCritic.y, this.showman.x, this.showman.y);
            this.showman.x += Math.cos(angle) * 65;
            this.showman.y += Math.sin(angle) * 65;
            shakeArena(this, 90, 0.01);
            const actionKey = this.touch.isActive ? '[РЫВОК]' : '[ПРОБЕЛ]';
            this.warningText.setText(`ОСТОРОЖНО! Пешком критик бьёт!\nИди к нему и нажми ${actionKey} В РИТМ!`);
        }
    }

    private checkSpotlightPickup(): void {
        if (!this.tutorialSpotlight) return;
        const distance = Phaser.Math.Distance.Between(
            this.showman.x, this.showman.y, this.tutorialSpotlight.x, this.tutorialSpotlight.y
        );
        if (distance >= 38) return;

        this.particles.createConfettiExplosion(this.tutorialSpotlight.x, this.tutorialSpotlight.y);
        this.tutorialSpotlight.destroy();
        this.tutorialSpotlight = null;
        this.spotlightLabel?.destroy();
        this.spotlightLabel = null;
        AudioSystem.perfectChime();
        this.setStep(Step.Finished);
    }

    private handleMovement(seconds: number): void {
        const dashPressed = Phaser.Input.Keyboard.JustDown(this.spaceKey) || this.touch.consumeDashPressed();
        if (dashPressed && !this.movement.isDashing && this.step >= Step.Rhythm) {
            this.tryPracticeDash();
        }
        this.movement.update(seconds, GAME_CONFIG.playerSpeed);
    }

    private tryPracticeDash(): void {
        const beat = this.checkBeatHit();
        this.ringFeedbackTimer = 0.18;
        if (!beat.hit) {
            this.shrinkingRing.setStrokeStyle(2, 0xef4444, 1);
            return;
        }

        this.movement.startDash(GAME_CONFIG.onBeatDashDuration);
        AudioSystem.perfectChime();
        const color = beat.rating === 'ОТЛИЧНО' ? 0xfacc15 : 0x4ade80;
        this.shrinkingRing.setStrokeStyle(3, color, 1);

        if (this.step === Step.Rhythm && !this.stepTransitioning) {
            this.beatHitsCount++;
            const actionKey = this.touch.isActive ? '[РЫВОК]' : '[ПРОБЕЛ]';
            this.instructionText.setText(`${beat.rating}! (${this.beatHitsCount}/3)\nЖми ${actionKey}, когда полоски в зелёном центре`);
            if (this.beatHitsCount >= 3) this.scheduleNextStep(Step.HitCritic);
        }
    }

    private handleRhythm(seconds: number): void {
        const beatTime = 60 / GAME_CONFIG.bpmRange.min;
        const windowSec = GAME_CONFIG.beatWindowRange.fair;

        this.beatTimer += seconds;
        const progress = Math.min(1, this.beatTimer / beatTime);
        let isBeat = false;

        if (this.beatTimer >= beatTime) {
            this.beatTimer -= beatTime;
            this.beatCounter++;
            isBeat = true;
            if (this.beatCounter % 2 === 0) AudioSystem.kick();
            else AudioSystem.tambourine();

            this.tweens.add({
                targets: this.showman,
                scaleX: 1.22,
                scaleY: 0.82,
                yoyo: true,
                duration: 100,
            });
        }

        const scale = 2.2 - progress * 1.2;
        this.shrinkingRing.setScale(scale);
        this.shrinkingRing.setAlpha(0.25 + progress * 0.75);

        const inWindow = this.checkBeatHit().hit;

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

        this.beatBar.update(progress, windowSec / beatTime, inWindow, isBeat);
        this.touch.update(this.step >= Step.Rhythm && inWindow, this.step >= Step.Rhythm && isBeat);

        this.rhythmRing.setPosition(this.showman.x, this.showman.y);
        this.shrinkingRing.setPosition(this.showman.x, this.showman.y);
    }

    private checkBeatHit() {
        const beatDuration = 60 / GAME_CONFIG.bpmRange.min;
        return judgeBeat(this.beatTimer, beatDuration, GAME_CONFIG.beatWindowRange.fair);
    }

    private setStep(step: Step): void {
        if (step > Step.Walk) {
            track('tutorial_step_completed', { step: step - 1 });
        }

        this.step = step;
        this.stepTransitioning = false;
        this.warningText.setText('');
        this.updateCardStyles();
        this.refreshStepInstruction();

        if (step === Step.Walk) {
            this.beatBar.setVisible(false);
        } else if (step === Step.Rhythm) {
            this.beatHitsCount = 0;
            this.beatBar.setVisible(true);
        } else if (step === Step.HitCritic) {
            const { width, height } = ARENA;
            this.beatBar.setVisible(true);

            this.dummyCritic = artImage(this, width * 0.72, height * 0.56, 'NORMAL', 38).setDepth(2);
            this.dummyLabel = this.add.text(width * 0.72, height * 0.56 - 30, '▼ КРИТИК (СБЕЙ!)', {
                fontFamily: "'Jost', sans-serif",
                fontSize: '13px',
                color: '#f43f5e',
                fontStyle: 'bold',
            }).setOrigin(0.5).setDepth(5);
        } else if (step === Step.CollectSpotlight) {
            const { width, height } = ARENA;

            this.tutorialSpotlight = artImage(this, width * 0.5, height * 0.56, 'SPOTLIGHT', 58).setDepth(2);
            this.spotlightLabel = this.add.text(width * 0.5, height * 0.56 - 40, '★ СОФИТ ★', {
                fontFamily: "'Jost', sans-serif",
                fontSize: '14px',
                color: '#fef08a',
                fontStyle: 'bold',
            }).setOrigin(0.5).setDepth(5);
        } else if (step === Step.Finished) {
            if (!this.tutorialTrackedFinish) {
                this.tutorialTrackedFinish = true;
                track('tutorial_finished', {
                    outcome: 'completed',
                    last_step: 4,
                    duration_sec: Math.round((this.time.now - this.tutorialStartTime) / 1000),
                });
            }
            this.time.delayedCall(1100, () => this.startGame(false));
        }
    }

    private refreshStepInstruction(): void {
        const isTouch = this.touch.isActive;

        if (this.step === Step.Walk) {
            this.instructionText.setText(
                isTouch
                    ? 'ШАГ 1: ДВИЖЕНИЕ\nВеди пальцем по левой половине экрана (джойстик)'
                    : 'ШАГ 1: ДВИЖЕНИЕ\nИспользуй [ WASD ] или [ СТРЕЛКИ ]'
            );
        } else if (this.step === Step.Rhythm) {
            const key = isTouch ? 'кнопку [РЫВОК] справа' : '[ПРОБЕЛ]';
            this.instructionText.setText(
                `ШАГ 2: ПОПАДИ В РИТМ (${this.beatHitsCount}/3)\nЖми ${key}, когда полоски сойдутся в зелёном центре`
            );
        } else if (this.step === Step.HitCritic) {
            const key = isTouch ? '[РЫВОК]' : '[ПРОБЕЛ]';
            this.instructionText.setText(
                `ШАГ 3: ТАРАН РЫВКОМ\nБеги на критика и нажми ${key} в ритм — сбей его!`
            );
        } else if (this.step === Step.CollectSpotlight) {
            this.instructionText.setText(
                'ШАГ 4: СОФИТЫ\nПодбирай золотые софиты! 5 штук запустят Фазу 2 (Аншлаг)'
            );
        } else if (this.step === Step.Finished) {
            this.instructionText.setText('★ ПРЕВОСХОДНО! ЗАЛ ЖДЕТ! ★').setColor('#22c55e');
        }
    }

    private togglePause(): void {
        if (this.isPaused && isViewHidden()) return;
        this.isPaused = !this.isPaused;
        this.time.paused = this.isPaused;
        if (!this.isPaused) AudioSystem.resume();
        this.pauseOverlay.setVisible(this.isPaused);
        this.touch.setGameplayVisible(!this.isPaused);
    }

    private createPauseOverlay(width: number, height: number): Phaser.GameObjects.Container {
        const overlay = this.add.container(width / 2, height / 2).setDepth(30).setVisible(false);
        const bg = this.add.rectangle(0, 0, width, height, 0x0a0205, 0.82);
        const frame = this.add.rectangle(0, 0, 360, 140, 0x1f070e, 0.95)
            .setStrokeStyle(2, 0xfbbf24)
            .setInteractive({ useHandCursor: true });

        frame.on('pointerdown', () => this.togglePause());

        const title = this.add.text(0, -24, 'ПАУЗА', {
            fontFamily: "'Jost', sans-serif",
            fontSize: '34px',
            color: '#fbbf24',
            fontStyle: 'bold',
        }).setOrigin(0.5);

        const subtitle = this.add.text(0, 26, 'Коснитесь окна, чтобы продолжить', {
            fontFamily: "'Jost', sans-serif",
            fontSize: '16px',
            color: '#fef08a',
        }).setOrigin(0.5);

        overlay.add([bg, frame, title, subtitle]);
        return overlay;
    }

    private createHeaderCards(width: number): void {
        const titles = ['1. ХОДЬБА', '2. РИТМ', '3. ТАРАН', '4. СОФИТ'];
        // Слева звук, справа пауза и системные кнопки клиента.
        const maxArea = Math.min(640, width - 250 - hudRightInset);
        const gap = maxArea / 4;
        const cardWidth = Math.max(76, gap - 10);
        const startX = (width - hudRightInset) / 2 - gap * 1.5;

        for (let i = 0; i < 4; i++) {
            const container = this.add.container(startX + i * gap, 42);
            const bg = this.add.rectangle(0, 0, cardWidth, 38, 0x1e1b4b, 0.7).setStrokeStyle(2, 0x475569);
            const txt = this.add.text(0, 0, titles[i], {
                fontFamily: "'Jost', sans-serif",
                fontSize: cardWidth < 110 ? '11px' : '13px',
                color: '#94a3b8',
                fontStyle: 'bold',
            }).setOrigin(0.5);

            container.add([bg, txt]);
            container.setDepth(10);
            this.stepCards.push(container);
        }
    }

    private updateCardStyles(): void {
        for (let i = 0; i < 4; i++) {
            const container = this.stepCards[i];
            const bg = container.getAt(0) as Phaser.GameObjects.Rectangle;
            const txt = container.getAt(1) as Phaser.GameObjects.Text;

            const stepIndex = i + 1;
            if (stepIndex === this.step) {
                bg.setFillStyle(0x78350f, 0.9).setStrokeStyle(2, 0xfacc15);
                txt.setColor('#fef08a');
            } else if (stepIndex < this.step) {
                bg.setFillStyle(0x064e3b, 0.6).setStrokeStyle(2, 0x22c55e);
                txt.setColor('#86efac');
            } else {
                bg.setFillStyle(0x18181b, 0.5).setStrokeStyle(1, 0x3f3f46);
                txt.setColor('#71717a');
            }
        }
    }

    private startGame(skipped = false): void {
        if (skipped && !this.tutorialTrackedFinish) {
            this.tutorialTrackedFinish = true;
            track('tutorial_finished', {
                outcome: 'skipped',
                last_step: Math.min(4, this.step),
                duration_sec: Math.round((this.time.now - this.tutorialStartTime) / 1000),
            });
        }
        storage.setItem('showman_tutorial_done', '1');
        this.scene.start('GameScene', { source: 'tutorial' });
    }
}

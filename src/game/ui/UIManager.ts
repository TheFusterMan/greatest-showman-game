import type { GameState } from '../logic/GameState';
import Phaser from 'phaser';
import { ARENA } from '../viewport';
import { GAME_CONFIG } from '../logic/rules';
import { BeatBar } from './BeatBar';
import { createMuteButton } from './MuteButton';
import { createFameCounter, updateFameCounter } from './FameCounter';

// Место справа от звука и славы, до центрального блока фазы.
const STATS_X = 162;
const STATS_MAX_WIDTH = 180;

export class UIManager {
    private applauseText: Phaser.GameObjects.Text;
    private fameText: Phaser.GameObjects.Text;
    private finishButton!: Phaser.GameObjects.Rectangle;
    private finishLabel!: Phaser.GameObjects.Text;
    private actText: Phaser.GameObjects.Text;
    private spotlightsProgressText: Phaser.GameObjects.Text;
    private spotlightsStarsText: Phaser.GameObjects.Text;
    private slowMoBanner: Phaser.GameObjects.Text;
    private modeText: Phaser.GameObjects.Text;
    private rhythmFeedbackText: Phaser.GameObjects.Text;

    private beatBar: BeatBar;
    private pauseOverlay: Phaser.GameObjects.Container;
    private livesText: Phaser.GameObjects.Text;

    private floatingPool: Phaser.GameObjects.Text[] = [];
    private lastSlowMoText = '';

    constructor(private scene: Phaser.Scene) {
        const { width, height } = ARENA;

        createMuteButton(scene);
        this.fameText = createFameCounter(scene, 'СЛАВА +1 ★');

        this.livesText = scene.add.text(STATS_X, 30, '❤️❤️❤️', {
            fontSize: '26px',
        }).setOrigin(0, 0.5).setDepth(5);

        this.applauseText = scene.add.text(STATS_X, 56, '', {
            fontFamily: "'Jost', sans-serif",
            fontSize: '22px',
            color: '#fef08a',
            fontStyle: 'bold',
        }).setDepth(5);

        this.actText = scene.add.text(width / 2, 22, '— АКТ I —', {
            fontFamily: "'Jost', sans-serif",
            fontSize: '24px',
            color: '#fbbf24',
            fontStyle: 'bold',
        }).setOrigin(0.5, 0).setDepth(5);

        this.spotlightsProgressText = scene.add.text(width / 2, 56, 'СОФИТЫ ДО ФАЗЫ 2:', {
            fontFamily: "'Jost', sans-serif",
            fontSize: '15px',
            color: '#fef08a',
            fontStyle: 'bold',
        }).setOrigin(0.5, 0).setDepth(5);

        this.spotlightsStarsText = scene.add.text(width / 2, 70, '', {
            fontFamily: "'Jost', sans-serif",
            fontSize: '40px',
            color: '#f97316',
            fontStyle: 'bold',
        }).setOrigin(0.5, 0).setDepth(5);

        this.slowMoBanner = scene.add.text(width / 2, 116, '', {
            fontFamily: "'Jost', sans-serif",
            fontSize: '15px',
            color: '#38bdf8',
            fontStyle: 'bold',
        }).setOrigin(0.5, 0).setDepth(5);

        this.modeText = scene.add.text(24, height - 28, '[C] РЕЖИМ: ШОУ (СТАНДАРТ)', {
            fontFamily: "'Jost', sans-serif",
            fontSize: '13px',
            color: '#94a3b8',
        }).setOrigin(0, 0.5).setDepth(5);

        this.rhythmFeedbackText = scene.add.text(width / 2, height - 62, '', {
            fontFamily: "'Jost', sans-serif",
            fontSize: '19px',
            fontStyle: 'bold',
            color: '#facc15',
        }).setOrigin(0.5).setDepth(5);

        this.beatBar = new BeatBar(scene, width / 2, height - 28, 6);
        this.pauseOverlay = this.createPauseOverlay(width, height);

        // Пул всплывающих надписей (0 перерисовок текста в бою)
        for (let i = 0; i < 8; i++) {
            const popup = scene.add.text(-100, -100, '+100', {
                fontFamily: "'Jost', sans-serif",
                fontSize: '18px',
                fontStyle: 'bold',
                color: '#fef08a',
                stroke: '#000000',
                strokeThickness: 3,
            }).setOrigin(0.5).setDepth(15).setVisible(false);
            this.floatingPool.push(popup);
        }
    }

    public updateBeatBar(progress: number, windowRatio: number, inWindow: boolean, isBeat: boolean): void {
        this.beatBar.update(progress, windowRatio, inWindow, isBeat);
    }

    public updateScore(state: GameState): void {
        this.applauseText.setText(`ОВАЦИИ ${state.applause.toLocaleString()}  (×${state.hype})`);
        updateFameCounter(this.fameText, `СЛАВА +${state.rewardPreview} ★`);
        // В длинном Бисе счёт и множитель не должны перекрывать центр HUD.
        this.applauseText.setScale(Math.min(1, STATS_MAX_WIDTH / this.applauseText.width));
    }

    public updateAct(actRoman: string): void {
        this.actText.setText(`— АКТ ${actRoman} —`);
    }

    public updatePhase(currentStage: number, spotlightsCaught: number): void {
        if (currentStage === 1) {
            const target = GAME_CONFIG.phase2TargetSpotlights;
            const filled = Math.min(target, spotlightsCaught);
            const stars = Array.from({ length: target }, (_, i) => (i < filled ? '★' : '☆')).join(' ');
            this.spotlightsProgressText.setText('СОФИТЫ ДО ФАЗЫ 2:').setColor('#fef08a');
            this.spotlightsStarsText.setVisible(true).setText(stars).setColor('#f97316');
            this.slowMoBanner.setY(116);
        } else if (currentStage === 2) {
            this.spotlightsProgressText
                .setText(`ФАЗА 2: АНШЛАГ • ${spotlightsCaught}/${GAME_CONFIG.phase3TargetSpotlights}`)
                .setColor('#f97316');
            this.spotlightsStarsText.setVisible(false);
            this.slowMoBanner.setY(82);
        } else if (currentStage === 3) {
            this.spotlightsProgressText
                .setText(`ФАЗА 3: КУЛЬМИНАЦИЯ • ${spotlightsCaught}/${GAME_CONFIG.phase4TargetSpotlights}`)
                .setColor('#e11d48');
            this.spotlightsStarsText.setVisible(false);
            this.slowMoBanner.setY(82);
        } else {
            this.spotlightsProgressText
                .setText(`★ ФАЗА 4: БЕСКОНЕЧНЫЙ БИС (${spotlightsCaught}) ★`)
                .setColor('#c084fc');
            this.spotlightsStarsText.setVisible(false);
            this.slowMoBanner.setY(82);
        }
    }

    public updateSlowMo(secondsRemaining: number): void {
        const txt = secondsRemaining > 0 ? `⌛ ЗАМЕДЛЕНИЕ: ${secondsRemaining.toFixed(1)}с` : '';
        if (txt === this.lastSlowMoText) return;
        this.lastSlowMoText = txt;
        this.slowMoBanner.setText(txt);
    }

    public updateMode(isCasual: boolean): void {
        this.modeText.setText(isCasual ? '[C] РЕЖИМ: РЕПЕТИЦИЯ (КАЗУАЛ)' : '[C] РЕЖИМ: ШОУ (СТАНДАРТ)');
        this.modeText.setColor(isCasual ? '#22c55e' : '#94a3b8');
    }

    public updateLives(lives: number, maxLives: number = GAME_CONFIG.maxLives): void {
        const hearts = '❤️'.repeat(Math.max(0, lives)) + '🖤'.repeat(Math.max(0, maxLives - lives));
        this.livesText.setText(hearts);

        this.scene.tweens.killTweensOf(this.livesText);
        // Даже пять сердец на пике анимации не должны выходить за область HUD.
        const maxScale = STATS_MAX_WIDTH / this.livesText.width;
        this.livesText.setScale(Math.min(1, maxScale));
        this.scene.tweens.add({
            targets: this.livesText,
            scale: Math.min(1.25, maxScale),
            duration: 110,
            yoyo: true,
        });
    }

    public showFloatingText(x: number, y: number, text: string, color = '#fef08a'): void {
        const popup = this.floatingPool.find(p => !p.visible) ?? this.floatingPool[0];
        this.scene.tweens.killTweensOf(popup);

        popup.setPosition(x, y - 20)
            .setText(text)
            .setColor(color)
            .setAlpha(1)
            .setScale(1)
            .setVisible(true);

        this.scene.tweens.add({
            targets: popup,
            y: y - 58,
            alpha: 0,
            scale: 1.15,
            duration: 850,
            ease: 'Sine.easeOut',
            onComplete: () => popup.setVisible(false),
        });
    }

    public showFloatingScore(x: number, y: number, score: number): void {
        this.showFloatingText(x, y, `+${score}`, '#fef08a');
    }

    public showRhythmFeedback(text: string, color: string): void {
        this.scene.tweens.killTweensOf(this.rhythmFeedbackText);
        this.rhythmFeedbackText.setText(text).setColor(color).setAlpha(1);
        this.scene.tweens.add({ targets: this.rhythmFeedbackText, alpha: 0, duration: 600 });
    }

    public setPauseVisible(visible: boolean, isEndless: boolean, stars: number): void {
        this.finishButton.setVisible(isEndless);
        this.finishLabel.setVisible(isEndless).setText(`ЗАБРАТЬ +${stars} ★ И В ГРИМЁРКУ [M]`);
        this.pauseOverlay.setVisible(visible);
    }

    public showPhaseAlert(stage: number): void {
        const { width, height } = ARENA;
        let msg = '★ ФАЗА 2: АНШЛАГ! ★\nПОЯВИЛИСЬ БРОНИРОВАННЫЕ КРИТИКИ (2 УДАРА)';
        let color = '#f97316';

        if (stage === 3) {
            msg = '★ ФАЗА 3: КУЛЬМИНАЦИЯ! ★\nСПРИНТЕРЫ ПРЫГАЮТ В БИТ!';
            color = '#e11d48';
        } else if (stage >= 4) {
            msg = '★ ФАЗА 4: БЕСКОНЕЧНЫЙ БИС! ★\nМАКСИМАЛЬНОЕ ШОУ — ДЕРЖИСЬ!';
            color = '#c084fc';
        }

        const banner = this.scene.add.text(width / 2, height / 2 - 40, msg, {
            fontFamily: "'Jost', sans-serif",
            fontSize: '28px',
            color,
            fontStyle: 'bold',
            align: 'center',
            stroke: '#000000',
            strokeThickness: 4,
        }).setOrigin(0.5).setDepth(25);

        this.scene.tweens.add({
            targets: banner,
            scaleX: 1.15,
            scaleY: 1.15,
            alpha: 0,
            duration: 2800,
            onComplete: () => banner.destroy(),
        });
    }

    public showVictoryChoice(applause: number, stars: number): Phaser.GameObjects.Container {
        const { width, height } = ARENA;
        const overlay = this.scene.add.container(width / 2, height / 2).setDepth(32);

        const bg = this.scene.add.rectangle(0, 0, width, height, 0x0a0205, 0.85);
        const frame = this.scene.add.rectangle(0, 0, 560, 270, 0x1f070e, 0.98)
            .setStrokeStyle(3, 0xfacc15);

        const title = this.addCenteredText(0, -85, '🏆 БРАВО! ШОУ УДАЛОСЬ! 🏆', '28px', '#facc15');
        const sub = this.addCenteredText(
            0,
            -30,
            `Ты прошёл все 3 фазы концерта!\nОвации: ${applause.toLocaleString()}`,
            '17px',
            '#fef08a'
        );

        const winBtn = this.scene.add.rectangle(-135, 60, 235, 52, 0x15803d)
            .setStrokeStyle(2, 0x4ade80)
            .setInteractive({ useHandCursor: true });
        const winTxt = this.addCenteredText(-135, 60, `🏆 ЗАБРАТЬ +${stars} ★\nИ В ГРИМЁРКУ`, '14px', '#ffffff');

        const bisBtn = this.scene.add.rectangle(135, 60, 235, 52, 0xd90429)
            .setStrokeStyle(2, 0xfbbf24)
            .setInteractive({ useHandCursor: true });
        const bisTxt = this.addCenteredText(135, 60, '🔥 БЕСКОНЕЧНЫЙ БИС\n(×1,5 СЛАВЫ)', '14px', '#fef08a');

        winBtn.on('pointerdown', () => this.scene.events.emit('victory-finish'));
        bisBtn.on('pointerdown', () => {
            overlay.destroy();
            this.scene.events.emit('victory-continue');
        });

        overlay.add([bg, frame, title, sub, winBtn, winTxt, bisBtn, bisTxt]);
        return overlay;
    }

    public showGameOver(applause: number, actRoman: string, bestApplause = 0, earnedStars = 0): void {
        const { width, height } = ARENA;
        this.beatBar.setVisible(false);
        this.scene.add.rectangle(width / 2, height / 2, width, height, 0x110206, 0.9).setDepth(20);

        this.scene.add.text(width / 2, height * 0.23, 'ЗАНАВЕС ОПУСКАЕТСЯ', {
            fontFamily: "'Jost', sans-serif",
            fontSize: '48px',
            color: '#e11d48',
            fontStyle: 'bold',
        }).setOrigin(0.5).setDepth(21);

        const isNewRecord = applause > 0 && applause >= bestApplause;
        const recordLine = isNewRecord
            ? `★ НОВЫЙ РЕКОРД: ${bestApplause.toLocaleString()} ★`
            : `РЕКОРД: ${bestApplause.toLocaleString()} ★`;

        this.scene.add.text(
            width / 2,
            height * 0.44,
            `ОВАЦИИ: ${applause.toLocaleString()}\nЗАВЕРШЕНО: АКТ ${actRoman}\n${recordLine}`,
            {
                fontFamily: "'Jost', sans-serif",
                fontSize: '21px',
                color: '#fef08a',
                align: 'center',
                lineSpacing: 10,
            }
        ).setOrigin(0.5).setDepth(21);

        this.scene.add.text(width / 2, height * 0.61, `⭐ ПОЛУЧЕНО СЛАВЫ: +${earnedStars} ★`, {
            fontFamily: "'Jost', sans-serif",
            fontSize: '19px',
            fontStyle: 'bold',
            color: '#4ade80',
        }).setOrigin(0.5).setDepth(21);

        const retryBtn = this.scene.add.rectangle(width / 2 - 120, height * 0.77, 215, 48, 0xd90429)
            .setStrokeStyle(2, 0xfbbf24)
            .setDepth(21)
            .setInteractive({ useHandCursor: true });

        this.scene.add.text(width / 2 - 120, height * 0.77, '↻ ЕЩЁ РАЗ [ПРОБЕЛ]', {
            fontFamily: "'Jost', sans-serif",
            fontSize: '15px',
            fontStyle: 'bold',
            color: '#fef08a',
        }).setOrigin(0.5).setDepth(22);

        const menuBtn = this.scene.add.rectangle(width / 2 + 120, height * 0.77, 215, 48, 0x1f070e)
            .setStrokeStyle(2, 0x94a3b8)
            .setDepth(21)
            .setInteractive({ useHandCursor: true });

        this.scene.add.text(width / 2 + 120, height * 0.77, '🏠 ГРИМЁРКА [M]', {
            fontFamily: "'Jost', sans-serif",
            fontSize: '15px',
            fontStyle: 'bold',
            color: '#e2e8f0',
        }).setOrigin(0.5).setDepth(22);

        retryBtn.on('pointerdown', () => this.scene.scene.restart({ source: 'retry_button' }));
        menuBtn.on('pointerdown', () => this.scene.scene.start('MenuScene'));
    }

    private addCenteredText(x: number, y: number, text: string, fontSize: string, color: string): Phaser.GameObjects.Text {
        return this.scene.add.text(x, y, text, {
            fontFamily: "'Jost', sans-serif",
            fontSize,
            fontStyle: 'bold',
            color,
            align: 'center',
        }).setOrigin(0.5);
    }

    private createPauseOverlay(width: number, height: number): Phaser.GameObjects.Container {
        const overlay = this.scene.add.container(width / 2, height / 2);
        const bg = this.scene.add.rectangle(0, 0, width, height, 0x0a0205, 0.85);
        const frame = this.scene.add.rectangle(0, 0, 480, 160, 0x1f070e, 0.95).setStrokeStyle(2, 0xfbbf24);

        frame.setInteractive({ useHandCursor: true });
        frame.on('pointerdown', () => {
            this.scene.events.emit('resume-requested');
        });

        const title = this.addCenteredText(0, -30, '— АНТРАКТ —', '44px', '#fbbf24');
        const subtitle = this.addCenteredText(0, 30, 'ШОУ НА ПАУЗЕ\nНажмите [P], [ESC] или коснитесь окна', '18px', '#fef08a');

        this.finishButton = this.scene.add.rectangle(0, 122, 390, 52, 0x15803d)
            .setStrokeStyle(2, 0x4ade80)
            .setInteractive({ useHandCursor: true });
        this.finishButton.on('pointerdown', () => this.scene.events.emit('endless-finish'));
        this.finishLabel = this.addCenteredText(0, 122, '', '17px', '#ffffff');
        overlay.add([bg, frame, title, subtitle, this.finishButton, this.finishLabel]);
        overlay.setDepth(30);
        overlay.setVisible(false);
        return overlay;
    }

    public setTouchMode(isTouch: boolean): void {
        this.modeText.setVisible(!isTouch);
    }
}
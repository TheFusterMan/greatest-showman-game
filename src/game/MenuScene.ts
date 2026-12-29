import { isWeb } from '../platform/platform';
import { createMuteButton } from './ui/MuteButton';
import { createFameCounter } from './ui/FameCounter';
import { storage } from '../utils/storage';
import Phaser from 'phaser';
import { artImage, drawStage, loadArt } from './art';
import { ARENA, setupArenaCamera, shakeArena } from './viewport';
import { AudioSystem } from './audio/AudioSystem';
import { GAME_CONFIG, GAME_VERSION } from './logic/rules';
import { type MetaSave, MetaProgress, SHOWMAN_STYLES, UPGRADE_DEFS } from './logic/MetaProgress';
import { track } from '../analytics';

export class MenuScene extends Phaser.Scene {
    constructor() {
        super('MenuScene');
    }

    preload(): void {
        loadArt(this);
    }

    create(): void {
        setupArenaCamera(this);
        drawStage(this);
        const progress = MetaProgress.load();
        this.createHeader(progress);
        this.createStyleChoices(progress);
        this.createUpgradeShop(progress);
        this.createStartButtons();
        this.createFooter();
        createMuteButton(this);
        this.game.events.emit('menu-ready');
    }

    private createHeader(meta: MetaSave): void {
        const { width } = ARENA;
        const best = parseInt(storage.getItem('showman_best_applause') ?? '0', 10) || 0;
        createFameCounter(this, `СЛАВА: ${meta.stars} ★`);

        this.add.text(width / 2, 34, '★ SHOWMAN ★', {
            fontFamily: "'Jost', sans-serif",
            fontSize: '42px',
            fontStyle: 'bold',
            color: '#facc15',
            stroke: '#7f1d1d',
            strokeThickness: 5,
        }).setOrigin(0.5);

        this.add.text(
            width / 2,
            76,
            `🏆 РЕКОРД: ${best.toLocaleString()}   |   👑 ПОБЕД: ${meta.victories}`,
            {
                fontFamily: "'Jost', sans-serif",
                fontSize: '15px',
                fontStyle: 'bold',
                color: '#fef08a',
            }
        ).setOrigin(0.5);

        this.add.text(
            width / 2,
            97,
            'Лови софиты • Тарань критиков в ритм • 20 софитов — победа',
            {
                fontFamily: "'Jost', sans-serif",
                fontSize: '13px',
                color: '#cbd5e1',
            }
        ).setOrigin(0.5);
    }

    private createStyleChoices(meta: MetaSave): void {
        const { width } = ARENA;
        this.add.text(width * 0.27, 118, 'АМПЛУА АРТИСТА', {
            fontFamily: "'Jost', sans-serif",
            fontSize: '16px',
            fontStyle: 'bold',
            color: '#fbbf24',
        }).setOrigin(0.5);

        SHOWMAN_STYLES.forEach((style, index) => {
            const y = 166 + index * 78;
            const x = width * 0.27;
            const unlocked = meta.unlockedStyles.includes(style.id);
            const selected = meta.selectedStyle === style.id;

            let status = `🔒 ${style.cost} ★`;
            let borderColor = 0x52525b;
            if (selected) {
                status = '✓ ВЫБРАН';
                borderColor = 0x4ade80;
            } else if (unlocked) {
                status = 'ВЫБРАТЬ';
                borderColor = 0xfbbf24;
            }

            const box = this.add.rectangle(x, y, 360, 64, selected ? 0x450a0a : 0x1f070e)
                .setStrokeStyle(2, borderColor)
                .setInteractive({ useHandCursor: true });

            artImage(this, x - 148, y, style.id, 50);

            this.add.text(x - 118, y - 12, `${style.name}  [${status}]`, {
                fontFamily: "'Jost', sans-serif",
                fontSize: '15px',
                fontStyle: 'bold',
                color: selected ? '#4ade80' : '#fef08a',
            }).setOrigin(0, 0.5);

            this.add.text(x - 118, y + 12, style.desc, {
                fontFamily: "'Jost', sans-serif",
                fontSize: '12px',
                color: '#cbd5e1',
            }).setOrigin(0, 0.5);

            box.on('pointerdown', () => {
                AudioSystem.warmup();
                const selection = MetaProgress.selectOrUnlockStyle(style.id);
                if (selection === 'no_money') {
                    AudioSystem.damageSound();
                    shakeArena(this, 80, 0.005);
                } else {
                    track('style_selected', { style_id: style.id, action: selection });
                    AudioSystem.perfectChime();
                    this.scene.restart();
                }
            });
        });
    }

    private createUpgradeShop(meta: MetaSave): void {
        const { width } = ARENA;
        this.add.text(width * 0.73, 118, 'ГРИМЁРКА (УЛУЧШЕНИЯ)', {
            fontFamily: "'Jost', sans-serif",
            fontSize: '16px',
            fontStyle: 'bold',
            color: '#fbbf24',
        }).setOrigin(0.5);

        UPGRADE_DEFS.forEach((upgrade, index) => {
            const y = 158 + index * 58;
            const x = width * 0.73;
            const level = meta.upgrades[upgrade.key] || 0;
            const isMax = level >= upgrade.max;
            const cost = MetaProgress.getUpgradeCost(level);
            let borderColor = 0x3f3f46;
            let priceColor = '#71717a';
            if (isMax) {
                borderColor = 0x22c55e;
                priceColor = '#4ade80';
            } else if (meta.stars >= cost) {
                borderColor = 0xfacc15;
                priceColor = '#facc15';
            }

            const box = this.add.rectangle(x, y, 360, 48, 0x1f070e)
                .setStrokeStyle(2, borderColor)
                .setInteractive({ useHandCursor: true });

            const levelIndicator = '■'.repeat(level) + '□'.repeat(upgrade.max - level);
            const priceText = isMax ? 'МАКС' : `${cost} ★`;

            this.add.text(x - 165, y - 9, `${upgrade.name}  [${levelIndicator}]`, {
                fontFamily: "'Jost', sans-serif",
                fontSize: '14px',
                fontStyle: 'bold',
                color: '#fef08a',
            }).setOrigin(0, 0.5);

            this.add.text(x - 165, y + 11, upgrade.desc, {
                fontFamily: "'Jost', sans-serif",
                fontSize: '11px',
                color: '#94a3b8',
            }).setOrigin(0, 0.5);

            this.add.text(x + 165, y, priceText, {
                fontFamily: "'Jost', sans-serif",
                fontSize: '14px',
                fontStyle: 'bold',
                color: priceColor,
            }).setOrigin(1, 0.5);

            box.on('pointerdown', () => {
                AudioSystem.warmup();
                const previousLevel = MetaProgress.load().upgrades[upgrade.key] || 0;
                const cost = MetaProgress.getUpgradeCost(previousLevel);

                if (MetaProgress.buyUpgrade(upgrade.key)) {
                    track('upgrade_bought', {
                        upgrade_id: upgrade.key,
                        new_level: previousLevel + 1,
                        cost,
                    });
                    AudioSystem.bonusChime();
                    this.scene.restart();
                } else {
                    AudioSystem.damageSound();
                }
            });
        });
    }

    private createStartButtons(): void {
        const { width, height } = ARENA;
        const playBtn = this.add.rectangle(width / 2 - 110, height - 70, 260, 52, 0xd90429)
            .setStrokeStyle(3, 0xfbbf24)
            .setInteractive({ useHandCursor: true });

        this.add.text(width / 2 - 110, height - 70, '▶ НАЧАТЬ ШОУ', {
            fontFamily: "'Jost', sans-serif",
            fontSize: '20px',
            fontStyle: 'bold',
            color: '#fef08a',
        }).setOrigin(0.5);

        playBtn.on('pointerdown', () => this.startShow());

        const tutBtn = this.add.rectangle(width / 2 + 150, height - 70, 210, 52, 0x1f070e)
            .setStrokeStyle(2, 0x94a3b8)
            .setInteractive({ useHandCursor: true });

        this.add.text(width / 2 + 150, height - 70, '🎓 ОБУЧЕНИЕ', {
            fontFamily: "'Jost', sans-serif",
            fontSize: '16px',
            fontStyle: 'bold',
            color: '#e2e8f0',
        }).setOrigin(0.5);

        tutBtn.on('pointerdown', () => {
            AudioSystem.warmup();
            this.scene.start('TutorialScene');
        });

        this.input.keyboard!.once('keydown-SPACE', () => this.startShow());
    }

    private async startShow(): Promise<void> {
        AudioSystem.warmup();
        if (isWeb && !this.sys.game.device.os.desktop && !document.fullscreenElement) {
            try {
                await document.documentElement.requestFullscreen?.();
                await (screen.orientation as any)?.lock?.('landscape');
            } catch {}
        }
        this.scene.start('GameScene', { source: 'menu' });
    }

    private createFooter(): void {
        const { width, height } = ARENA;
        if (!GAME_CONFIG.DEBUG) return;

        this.add.text(width - 16, height - 14, `v${GAME_VERSION}`, {
            fontFamily: 'monospace',
            fontSize: '12px',
            color: '#64748b',
        }).setOrigin(1, 1);

        let resetConfirm = false;
        const resetBtn = this.add.text(16, height - 14, '🗑 СБРОС ПРОГРЕССА', {
            fontFamily: 'monospace',
            fontSize: '12px',
            color: '#71717a',
            backgroundColor: '#1f070ecc',
            padding: { x: 8, y: 4 },
        })
            .setOrigin(0, 1)
            .setInteractive({ useHandCursor: true });

        resetBtn.on('pointerdown', () => {
            AudioSystem.warmup();
            if (!resetConfirm) {
                resetConfirm = true;
                resetBtn.setText('⚠️ ТОЧНО СБРОСИТЬ? НАЖМИ ЕЩЁ РАЗ').setColor('#f87171');
                this.time.delayedCall(3000, () => {
                    if (resetBtn.scene) {
                        resetConfirm = false;
                        resetBtn.setText('🗑 СБРОС ПРОГРЕССА').setColor('#71717a');
                    }
                });
            } else {
                MetaProgress.resetAll(false); // Поставь true, если хочешь сбрасывать и обучение
                AudioSystem.damageSound();
                this.scene.restart();
            }
        });
    }
}

import Phaser from 'phaser';
import { ARENA, setupArenaCamera, shakeArena } from './viewport';
import { AudioSystem } from './audio/AudioSystem';
import { GAME_VERSION } from './logic/rules';
import { MetaProgress, SHOWMAN_STYLES, UPGRADE_DEFS } from './logic/MetaProgress';
import { track } from '../analytics';

export class MenuScene extends Phaser.Scene {
    constructor() {
        super('MenuScene');
    }

    create(): void {
        setupArenaCamera(this);
        const { width, height } = ARENA;

        this.add.rectangle(width / 2, height / 2, width, height, 0x180509);
        const gfx = this.add.graphics();
        gfx.lineStyle(1, 0x2d0c14, 0.7);
        for (let y = 0; y < height; y += 36) gfx.lineBetween(0, y, width, y);

        const meta = MetaProgress.load();
        const best = parseInt(localStorage.getItem('showman_best_applause') || '0', 10);

        // Шапка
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
            `⭐ СЛАВА: ${meta.stars} ★   |   🏆 РЕКОРД: ${best.toLocaleString()}   |   👑 ПОБЕД: ${meta.victories}`,
            {
                fontFamily: "'Jost', sans-serif",
                fontSize: '15px',
                fontStyle: 'bold',
                color: '#fef08a',
            }
        ).setOrigin(0.5);

        // --- ЛЕВАЯ КОЛОНКА: АМПЛУА (КОСТЮМЫ) ---
        this.add.text(width * 0.27, 118, 'АМПЛУА АРТИСТА', {
            fontFamily: "'Jost', sans-serif",
            fontSize: '16px',
            fontStyle: 'bold',
            color: '#fbbf24',
        }).setOrigin(0.5);

        SHOWMAN_STYLES.forEach((style, idx) => {
            const y = 166 + idx * 78;
            const x = width * 0.27;
            const unlocked = meta.unlockedStyles.includes(style.id);
            const selected = meta.selectedStyle === style.id;

            const box = this.add.rectangle(x, y, 360, 64, selected ? 0x450a0a : 0x1f070e)
                .setStrokeStyle(2, selected ? 0x4ade80 : unlocked ? 0xfbbf24 : 0x52525b)
                .setInteractive({ useHandCursor: true });

            // Иконка цвета артиста
            this.add.rectangle(x - 145, y, 26, 26, style.color).setStrokeStyle(2, 0xffffff);

            const status = selected ? '✓ ВЫБРАН' : unlocked ? 'ВЫБРАТЬ' : `🔒 ${style.cost} ★`;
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
                const res = MetaProgress.selectOrUnlockStyle(style.id);
                if (res === 'no_money') {
                    AudioSystem.damageSound();
                    shakeArena(this, 80, 0.005);
                } else {
                    track('style_selected', { style_id: style.id, action: res });
                    AudioSystem.perfectChime();
                    this.scene.restart();
                }
            });
        });

        // --- ПРАВАЯ КОЛОНКА: ГРИМЁРКА (УЛУЧШЕНИЯ) ---
        this.add.text(width * 0.73, 118, 'ГРИМЁРКА (УЛУЧШЕНИЯ)', {
            fontFamily: "'Jost', sans-serif",
            fontSize: '16px',
            fontStyle: 'bold',
            color: '#fbbf24',
        }).setOrigin(0.5);

        UPGRADE_DEFS.forEach((upg, idx) => {
            const y = 158 + idx * 58;
            const x = width * 0.73;
            const lvl = meta.upgrades[upg.key] || 0;
            const isMax = lvl >= upg.max;
            const cost = MetaProgress.getUpgradeCost(lvl);
            const canBuy = !isMax && meta.stars >= cost;

            const box = this.add.rectangle(x, y, 360, 48, 0x1f070e)
                .setStrokeStyle(2, isMax ? 0x22c55e : canBuy ? 0xfacc15 : 0x3f3f46)
                .setInteractive({ useHandCursor: true });

            const pips = '■'.repeat(lvl) + '□'.repeat(upg.max - lvl);
            const priceText = isMax ? 'МАКС' : `${cost} ★`;

            this.add.text(x - 165, y - 9, `${upg.name}  [${pips}]`, {
                fontFamily: "'Jost', sans-serif",
                fontSize: '14px',
                fontStyle: 'bold',
                color: '#fef08a',
            }).setOrigin(0, 0.5);

            this.add.text(x - 165, y + 11, upg.desc, {
                fontFamily: "'Jost', sans-serif",
                fontSize: '11px',
                color: '#94a3b8',
            }).setOrigin(0, 0.5);

            this.add.text(x + 165, y, priceText, {
                fontFamily: "'Jost', sans-serif",
                fontSize: '14px',
                fontStyle: 'bold',
                color: isMax ? '#4ade80' : canBuy ? '#facc15' : '#71717a',
            }).setOrigin(1, 0.5);

            box.on('pointerdown', () => {
                AudioSystem.warmup();
                const oldLvl = MetaProgress.load().upgrades[upg.key] || 0;
                const cost = MetaProgress.getUpgradeCost(oldLvl);

                if (MetaProgress.buyUpgrade(upg.key)) {
                    track('upgrade_bought', {
                        upgrade_id: upg.key,
                        new_level: oldLvl + 1,
                        cost,
                    });
                    AudioSystem.bonusChime();
                    this.scene.restart();
                } else {
                    AudioSystem.damageSound();
                }
            });
        });

        // --- НИЖНИЕ КНОПКИ СТАРТА ---
        const playBtn = this.add.rectangle(width / 2 - 110, height - 70, 260, 52, 0xd90429)
            .setStrokeStyle(3, 0xfbbf24)
            .setInteractive({ useHandCursor: true });

        this.add.text(width / 2 - 110, height - 70, '▶ НАЧАТЬ ШОУ', {
            fontFamily: "'Jost', sans-serif",
            fontSize: '20px',
            fontStyle: 'bold',
            color: '#fef08a',
        }).setOrigin(0.5);

        const startShow = async () => {
            AudioSystem.warmup();
            if (!this.sys.game.device.os.desktop && !document.fullscreenElement) {
                try {
                    await document.documentElement.requestFullscreen?.();
                    await (screen.orientation as any)?.lock?.('landscape');
                } catch {}
            }
            const seenTutorial = localStorage.getItem('showman_tutorial_done') === '1';
            this.scene.start(seenTutorial ? 'GameScene' : 'TutorialScene', { source: 'menu' });
        };

        playBtn.on('pointerdown', startShow);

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

        this.input.keyboard!.once('keydown-SPACE', startShow);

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
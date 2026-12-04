import Phaser from 'phaser';
import { ARENA } from '../viewport';
import { GAME_CONFIG } from '../logic/rules';

export type CriticKind = 'NORMAL' | 'ARMORED' | 'SPRINTER';

export interface Enemy {
    obj: Phaser.GameObjects.Rectangle;
    kind: CriticKind;
    hp: number;
    speed: number;
    hitCooldown: number;
    burstTimer: number;
}

export class CriticManager {
    private enemies: Enemy[] = [];
    private enemyHint: Phaser.GameObjects.Text | null = null;

    constructor(private scene: Phaser.Scene) {}

    public get count(): number {
        return this.enemies.length;
    }

    public spawnFirstCriticWithHint(): void {
        const { width, height } = ARENA;
        const x = width - 120;
        const y = height / 2;

        const criticObj = this.scene.add.rectangle(x, y, 28, 28, 0x475569);
        criticObj.setStrokeStyle(1, 0x94a3b8).setDepth(1);
        this.enemies.push({ obj: criticObj, kind: 'NORMAL', hp: 1, speed: 110, hitCooldown: 0, burstTimer: 0 });

        this.enemyHint = this.scene.add.text(x, y - 36, '▼ ТАРАНЬ В РИТМ! [ПРОБЕЛ]', {
            fontFamily: "'Jost', sans-serif",
            fontSize: '13px',
            color: '#f43f5e',
            fontStyle: 'bold',
            stroke: '#000000',
            strokeThickness: 3,
        }).setOrigin(0.5).setDepth(5);
    }

    public spawnSingleCritic(stage: number, isCasualMode: boolean): void {
        const { width, height } = ARENA;
        const x = Math.random() > 0.5 ? 40 : width - 40;
        const y = Phaser.Math.Between(110, height - 80);

        const speedRange =
            stage >= 3 ? GAME_CONFIG.criticSpeedPhase3 :
            stage === 2 ? GAME_CONFIG.criticSpeedPhase2 :
            GAME_CONFIG.criticSpeedPhase1;

        const casualMultiplier = isCasualMode ? GAME_CONFIG.casualSpeedMultiplier : 1.0;
        const baseSpeed = Math.round(Phaser.Math.Between(speedRange.min, speedRange.max) * casualMultiplier);

        let kind: CriticKind = 'NORMAL';
        const roll = Math.random();
        if (stage >= 3 && roll < 0.35) {
            kind = 'SPRINTER';
        } else if (stage >= 2 && roll < 0.70) {
            kind = 'ARMORED';
        }

        let color = stage >= 2 ? 0xf97316 : 0x475569;
        let strokeColor = stage >= 2 ? 0xfbbf24 : 0x94a3b8;
        let strokeWidth = 1;
        let size = 28;
        let hp = 1;

        if (kind === 'ARMORED') {
            color = 0x7e22ce;       // Фиолетовый бронированный
            strokeColor = 0xe9d5ff;
            strokeWidth = 3;
            size = 33;
            hp = 2;
        } else if (kind === 'SPRINTER') {
            color = 0xe11d48;       // Алый спринтер
            strokeColor = 0xfef08a;
            strokeWidth = 2;
            size = 25;
        }

        const criticObj = this.scene.add.rectangle(x, y, size, size, color);
        criticObj.setStrokeStyle(strokeWidth, strokeColor).setDepth(1);
        this.enemies.push({ obj: criticObj, kind, hp, speed: baseSpeed, hitCooldown: 0, burstTimer: 0 });
    }

    public dismissHint(): void {
        if (this.enemyHint) {
            this.enemyHint.destroy();
            this.enemyHint = null;
        }
    }

    public onBeat(isKick: boolean): void {
        if (this.enemyHint) {
            if (isKick) {
                this.enemyHint.setColor('#fef08a');
                this.scene.tweens.add({ targets: this.enemyHint, scale: 1.15, yoyo: true, duration: 120 });
            } else {
                this.enemyHint.setColor('#f43f5e');
            }
        }

        // Спринтеры делают рывок строго на каждый удар бочки (isKick)!
        if (isKick) {
            for (const e of this.enemies) {
                if (e.kind === 'SPRINTER') {
                    e.burstTimer = 0.22;
                    e.obj.setStrokeStyle(3, 0xffffff);
                }
            }
        }
    }

    public update(seconds: number, playerX: number, playerY: number, timeNow: number, isSlowMo: boolean): void {
        const currentMultiplier = isSlowMo ? GAME_CONFIG.slowMoSpeedMultiplier : 1.0;

        for (let i = 0; i < this.enemies.length; i++) {
            const e = this.enemies[i];
            if (!e || !e.obj) continue;

            if (e.hitCooldown > 0) e.hitCooldown -= seconds;

            if (e.burstTimer > 0) {
                e.burstTimer -= seconds;
                if (e.burstTimer <= 0 && e.kind === 'SPRINTER') {
                    e.obj.setStrokeStyle(2, 0xfef08a);
                }
            }

            for (let j = 0; j < this.enemies.length; j++) {
                if (i !== j) {
                    const other = this.enemies[j];
                    if (!other || !other.obj) continue;
                    const dx = e.obj.x - other.obj.x;
                    const dy = e.obj.y - other.obj.y;
                    const distanceSq = dx * dx + dy * dy;
                    if (distanceSq < 26 * 26 && distanceSq > 0) {
                        const push = 50 * seconds / Math.sqrt(distanceSq);
                        e.obj.x += dx * push;
                        e.obj.y += dy * push;
                    }
                }
            }

            const baseAngle = Phaser.Math.Angle.Between(e.obj.x, e.obj.y, playerX, playerY);
            const flankOffset = Math.sin(timeNow * 0.002 + i) * 0.25;
            const moveAngle = baseAngle + flankOffset;

            let kindMult = 1.0;
            if (e.kind === 'ARMORED') kindMult = 0.85;
            else if (e.kind === 'SPRINTER') kindMult = e.burstTimer > 0 ? 2.2 : 0.45;

            const effectiveSpeed = e.speed * kindMult * currentMultiplier;
            e.obj.x += Math.cos(moveAngle) * effectiveSpeed * seconds;
            e.obj.y += Math.sin(moveAngle) * effectiveSpeed * seconds;

            if (i === 0 && this.enemyHint) {
                this.enemyHint.setPosition(e.obj.x, e.obj.y - 36);
            }
        }
    }

    public triggerShockwave(originX: number, originY: number, radius = 240): { x: number; y: number }[] {
        const destroyed: { x: number; y: number }[] = [];
        this.dismissHint();

        for (let i = this.enemies.length - 1; i >= 0; i--) {
            const e = this.enemies[i];
            const dist = Phaser.Math.Distance.Between(originX, originY, e.obj.x, e.obj.y);
            if (dist <= radius) {
                destroyed.push({ x: e.obj.x, y: e.obj.y });
                e.obj.destroy();
                this.enemies.splice(i, 1);
            }
        }
        return destroyed;
    }

    public checkPlayerCollision(
        playerX: number,
        playerY: number,
        isDashing: boolean
    ): { playerKilled: boolean; defeatedAt?: { x: number; y: number }; armorBrokenAt?: { x: number; y: number } } {
        for (let i = this.enemies.length - 1; i >= 0; i--) {
            const e = this.enemies[i];
            if (e.hitCooldown > 0) continue; // После сбивания брони не сталкиваемся в том же кадре

            const dist = Phaser.Math.Distance.Between(playerX, playerY, e.obj.x, e.obj.y);
            if (dist < 32) {
                if (isDashing) {
                    this.dismissHint();
                    if (e.hp > 1) {
                        // Сбиваем броню и отталкиваем врага
                        e.hp--;
                        e.hitCooldown = 0.38;
                        e.obj.setFillStyle(0xc084fc).setStrokeStyle(1, 0xffffff).setSize(28, 28);
                        const pushAngle = Phaser.Math.Angle.Between(playerX, playerY, e.obj.x, e.obj.y);
                        e.obj.x += Math.cos(pushAngle) * 65;
                        e.obj.y += Math.sin(pushAngle) * 65;
                        return { playerKilled: false, armorBrokenAt: { x: e.obj.x, y: e.obj.y } };
                    }

                    const pos = { x: e.obj.x, y: e.obj.y };
                    e.obj.destroy();
                    this.enemies.splice(i, 1);
                    return { playerKilled: false, defeatedAt: pos };
                } else {
                    return { playerKilled: true };
                }
            }
        }
        return { playerKilled: false };
    }
}
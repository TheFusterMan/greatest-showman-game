import Phaser from 'phaser';
import { GAME_CONFIG } from '../logic/rules';

export type BonusType = 'SLOW_MO' | 'HEAL' | 'SHOCKWAVE';

interface BonusItem {
    container: Phaser.GameObjects.Container;
    aura: Phaser.GameObjects.Arc;
    type: BonusType;
    life: number;
    baseY: number;
    age: number;
    active: boolean;
}

export class BonusManager {
    private pool: BonusItem[] = [];

    constructor(private scene: Phaser.Scene) {
        const types: BonusType[] = ['SLOW_MO', 'HEAL', 'SHOCKWAVE', 'SLOW_MO', 'HEAL', 'SHOCKWAVE'];
        for (const type of types) {
            this.pool.push(this.buildBonusItem(type));
        }
    }

    private buildBonusItem(type: BonusType): BonusItem {
        const container = this.scene.add.container(-200, -200).setDepth(2).setVisible(false).setActive(false);

        let color = 0x38bdf8;
        let icon = '⌛';
        let label = 'ВРЕМЯ';

        if (type === 'HEAL') {
            color = 0xf43f5e;
            icon = '❤️';
            label = 'БИС!';
        } else if (type === 'SHOCKWAVE') {
            color = 0xfacc15;
            icon = '⚡';
            label = 'ВОЛНА';
        }

        const aura = this.scene.add.circle(0, 0, 18, color, 0.25);
        const core = this.scene.add.circle(0, 0, 13, color, 0.85).setStrokeStyle(2, 0xffffff);
        const iconText = this.scene.add.text(0, -1, icon, { fontSize: '14px' }).setOrigin(0.5);
        const labelText = this.scene.add.text(0, 20, label, {
            fontFamily: "'Jost', sans-serif",
            fontSize: '10px',
            fontStyle: 'bold',
            color: '#fef08a',
            stroke: '#000000',
            strokeThickness: 2,
        }).setOrigin(0.5);

        container.add([aura, core, iconText, labelText]);

        return { container, aura, type, life: 0, baseY: 0, age: 0, active: false };
    }

    public trySpawnFromCritic(
        x: number,
        y: number,
        currentLives: number,
        maxLives: number,
        dropBonus = 0
    ): void {
        if (Math.random() > GAME_CONFIG.bonusDropChance + dropBonus) return;

        let type: BonusType = 'SLOW_MO';
        const rand = Math.random();

        if (currentLives < maxLives) {
            if (rand < 0.45) type = 'HEAL';
            else if (rand < 0.80) type = 'SLOW_MO';
            else type = 'SHOCKWAVE';
        } else {
            type = rand < 0.65 ? 'SLOW_MO' : 'SHOCKWAVE';
        }

        const item = this.pool.find(b => !b.active && b.type === type);
        if (!item) return;

        item.active = true;
        item.life = GAME_CONFIG.bonusLifespan;
        item.baseY = y;
        item.age = 0;
        item.container.setPosition(x, y).setAlpha(1).setVisible(true).setActive(true);
    }

    public update(seconds: number): void {
        for (let i = 0; i < this.pool.length; i++) {
            const b = this.pool[i];
            if (!b.active) continue;

            b.life -= seconds;
            b.age += seconds;

            b.container.y = b.baseY + Math.sin(b.age * 5) * 4;
            b.aura.setScale(1.15 + Math.sin(b.age * 7) * 0.2);

            if (b.life < 2.2) {
                b.container.setAlpha(Math.sin(this.scene.time.now * 0.02) > 0 ? 0.3 : 1);
            }

            if (b.life <= 0) {
                b.active = false;
                b.container.setVisible(false).setActive(false);
            }
        }
    }

    public checkCollision(
        playerX: number,
        playerY: number,
        extraRadius = 0
    ): { type: BonusType; x: number; y: number } | null {
        const hitRadius = 32 + extraRadius;

        for (let i = 0; i < this.pool.length; i++) {
            const b = this.pool[i];
            if (!b.active) continue;

            const dist = Phaser.Math.Distance.Between(playerX, playerY, b.container.x, b.container.y);
            if (dist < hitRadius) {
                const collected = { type: b.type, x: b.container.x, y: b.container.y };
                b.active = false;
                b.container.setVisible(false).setActive(false);
                return collected;
            }
        }
        return null;
    }
}
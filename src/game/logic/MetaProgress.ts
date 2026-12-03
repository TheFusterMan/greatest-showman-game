import { GAME_CONFIG } from './rules';

export type ShowmanStyleId = 'CLASSIC' | 'DANCER' | 'DISCO';
export type UpgradeKey = 'extraLife' | 'magnet' | 'bonusMaster' | 'rhythmGrace';

export interface MetaSave {
    stars: number;
    victories: number;
    runsCount: number;
    selectedStyle: ShowmanStyleId;
    unlockedStyles: ShowmanStyleId[];
    upgrades: Record<UpgradeKey, number>;
}

export interface StyleDefinition {
    id: ShowmanStyleId;
    name: string;
    desc: string;
    cost: number;
    color: number;
}

export const SHOWMAN_STYLES: StyleDefinition[] = [
    { id: 'CLASSIC', name: 'Классик', desc: 'Баланс шоумена', cost: 0, color: 0xd90429 },
    { id: 'DANCER', name: 'Брейкер', desc: '+15% скорость и рывок, -1 ❤️', cost: 6, color: 0x06b6d4 },
    { id: 'DISCO', name: 'Диско', desc: 'Старт с x2 Хайпа, +15% бонусов', cost: 12, color: 0xf59e0b },
];

export const UPGRADE_DEFS: { key: UpgradeKey; name: string; desc: string; max: number }[] = [
    { key: 'extraLife', name: '❤️ Запас сил', desc: '+1 макс. жизнь', max: 2 },
    { key: 'magnet', name: '🧲 Магнит софитов', desc: '+8px радиус сбора', max: 3 },
    { key: 'bonusMaster', name: '⌛ Мастер Биса', desc: '+1.2с слоу-мо и дроп', max: 3 },
    { key: 'rhythmGrace', name: '🎵 Слух', desc: '+12мс окно бита', max: 3 },
];

const STORAGE_KEY = 'showman_meta_v1';

export class MetaProgress {
    public static load(): MetaSave {
        const defaults: MetaSave = {
            stars: 0,
            victories: 0,
            runsCount: 0,
            selectedStyle: 'CLASSIC',
            unlockedStyles: ['CLASSIC'],
            upgrades: { extraLife: 0, magnet: 0, bonusMaster: 0, rhythmGrace: 0 },
        };
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return defaults;
            const parsed = JSON.parse(raw);
            return {
                ...defaults,
                ...parsed,
                upgrades: { ...defaults.upgrades, ...(parsed.upgrades || {}) },
                unlockedStyles: Array.isArray(parsed.unlockedStyles) ? parsed.unlockedStyles : ['CLASSIC'],
            };
        } catch {
            return defaults;
        }
    }

    public static save(data: MetaSave): void {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
        } catch {}
    }

    public static getUpgradeCost(level: number): number {
        return [3, 8, 16][level] ?? 999;
    }

    public static buyUpgrade(key: UpgradeKey): boolean {
        const data = this.load();
        const def = UPGRADE_DEFS.find(u => u.key === key);
        if (!def) return false;

        const lvl = data.upgrades[key] || 0;
        if (lvl >= def.max) return false;

        const cost = this.getUpgradeCost(lvl);
        if (data.stars < cost) return false;

        data.stars -= cost;
        data.upgrades[key] = lvl + 1;
        this.save(data);
        return true;
    }

    public static selectOrUnlockStyle(id: ShowmanStyleId): 'selected' | 'unlocked' | 'no_money' {
        const data = this.load();
        if (data.unlockedStyles.includes(id)) {
            data.selectedStyle = id;
            this.save(data);
            return 'selected';
        }
        const style = SHOWMAN_STYLES.find(s => s.id === id);
        if (!style || data.stars < style.cost) return 'no_money';

        data.stars -= style.cost;
        data.unlockedStyles.push(id);
        data.selectedStyle = id;
        this.save(data);
        return 'unlocked';
    }

    public static calculateRunReward(applause: number, isVictory: boolean, isEndlessBish: boolean): number {
        // Корень сглаживает рост очков от высокого хайпа:
        // ~40 000 -> 2 ★ | ~90 000 -> 3 ★ | ~250 000 -> 5 ★ | ~1 000 000 -> 10 ★
        let earned = applause > 0 ? Math.max(2, Math.floor(Math.sqrt(applause) * 0.01)) : 1;

        if (isVictory) earned += 4;
        if (isEndlessBish) earned = Math.round(earned * 1.5);
        return earned;
    }

    public static rewardRun(applause: number, isVictory: boolean, isEndlessBish: boolean): number {
        const data = this.load();
        const earned = this.calculateRunReward(applause, isVictory, isEndlessBish);
        data.stars += earned;
        data.runsCount++;
        if (isVictory) data.victories++;
        this.save(data);
        return earned;
    }

    // Итоговые модификаторы для старта забега
    public static getRunModifiers() {
        const data = this.load();
        const style = SHOWMAN_STYLES.find(s => s.id === data.selectedStyle) ?? SHOWMAN_STYLES[0];
        const upg = data.upgrades;

        const styleLifeOffset = style.id === 'DANCER' ? -1 : 0;
        return {
            styleId: style.id,
            playerColor: style.color,
            maxLives: Math.max(1, GAME_CONFIG.maxLives + upg.extraLife + styleLifeOffset),
            extraBeatWindow: upg.rhythmGrace * 0.012,
            pickupRadiusBonus: upg.magnet * 8,
            slowMoExtraSec: upg.bonusMaster * 1.2,
            bonusDropBonus: upg.bonusMaster * 0.07 + (style.id === 'DISCO' ? 0.15 : 0),
            speedMult: style.id === 'DANCER' ? 1.15 : 1.0,
            dashDurationBonus: style.id === 'DANCER' ? 0.04 : 0,
            startHype: style.id === 'DISCO' ? 2 : 1,
        };
    }

    public static resetAll(resetTutorial = false): void {
        try {
            localStorage.removeItem(STORAGE_KEY);
            localStorage.removeItem('showman_best_applause');
            if (resetTutorial) {
                localStorage.removeItem('showman_tutorial_done');
            }
        } catch {}
    }
}

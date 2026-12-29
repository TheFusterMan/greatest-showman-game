export const GAME_CONFIG = {
    playerSpeed: 270,
    dashSpeed: 820,
    onBeatDashDuration: 0.20,
    casualMissDashDuration: 0.16,
    onBeatPoints: 100,
    beatBonusesPerSpotlight: 6,
    bpmRange: { min: 80, max: 92 },
    beatWindowRange: { fair: 0.130, strict: 0.095 },
    phase2TargetSpotlights: 5,
    phase3TargetSpotlights: 12,
    phase4TargetSpotlights: 20,
    criticSpeedPhase1: { min: 110, max: 155 },
    criticSpeedPhase2: { min: 185, max: 235 },
    criticSpeedPhase3: { min: 200, max: 245 },
    invulnerabilityDuration: 1.8,
    dashGraceDuration: 0.3,
    casualSpeedMultiplier: 0.7,
    maxLives: 3,

    // Настройки бонусов:
    bonusDropChance: 0.45,       // 45% шанс дропа при сбивании критика
    bonusLifespan: 8.0,          // Секунд до исчезновения бонуса с пола
    slowMoDuration: 5.0,         // Длительность замедления времени
    slowMoSpeedMultiplier: 0.35, // Насколько медленнее ползут враги
    DEBUG: false,                // Отладочная панель [F3], бейдж версии, сброс прогресса, [T] и логи
} as const;

export const GAME_VERSION = '0.8.0-alpha';

export type BeatRating = 'ОТЛИЧНО' | 'ХОРОШО' | 'РАНО' | 'ПОЗДНО';

// В первой половине такта сравниваем нажатие с прошедшим ударом, во второй — с ближайшим будущим.
export function judgeBeat(elapsed: number, beatDuration: number, hitWindow: number): { hit: boolean; rating: BeatRating } {
    const offset = elapsed > beatDuration / 2 ? elapsed - beatDuration : elapsed;
    const distance = Math.abs(offset);
    if (distance <= hitWindow / 2) return { hit: true, rating: 'ОТЛИЧНО' };
    if (distance <= hitWindow) return { hit: true, rating: 'ХОРОШО' };
    return { hit: false, rating: offset < 0 ? 'РАНО' : 'ПОЗДНО' };
}

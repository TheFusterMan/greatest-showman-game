export type GamePhase = 'PLAYING' | 'PAUSED' | 'VICTORY_CHOICE' | 'GAME_OVER';
import { GAME_CONFIG } from './rules';
import { MetaProgress } from './MetaProgress';
import { safeUUID } from '../../analytics';

export interface BeatTick {
    isBeat: boolean;
    isKick: boolean;
    progress: number;
}

export class GameState {
    public readonly mods = MetaProgress.getRunModifiers();

    public readonly runId: string = safeUUID();
    public dashesTotal = 0;
    public dashesOnBeat = 0;
    public usedCasualInRun = false;
    public gameOverTracked = false;

    public phase: GamePhase = 'PLAYING';
    public applause = 0;
    public bestApplause = 0;
    public act = 1;
    public spotlightsCaught = 0;
    public hype = this.mods.startHype;

    private beatTimer = 0;
    private beatCounter = 0;

    public beatBonusQuota = 6;
    public gameTime = 0;
    public currentStage: 1 | 2 | 3 | 4 = 1;

    public isCasualMode = false;
    public maxLives: number = this.mods.maxLives;
    public lives: number = this.mods.maxLives;
    public invulnerableTimer = 2.0;

    public slowMoTimer = 0;
    public isEndlessBish = false;
    public victoryReached = false;

    public get isSlowMo(): boolean {
        return this.slowMoTimer > 0;
    }

    public toggleCasualMode(): boolean {
        this.isCasualMode = !this.isCasualMode;
        return this.isCasualMode;
    }

    constructor() {
        this.bestApplause = parseInt(localStorage.getItem('showman_best_applause') || '0', 10);
    }

    public recordDashAttempt(onBeat: boolean): void {
        this.dashesTotal++;
        if (onBeat) this.dashesOnBeat++;
    }   

    public togglePause(): boolean {
        if (this.phase === 'GAME_OVER' || this.phase === 'VICTORY_CHOICE') return false;
        this.phase = this.phase === 'PAUSED' ? 'PLAYING' : 'PAUSED';
        return this.phase === 'PAUSED';
    }

    public getCurrentBpm(): number {
        const minBpm = GAME_CONFIG.bpmRange.min;
        const maxBpm = GAME_CONFIG.bpmRange.max;
        const factor = Math.min(1, (this.hype - 1) / 7);
        return Math.round(minBpm + factor * (maxBpm - minBpm));
    }

    public getCurrentBeatWindow(): number {
        const fair = GAME_CONFIG.beatWindowRange.fair;
        const strict = GAME_CONFIG.beatWindowRange.strict;
        const factor = Math.min(1, (this.hype - 1) / 7);
        return (fair - factor * (fair - strict)) + this.mods.extraBeatWindow;
    }

    public evaluateBeat(): { hit: boolean; rating: 'ОТЛИЧНО' | 'ХОРОШО' | 'РАНО' | 'ПОЗДНО' } {
        const beatTime = 60 / this.getCurrentBpm();
        const window = this.getCurrentBeatWindow();

        let diff = this.beatTimer;
        if (diff > beatTime / 2) diff = diff - beatTime;

        const absDiff = Math.abs(diff);

        if (absDiff <= window * 0.5) return { hit: true, rating: 'ОТЛИЧНО' };
        else if (absDiff <= window) return { hit: true, rating: 'ХОРОШО' };
        else return { hit: false, rating: diff < 0 ? 'РАНО' : 'ПОЗДНО' };
    }

    public updateBeat(seconds: number): BeatTick {
        this.gameTime += seconds;

        if (this.slowMoTimer > 0) {
            this.slowMoTimer = Math.max(0, this.slowMoTimer - seconds);
        }

        const beatTime = 60 / this.getCurrentBpm();
        this.beatTimer += seconds;
        const progress = Math.min(1, this.beatTimer / beatTime);
        let isBeat = false;
        let isKick = false;

        if (this.beatTimer >= beatTime) {
            this.beatTimer -= beatTime;
            this.beatCounter++;
            isBeat = true;
            isKick = this.beatCounter % 2 === 0;
        }

        return { isBeat, isKick, progress };
    }

    public activateSlowMo(): void {
        this.slowMoTimer = GAME_CONFIG.slowMoDuration + this.mods.slowMoExtraSec;
    }

    public heal(amount = 1): boolean {
        if (this.lives < this.maxLives) {
            this.lives = Math.min(this.maxLives, this.lives + amount);
            return true;
        }
        return false;
    }

    public registerArmorBroken(): void {
        this.applause += 75 * this.hype;
        this.updateBestScore();
    }

    public registerCriticDefeated(): void {
        this.applause += 150 * this.hype;
        this.hype++;
        this.updateBestScore();
    }

    public registerSpotlightCaught(): { isNewAct: boolean; phaseSwitched: boolean } {
        this.spotlightsCaught++;
        this.applause += 300 * this.hype;
        this.hype++;
        this.beatBonusQuota = 6;
        this.updateBestScore();

        let phaseSwitched = false;
        if (this.spotlightsCaught >= GAME_CONFIG.phase4TargetSpotlights && this.currentStage < 4) {
            this.currentStage = 4;
            phaseSwitched = true;
        } else if (this.spotlightsCaught >= GAME_CONFIG.phase3TargetSpotlights && this.currentStage < 3) {
            this.currentStage = 3;
            phaseSwitched = true;
        } else if (this.spotlightsCaught >= GAME_CONFIG.phase2TargetSpotlights && this.currentStage < 2) {
            this.currentStage = 2;
            phaseSwitched = true;
        }

        const isNewAct = this.spotlightsCaught % 3 === 0;
        if (isNewAct) this.act++;

        return { isNewAct, phaseSwitched };
    }

    public registerHitOnBeatBonus(): boolean {
        if (this.beatBonusQuota <= 0) return false;
        this.beatBonusQuota--;
        this.applause += 100 * this.hype;
        this.updateBestScore();
        return true;
    }

    public takeDamage(): { tookDamage: boolean; survives: boolean; remainingLives: number } {
        if (this.invulnerableTimer > 0) {
            return { tookDamage: false, survives: true, remainingLives: this.lives };
        }

        this.lives--;
        this.hype = 1;
        this.invulnerableTimer = GAME_CONFIG.invulnerabilityDuration;

        if (this.lives <= 0) {
            this.triggerGameOver();
            return { tookDamage: true, survives: false, remainingLives: 0 };
        }

        return { tookDamage: true, survives: true, remainingLives: this.lives };
    }

    public triggerGameOver(): void {
        this.phase = 'GAME_OVER';
    }

    private updateBestScore(): void {
        if (this.applause > this.bestApplause) {
            this.bestApplause = this.applause;
            localStorage.setItem('showman_best_applause', this.bestApplause.toString());
        }
    }
}
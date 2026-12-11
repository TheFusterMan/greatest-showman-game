import Phaser from 'phaser';
import type { Performer } from './art';
import { GAME_CONFIG } from './logic/rules';
import type { TouchControls } from './ui/TouchControls';
import type { ParticleManager } from './vfx/ParticleManager';

interface MovementBounds {
    left: number;
    right: number;
    top: number;
    bottom: number;
}

// Сцена решает, разрешён ли рывок. Здесь меняются направление, скорость и координаты артиста.
export class PlayerMovement {
    private readonly arrows: Phaser.Types.Input.Keyboard.CursorKeys;
    private readonly wasd: Record<'up' | 'down' | 'left' | 'right', Phaser.Input.Keyboard.Key>;
    private directionX = 1;
    private directionY = 0;
    private dashSecondsLeft = 0;
    private graceSecondsLeft = 0;
    private dashVisible = false;
    public hasMoveInput = false;

    constructor(
        keyboard: Phaser.Input.Keyboard.KeyboardPlugin,
        private readonly touch: TouchControls,
        private readonly player: Performer,
        private readonly particles: ParticleManager,
        private readonly bounds: MovementBounds,
    ) {
        this.arrows = keyboard.createCursorKeys();
        const keys = Phaser.Input.Keyboard.KeyCodes;
        this.wasd = {
            up: keyboard.addKey(keys.W),
            down: keyboard.addKey(keys.S),
            left: keyboard.addKey(keys.A),
            right: keyboard.addKey(keys.D),
        };
    }

    public get isDashing(): boolean {
        return this.dashSecondsLeft > 0;
    }

    public get canHitCritic(): boolean {
        return this.isDashing || this.graceSecondsLeft > 0;
    }

    public startDash(duration: number): void {
        this.dashSecondsLeft = duration;
        this.graceSecondsLeft = 0;
    }

    public update(seconds: number, walkSpeed: number): void {
        const dashSeconds = this.advanceDash(seconds);
        const isWalking = this.readDirection();

        // Рывок может закончиться в середине кадра. Оставшееся время игрок идёт пешком.
        const walkSeconds = isWalking ? seconds - dashSeconds : 0;
        const distance = dashSeconds * GAME_CONFIG.dashSpeed + walkSeconds * walkSpeed;
        const nextX = this.player.x + this.directionX * distance;
        const nextY = this.player.y + this.directionY * distance;
        this.player.x = Phaser.Math.Clamp(nextX, this.bounds.left, this.bounds.right);
        this.player.y = Phaser.Math.Clamp(nextY, this.bounds.top, this.bounds.bottom);
    }

    private advanceDash(seconds: number): number {
        const dashSeconds = Math.min(seconds, this.dashSecondsLeft);
        if (this.isDashing) {
            this.dashSecondsLeft -= dashSeconds;
            this.particles.spawnDanceDust(this.player.x, this.player.y);
            if (!this.isDashing) {
                // Сразу после рывка ещё можно сбить критика.
                this.graceSecondsLeft = GAME_CONFIG.dashGraceDuration - (seconds - dashSeconds);
            }
        } else if (this.graceSecondsLeft > 0) {
            this.graceSecondsLeft -= seconds;
        }

        if (this.dashVisible !== this.canHitCritic) {
            this.dashVisible = this.canHitCritic;
            this.player.setDashing(this.dashVisible);
        }
        return dashSeconds;
    }

    private readDirection(): boolean {
        const left = this.arrows.left.isDown || this.wasd.left.isDown;
        const right = this.arrows.right.isDown || this.wasd.right.isDown;
        const up = this.arrows.up.isDown || this.wasd.up.isDown;
        const down = this.arrows.down.isDown || this.wasd.down.isDown;
        this.hasMoveInput = left || right || up || down || this.touch.moveX !== 0 || this.touch.moveY !== 0;

        let dx = 0;
        let dy = 0;
        if (left) dx--;
        if (right) dx++;
        if (up) dy--;
        if (down) dy++;
        if (dx === 0 && dy === 0) {
            dx = this.touch.moveX;
            dy = this.touch.moveY;
        }

        const length = Math.hypot(dx, dy);
        // Без ввода артист стоит, а рывок сохраняет последнее направление.
        if (length === 0) return false;

        // По диагонали артист проходит столько же, сколько по прямой.
        this.directionX = dx / length;
        this.directionY = dy / length;
        return true;
    }
}

import Phaser from 'phaser';
import theatreUrl from '../assets/theatre.webp';
import spritesUrl from '../assets/performers.webp';
import type { ShowmanStyleId } from './logic/MetaProgress';
import { ARENA } from './viewport';

const SHEET = 'show-art';
const STAGE = 'theatre';
const FRAME_SIZE = 256;
export const ART_FRAMES = {
    CLASSIC: 0, DANCER: 1, DISCO: 2,
    NORMAL: 3, ARMORED: 4, SPRINTER: 5,
    SLOW_MO: 6, HEAL: 7, SHOCKWAVE: 8, SPOTLIGHT: 9,
} as const;

export function loadArt(scene: Phaser.Scene): void {
    if (!scene.textures.exists(STAGE)) scene.load.image(STAGE, theatreUrl);
    if (!scene.textures.exists(SHEET)) {
        scene.load.spritesheet(SHEET, spritesUrl, { frameWidth: FRAME_SIZE, frameHeight: FRAME_SIZE });
    }
}

export function drawStage(scene: Phaser.Scene): void {
    scene.add.image(ARENA.width / 2, ARENA.height / 2, STAGE)
        .setDisplaySize(ARENA.width, ARENA.height).setDepth(-1);
}

export function artImage(scene: Phaser.Scene, x: number, y: number, name: keyof typeof ART_FRAMES, size: number) {
    return scene.add.image(x, y, SHEET, ART_FRAMES[name]).setDisplaySize(size, size);
}

export class Performer extends Phaser.GameObjects.Container {
    private readonly dashFlash: Phaser.GameObjects.Star;

    constructor(scene: Phaser.Scene, x: number, y: number, style: ShowmanStyleId) {
        super(scene, x, y);
        this.dashFlash = scene.add.star(0, 0, 8, 18, 28, 0xffd451, 0.8)
            .setStrokeStyle(1.5, 0xfff2c5).setVisible(false);
        this.add([this.dashFlash, artImage(scene, 0, 0, style, 46)]);
        this.setSize(32, 32).setDepth(2);
        scene.add.existing(this);
    }

    setDashing(active: boolean): void {
        this.dashFlash.setVisible(active);
    }
}

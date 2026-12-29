import type Phaser from 'phaser';

// Слава всегда находится под кнопкой звука, независимо от сцены.
const FAME_MAX_WIDTH = 116;

export function createFameCounter(scene: Phaser.Scene, value: string): Phaser.GameObjects.Text {
    const label = scene.add.text(33, 75, '', {
        fontFamily: "'Jost', sans-serif",
        fontSize: '16px',
        color: '#facc15',
        fontStyle: 'bold',
    }).setOrigin(0, 0.5).setDepth(5);

    updateFameCounter(label, value);
    return label;
}

export function updateFameCounter(label: Phaser.GameObjects.Text, value: string): void {
    label.setText(value);
    label.setScale(Math.min(1, FAME_MAX_WIDTH / label.width));
}

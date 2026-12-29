import Phaser from 'phaser';
import { AudioSystem } from '../audio/AudioSystem';

// Одна позиция кнопки для меню, обучения и забега.
export function createMuteButton(scene: Phaser.Scene): void {
    const x = 70;
    const y = 40;
    const button = scene.add.rectangle(x, y, 74, 42, 0x1f070e, 0.9)
        .setStrokeStyle(2, 0xfbbf24, 0.75)
        .setDepth(37)
        .setInteractive({ useHandCursor: true });
    const label = scene.add.text(x, y, '', {
        fontFamily: "'Jost', sans-serif",
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#fef08a',
    }).setOrigin(0.5).setDepth(38);

    const refresh = () => label.setText(AudioSystem.isMuted ? '🔇 [V]' : '🔊 [V]');
    const toggle = () => {
        AudioSystem.toggleMute();
        refresh();
    };
    refresh();
    button.on('pointerdown', toggle);
    const keyboard = scene.input.keyboard!;
    const onKey = (event: KeyboardEvent) => {
        if (!event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) toggle();
    };
    keyboard.on('keydown-V', onKey);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => keyboard.off('keydown-V', onKey));
}

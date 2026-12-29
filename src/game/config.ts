import Phaser from 'phaser';
import { renderSize, watchRenderSize } from './viewport';
import { GameScene } from './GameScene';
import { TutorialScene } from './TutorialScene';
import { MenuScene } from './MenuScene';

export function createGame(parent: string): Phaser.Game {
  const host = document.getElementById(parent) ?? document.body;
  const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    parent: host,
    input: { activePointers: 2 },
    audio: { noAudio: true }, // Звук воспроизводит AudioSystem в одном AudioContext.
    callbacks: { postBoot: game => watchRenderSize(game, host) },
    backgroundColor: '#180509',
    scene: [MenuScene, TutorialScene, GameScene],
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      ...renderSize(host),
    },
    render: {
      powerPreference: 'high-performance',
      roundPixels: false,
    }
  };

  return new Phaser.Game(config);
}
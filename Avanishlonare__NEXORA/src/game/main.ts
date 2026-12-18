/**
 * NEXORA - THE LIVING WORLD
 * Main Game Configuration
 */

import Phaser from 'phaser';
import { Boot } from './scenes/Boot';
import { MainMenu } from './scenes/MainMenu';
import { GameScene } from './scenes/GameScene';
import { HowToPlay } from './scenes/HowToPlay';
import { GameOver } from './scenes/GameOver';
import { WorldSettings } from './scenes/WorldSettings';

const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    width: 960,
    height: 704,
    parent: 'game-container',
    backgroundColor: '#1a1f2d',
    physics: {
        default: 'arcade',
        arcade: {
            gravity: { x: 0, y: 0 },
            debug: false
        }
    },
    scene: [Boot, MainMenu, WorldSettings, GameScene, HowToPlay, GameOver],
    input: {
        keyboard: true,
        gamepad: true
    },
    scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH
    }
};

window.addEventListener('load', () => {
    // The game instance is needed to keep Phaser running
    // We don't need to store it as it's managed by Phaser internally
    void new Phaser.Game(config);
});
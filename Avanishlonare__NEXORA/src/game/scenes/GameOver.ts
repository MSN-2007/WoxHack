/**
 * NEXORA - THE LIVING WORLD
 * Game Over / End Screen Scene
 */

import Phaser from 'phaser';

export class GameOver extends Phaser.Scene {
    constructor() {
        super({ key: 'GameOver' });
    }

    create() {
        // Background
        this.add.rectangle(512, 384, 960, 704, 0x1a1f2d);

        // Title
        this.add.text(512, 150, 'GAME COMPLETE', {
            fontFamily: 'Arial Black, sans-serif',
            fontSize: '36px',
            color: '#ffffff',
            fontStyle: 'bold'
        }).setOrigin(0.5);

        // Score
        const finalScore = (window as any).finalScore || 0;
        this.add.text(512, 250, `Final Score: ${finalScore}`, {
            fontFamily: 'Arial',
            fontSize: '28px',
            color: '#ffffcc'
        }).setOrigin(0.5);

        // Restart button - using a container with background rectangle and text
        const restartContainer = this.add.container(460, 400);

        const restartBg = this.add.rectangle(0, 0, 160, 40, 0x4a90d9);
        const restartBtn = this.add.text(0, 0, 'RESTART', {
            fontFamily: 'Arial, sans-serif',
            fontSize: '24px',
            color: '#ffffff',
            fontStyle: 'bold'
        });

        restartContainer.add([restartBg, restartBtn]);
        restartContainer.setDepth(100);

        restartBtn.setInteractive();
        restartBtn.once('pointerdown', () => {
            this.scene.start('MainMenu');
        });

        // Menu button
        const menuContainer = this.add.container(460, 480);

        const menuBtn = this.add.text(0, 0, 'MAIN MENU', {
            fontFamily: 'Arial, sans-serif',
            fontSize: '20px',
            color: '#cccccc'
        });

        menuContainer.add([menuBtn]);

        menuBtn.setInteractive();
        menuBtn.once('pointerdown', () => {
            this.scene.start('MainMenu');
        });

        // Any key or click to return
        this.input.once('pointerdown', () => {
            this.scene.start('MainMenu');
        });

        this.input.keyboard?.once('keydown', () => {
            this.scene.start('MainMenu');
        });
    }
}
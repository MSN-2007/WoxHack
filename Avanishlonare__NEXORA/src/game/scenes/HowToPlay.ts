/**
 * NEXORA - THE LIVING WORLD
 * How to Play Scene
 */

import Phaser from 'phaser';

export class HowToPlay extends Phaser.Scene {
    constructor() {
        super({ key: 'HowToPlay' });
    }

    create() {
        // Background
        this.add.rectangle(512, 384, 960, 704, 0x1a1f2d);

        // Title
        this.add.text(512, 50, 'HOW TO PLAY', {
            fontFamily: 'Arial Black, sans-serif',
            fontSize: '36px',
            color: '#ffffff',
            fontStyle: 'bold'
        }).setOrigin(0.5);

        // Instructions
        const instructions = [
            'CONTROLS:',
            '• Arrow Keys / WASD: Move TEJA around the world',
            '• Enter / A Button: Talk to NPCs',
            '• Escape / B Button: Close dialogue',
            '',
            'GAMEPLAY:',
            '• Explore the procedurally generated world',
            '• Talk to intelligent NPCs who understand your questions',
            '• Collect crystals, orbs, and relics',
            '• Complete your objectives',
            '• Earn points for discoveries',
            '',
            'WORLD SETTINGS:',
            '• Easy: More paths, fewer obstacles, helpful clues',
            '• Medium: Balanced exploration with challenges',
            '• Hard: Complex layouts, hidden secrets',
            '',
            'NPCs INTEGRATE WITH GEMINI AI:',
            '• Ask anything: "Where are the crystals?"',
            '• NPCs remember past conversations',
            '• NPCs know your progress and the world state',
            '',
            'Press any key to return to menu...'
        ];

        this.add.text(512, 150, instructions.join('\n'), {
            fontFamily: 'Arial, sans-serif',
            fontSize: '14px',
            color: '#cccccc',
            align: 'left',
            wordWrap: { width: 700 }
        }).setOrigin(0.5);

        // Controller section
        this.add.text(512, 460, 'CONTROLLER SUPPORT', {
            fontFamily: 'Arial Black, sans-serif',
            fontSize: '20px',
            color: '#ffffff'
        }).setOrigin(0.5);

        const controllerIcons = [
            'LEFT STICK: Move TEJA',
            'A BUTTON: Talk to NPCs',
            'B BUTTON: Close dialogue',
            'Y BUTTON: View objectives'
        ];

        this.add.text(512, 490, controllerIcons.join('\n'), {
            fontFamily: 'Arial, sans-serif',
            fontSize: '16px',
            color: '#aaaaaa'
        }).setOrigin(0.5);

        // Back button - make larger for better click area
        const backButton = this.add.text(512, 620, '← BACK TO MENU', {
            fontFamily: 'Arial, sans-serif',
            fontSize: '18px',
            color: '#4a90d9',
            fontStyle: 'bold'
        }).setOrigin(0.5).setInteractive({ pixelPerfect: true });

        backButton.once('pointerdown', () => {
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
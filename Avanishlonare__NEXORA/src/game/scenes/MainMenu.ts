/**
 * NEXORA - THE LIVING WORLD
 * Main Menu Scene
 */

import Phaser from 'phaser';

interface GameSettings {
    difficulty: 'Easy' | 'Medium' | 'Hard';
    environment: 'Enchanted Forest' | 'Desert Ruins' | 'Frozen Valley';
    challenge: 'Exploration' | 'Treasure Hunt' | 'Collection Challenge';
}

export class MainMenu extends Phaser.Scene {
    private selectedDifficulty: GameSettings['difficulty'] = 'Easy';
    private selectedEnvironment: GameSettings['environment'] = 'Enchanted Forest';
    private selectedChallenge: GameSettings['challenge'] = 'Exploration';

    constructor() {
        super({ key: 'MainMenu' });
    }

    create() {
        // Background
        this.add.rectangle(512, 384, 960, 704, 0x1a1f2d);

        // NEXORA Title
        this.add.text(512, 80, 'NEXORA', {
            fontFamily: 'Arial Black, sans-serif',
            fontSize: '64px',
            color: '#ffffff',
            fontStyle: 'bold',
            align: 'center'
        }).setOrigin(0.5);

        this.add.text(512, 130, 'THE LIVING WORLD', {
            fontFamily: 'Arial, sans-serif',
            fontSize: '24px',
            color: '#a0a0a0',
            align: 'center'
        }).setOrigin(0.5);

        // Subtitle
        this.add.text(512, 170, 'Every world is different. Every NPC is intelligent.', {
            fontFamily: 'Arial, sans-serif',
            fontSize: '16px',
            color: '#888888',
            align: 'center',
            maxLines: 2
        }).setOrigin(0.5);

        // Menu buttons
        const buttonY = 240;
        const buttonWidth = 280;
        const buttonHeight = 50;

        // Play Button
        const playButton = this.add.rectangle(512, buttonY, buttonWidth, buttonHeight, 0x4a90d9)
            .setStrokeStyle(2, 0xffffff);

        playButton.setInteractive();
        playButton.once('pointerdown', () => this.startGame());

        this.add.text(512, buttonY, 'PLAY', {
            fontFamily: 'Arial, sans-serif',
            fontSize: '24px',
            color: '#ffffff',
            fontStyle: 'bold'
        }).setOrigin(0.5);

        // World Settings Button
        this.add.rectangle(512, buttonY + 70, buttonWidth, buttonHeight, 0x5a5a5a)
            .setStrokeStyle(2, 0xffffff)
            .setInteractive()
            .once('pointerdown', () => this.showSettings());

        this.add.text(512, buttonY + 70, 'WORLD SETTINGS', {
            fontFamily: 'Arial, sans-serif',
            fontSize: '16px',
            color: '#ffffff'
        }).setOrigin(0.5);

        // How to Play Button
        this.add.rectangle(512, buttonY + 140, buttonWidth, buttonHeight, 0x5a5a5a)
            .setStrokeStyle(2, 0xffffff)
            .setInteractive()
            .once('pointerdown', () => this.scene.start('HowToPlay'));

        this.add.text(512, buttonY + 140, 'HOW TO PLAY', {
            fontFamily: 'Arial, sans-serif',
            fontSize: '16px',
            color: '#ffffff'
        }).setOrigin(0.5);

        // Credits Button
        this.add.rectangle(512, buttonY + 210, buttonWidth, buttonHeight, 0x5a5a5a)
            .setStrokeStyle(2, 0xffffff)
            .setInteractive()
            .once('pointerdown', () => this.showCredits());

        this.add.text(512, buttonY + 210, 'CREDITS', {
            fontFamily: 'Arial, sans-serif',
            fontSize: '20px',
            color: '#ffffff'
        }).setOrigin(0.5);

        // Footer
        this.add.text(512, 680, 'TEJA explores the living world', {
            fontFamily: 'Arial, sans-serif',
            fontSize: '14px',
            color: '#666666'
        }).setOrigin(0.5);
    }

    startGame() {
        // Store settings for game
        (window as any).gameSettings = {
            difficulty: this.selectedDifficulty,
            environment: this.selectedEnvironment,
            challenge: this.selectedChallenge
        };

        // Pass seed to game scene
        const seed = Math.floor(Math.random() * 10000);

        // Start the game scene
        this.scene.start('NexoraGame', { seed });
    }

    showSettings() {
        // Start the World Settings scene to show seed preview and world characteristics
        this.scene.start('WorldSettings');
    }

    showCredits() {
        this.scene.stop();
        alert('NEXORA – The Living World\n\nTeam: NEXORA\nMain Character: TEJA\n\nOriginal codebase: AgentWorld (MIT License)\nModifications by NEXORA Team\n\nBuilt with Phaser 3, TypeScript, and Vite\nPowered by AI for NPC conversations');
    }
}
/**
 * NEXORA - THE LIVING WORLD
 * World Settings Scene
 */

import Phaser from 'phaser';
import { SeededRNG, WorldGenerator } from './Boot';

export class WorldSettings extends Phaser.Scene {
    private seedInput: string = '';
    private seedTextObj!: Phaser.GameObjects.Text;
    private characteristicsText!: Phaser.GameObjects.Text;

    constructor() {
        super({ key: 'WorldSettings' });
    }

    init(data: { seed?: number }) {
        if (data.seed) {
            this.seedInput = data.seed.toString();
        }
    }

    create() {

        // Title
        this.add.text(480, 80, 'WORLD SETTINGS', {
            fontFamily: 'Arial',
            fontSize: '32px',
            color: '#ffffff',
            fontStyle: 'bold'
        }).setOrigin(0.5);

        // Seed input label
        this.add.text(350, 160, 'World Seed:', {
            fontFamily: 'Arial',
            fontSize: '18px',
            color: '#ffffff'
        }).setOrigin(0.5);

        // Seed text display (editable via number keys)
        this.seedTextObj = this.add.text(480, 200, this.seedInput || 'Random', {
            fontFamily: 'Arial',
            fontSize: '24px',
            color: '#ffff00',
            backgroundColor: 'rgba(0,0,0,0.5)',
            padding: { left: 10, top: 5 }
        }).setOrigin(0.5).setName('seedText');

        // Generate button
        const generateBtn = this.add.rectangle(480, 280, 180, 50, 0x4a90d9, 0.8)
            .setStrokeStyle(2, 0xcccccc)
            .setDepth(10)
            .setName('generateBtn')
            .setInteractive();

        this.add.text(480, 280, 'GENERATE', {
            fontFamily: 'Arial',
            fontSize: '16px',
            color: '#ffffff'
        }).setOrigin(0.5);

        // Characteristics preview
        this.add.text(480, 360, 'World Characteristics:', {
            fontFamily: 'Arial',
            fontSize: '18px',
            color: '#ffffff'
        }).setOrigin(0.5);

        this.characteristicsText = this.add.text(480, 400, 'Click GENERATE to preview', {
            fontFamily: 'Arial',
            fontSize: '14px',
            color: '#cccccc',
            backgroundColor: 'rgba(0,0,0,0.3)',
            padding: { left: 10, top: 5 },
            wordWrap: { width: 400 },
            align: 'center'
        }).setOrigin(0.5).setName('characteristics');

        // Back button
        const backBtn = this.add.rectangle(480, 560, 100, 40, 0x666666, 0.8)
            .setStrokeStyle(2, 0xcccccc)
            .setDepth(10)
            .setInteractive();

        this.add.text(480, 560, 'BACK', {
            fontFamily: 'Arial',
            fontSize: '14px',
            color: '#ffffff'
        }).setOrigin(0.5);

        // Generate preview
        this.generateWorldPreview();

        // Button interactions
        generateBtn.on('pointerover', () => generateBtn.setFillStyle(0x66ccff, 0.9));
        generateBtn.on('pointerout', () => generateBtn.setFillStyle(0x4a90d9, 0.8));
        generateBtn.on('pointerdown', () => {
            this.goToGame();
        });

        backBtn.on('pointerover', () => backBtn.setFillStyle(0x999999, 0.9));
        backBtn.on('pointerout', () => backBtn.setFillStyle(0x666666, 0.8));
        backBtn.on('pointerdown', () => {
            this.scene.start('MainMenu');
        });
    }

    generateWorldPreview() {
        const seed = this.seedInput ? parseInt(this.seedInput) || Date.now() : Date.now();
        const generator = new WorldGenerator(seed);
        const features = generator.generateFeatures(960, 704);

        let text = `Theme: ${features.worldTheme}\n`;
        text += `Collectibles: ${features.collectiblePositions.length}`;
        text += `\nNPCs: ${features.npcPositions.length}`;

        this.characteristicsText.setText(text);
    }

    goToGame() {
        const seed = this.seedInput ? parseInt(this.seedInput) || Date.now() : Date.now();
        this.scene.start('NexoraGame', { seed });
    }
}
/**
 * NEXORA - THE LIVING WORLD
 * Boot Scene - Loads game assets and initializes world generation
 */

import Phaser from 'phaser';

/**
 * Seeded Random Number Generator for deterministic world generation
 */
export class SeededRNG {
    private seed: number;

    constructor(seed: number) {
        this.seed = seed;
    }

    /**
     * Generate a pseudo-random number between 0 and 1 using the seed
     */
    random(): number {
        const x = Math.sin(this.seed * 9301 + 4324983) * 999999;
        this.seed = Math.floor(Math.abs(x)) % 2147483647;
        return this.seed / 2147483647;
    }

    /**
     * Generate a random integer between min and max (inclusive)
     */
    randomInt(min: number, max: number): number {
        return Math.floor(this.random() * (max - min + 1)) + min;
    }

    /**
     * Generate a random float between min and max
     */
    randomFloat(min: number, max: number): number {
        return this.random() * (max - min) + min;
    }

    /**
     * Random boolean with equal probability
     */
    randomBool(): boolean {
        return this.random() >= 0.5;
    }

    /**
     * Shuffle an array in place using the seeded RNG
     */
    shuffle<T>(array: T[]): T[] {
        for (let i = array.length - 1; i > 0; i--) {
            const j = this.randomInt(0, i);
            [array[i], array[j]] = [array[j], array[i]];
        }
        return array;
    }
}

/**
 * World generation utility for problem 9.12 (Worlds Without Limits)
 */
export class WorldGenerator {
    private rng: SeededRNG;

    constructor(seed: number) {
        this.rng = new SeededRNG(seed);
    }

    /**
     * Generate world features based on seed
     */
    generateFeatures(width: number, height: number): {
        collectiblePositions: { x: number; y: number }[];
        npcPositions: { x: number; y: number }[];
        worldTheme: string;
    } {
        const collectiblePositions: { x: number; y: number }[] = [];
        const npcpPositions: { x: number; y: number }[] = [];

        // Themes based on seed
        const themes = ['crystal', 'forest', 'desert', 'ocean', 'volcanic'];
        const worldTheme = themes[this.rng.randomInt(0, themes.length - 1)];

        // Generate collectibles (scattered around the world)
        const numCollectibles = 20 + this.rng.randomInt(0, 10);
        for (let i = 0; i < numCollectibles; i++) {
            collectiblePositions.push({
                x: this.rng.randomInt(100, 860),
                y: this.rng.randomInt(100, 600)
            });
        }

        // Generate NPCs (2-5 based on seed)
        const numNPCs = 2 + this.rng.randomInt(0, 3);
        for (let i = 0; i < numNPCs; i++) {
            npcPositions.push({
                x: this.rng.randomInt(150, 810),
                y: this.rng.randomInt(400, 650)
            });
        }

        return { collectiblePositions, npcPositions, worldTheme };
    }

    /**
     * Get world characteristics based on seed
     */
    getWorldCharacteristics(seed: number): {
        difficulty: number;  // 0-1 scale
        richness: number;      // 0-1 scale
        mystery: number;       // 0-1 scale
    } {
        const tempRng = new SeededRNG(seed);
        return {
            difficulty: tempRng.random(),
            richness: tempRng.random(),
            mystery: tempRng.random()
        };
    }
}

export class Boot extends Phaser.Scene {
    constructor() {
        super({ key: 'Boot' });
    }

    preload() {
        // Generate placeholder textures at runtime
        const tilesCanvas = document.createElement('canvas');
        tilesCanvas.width = 64;
        tilesCanvas.height = 64;
        const tilesCtx = tilesCanvas.getContext('2d');
        if (tilesCtx) {
            tilesCtx.fillStyle = '#4a90d9';
            tilesCtx.fillRect(0, 0, 64, 64);
            tilesCtx.strokeStyle = '#3a70c9';
            tilesCtx.lineWidth = 1;
            tilesCtx.strokeRect(0, 0, 64, 64);
        }
        this.textures.addCanvas('tiles', tilesCanvas);

        // Generate player sprite
        const playerCanvas = document.createElement('canvas');
        playerCanvas.width = 40;
        playerCanvas.height = 60;
        const playerCtx = playerCanvas.getContext('2d');
        if (playerCtx) {
            playerCtx.fillStyle = '#ffcc00';
            playerCtx.fillRect(5, 10, 30, 20);
            playerCtx.fillStyle = '#ffffff';
            playerCtx.fillRect(5, 35, 30, 25);
        }
        this.textures.addCanvas('player', playerCanvas);

        // Generate NPC sprite
        const npcCanvas = document.createElement('canvas');
        npcCanvas.width = 40;
        npcCanvas.height = 60;
        const npcCtx = npcCanvas.getContext('2d');
        if (npcCtx) {
            // Different colored NPCs based on theme
            const colors = ['#8b4513', '#ff66aa', '#00ccff'];
            npcCtx.fillStyle = colors[Math.floor(Math.random() * colors.length)];
            npcCtx.fillRect(5, 10, 30, 20);
            npcCtx.fillStyle = '#ffffff';
            npcCtx.fillRect(5, 35, 30, 25);
        }
        this.textures.addCanvas('npc', npcCanvas);

        // Generate collectible sprite
        const colCanvas = document.createElement('canvas');
        colCanvas.width = 20;
        colCanvas.height = 20;
        const colCtx = colCanvas.getContext('2d');
        if (colCtx) {
            colCtx.fillStyle = '#4dff4d';
            colCtx.beginPath();
            colCtx.arc(10, 10, 10, 0, Math.PI * 2);
            colCtx.fill();
            colCtx.strokeStyle = '#2acc2a';
            colCtx.lineWidth = 1;
            colCtx.stroke();
        }
        this.textures.addCanvas('collectible', colCanvas);
    }

    create() {
        // Store world generation utilities on the game instance for access in other scenes
        (this.game as any).worldGenerator = WorldGenerator;
        (this.game as any).seededRNG = SeededRNG;

        this.scene.start('MainMenu');
    }
}
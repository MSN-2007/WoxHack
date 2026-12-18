/**
 * NEXORA - THE LIVING WORLD
 * Main Game Scene
 */

import Phaser from 'phaser';
import { SeededRNG, WorldGenerator } from './Boot';

export class GameScene extends Phaser.Scene {
    private player!: Phaser.Physics.Arcade.Sprite;
    private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
    private camera!: Phaser.Cameras.Scene2D.Camera;
    private worldSeed: number = Date.now();
    private score: number = 0;
    private collectibles: number = 0;
    private totalCollectibles: number = 15;
    private collectibleGroup!: Phaser.Physics.Arcade.Group;
    private npcs: Phaser.Physics.Arcade.Sprite[] = [];
    private playerBody!: Phaser.Physics.Arcade.Body;

    // World generation
    private worldGenerator: WorldGenerator | null = null;
    private worldFeatures: { collectiblePositions: { x: number; y: number }[]; npcPositions: { x: number; y: number }[]; worldTheme: string } | null = null;

    // Gamepad support
    private gamepad: Phaser.Input.Gamepad | null = null;
    private activeJoy: Phaser.Input.Gamepad.Joystick | null = null;

    // NPC interaction
    private nearbyNPC: Phaser.Physics.Arcade.Sprite | null = null;
    private isDialogueActive: boolean = false;
    private dialogueContainer!: Phaser.GameObjects.Container;
    private currentNPC!: Phaser.Physics.Arcade.Sprite;
    private dialogueTextObj!: Phaser.GameObjects.Text;
    private dialogueAdvanceCooldown: boolean = false;
    private startDialogueCooldown: boolean = false;

    // NPC dialogue data - different personalities for each NPC type
    private npcDialogues: { [key: string]: string[] } = {
        'npc': [
            'Welcome to NEXORA! I am one of the living beings in this world.',
            'The world around us is procedurally generated - every seed creates something unique.',
            'I can have conversations with you based on the current game state.',
            'Try talking to me again for more interesting stories!'
        ],
        'npc1': [
            'Greetings, traveler! I am the First Sage of NEXORA.',
            'The seeds of this world hold the memory of all that was and will be.',
            'Your actions here may affect what appears elsewhere.',
            'May the living world be kind to you!'
        ],
        'npc2': [
            'Oh hello there! I am the Curious Explorer.',
            'I have seen many different worlds from different seeds.',
            'Some are full of wonders, others... well, we adapt!',
            'Keep exploring, there is always something new to discover!'
        ],
        'npc3': [
            'Halt, wanderer! I am the Guardian of this realm.',
            'All who enter NEXORA leave their mark upon its fabric.',
            'Collect what you will, but know that nothing truly disappears.',
            'The world remembers everything...'
        ]
    };
    private npcDialogueIndex: number = 0;

    // Interaction key
    private interactKey: Phaser.Input.Keyboard.Key | null = null;
    private escKey: Phaser.Input.Keyboard.Key | null = null;
    private interactionPrompt!: Phaser.GameObjects.Text;

    constructor() {
        super({ key: 'NexoraGame' });
    }

    init(data: any) {
        this.worldSeed = data.seed || Date.now();
        this.score = 0;
        this.collectibles = 0;

        // Initialize world generator
        this.worldGenerator = new WorldGenerator(this.worldSeed);
        this.worldFeatures = this.worldGenerator.generateFeatures(960, 704);
    }

    create() {
        // Create a ground platform
        const ground = this.physics.add.staticImage(480, 700, 'tiles').setScale(30, 1);

        // Create player
        this.player = this.physics.add.sprite(512, 500, 'player').setScale(2);
        this.player.setCollideWorldBounds(true);
        this.player.setDepth(10);
        this.playerBody = this.player.body as Phaser.Physics.Arcade.Body;

        // Camera setup
        this.camera = this.cameras.main;
        this.camera.setBounds(0, 0, 960, 704);

        // Input - keyboard
        const keyboard = this.input.keyboard;
        this.cursors = keyboard ? keyboard.createCursorKeys() as unknown as Phaser.Types.Input.Keyboard.CursorKeys : ({} as Phaser.Types.Input.Keyboard.CursorKeys);

        // Input - Gamepad (Xbox controller support)
        this.game.input.gamepad.on('connected', (gamepad: Phaser.Input.Gamepad) => {
            this.gamepad = gamepad;
            this.activeJoy = gamepad.leftStick;
            console.log('Gamepad connected:', gamepad.id);
        });

        this.game.input.gamepad.on('disconnected', (gamepad: Phaser.Input.Gamepad) => {
            console.log('Gamepad disconnected:', gamepad.id);
        });

        // Interaction key (E / Gamepad A button)
        this.interactKey = this.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.E) as Phaser.Input.Keyboard.Key;
        this.escKey = this.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.ESC) as Phaser.Input.Keyboard.Key;

        // Create HUD text objects
        this.createHUD();

        // Create collectibles
        this.createCollectibles();

        // Create NPCs
        this.createNPCs();

        // Physics collisions
        this.physics.add.collider(this.player, ground);
        this.physics.add.collider(this.player, this.collectibleGroup);

        // Show world seed
        this.add.text(16, 16, `World Seed: ${this.worldSeed}`, {
            fontFamily: 'Arial',
            fontSize: '14px',
            color: '#ffffff',
            backgroundColor: 'rgba(0,0,0,0.5)'
        }).setDepth(100);

        // Show controller instruction
        this.add.text(16, 590, 'Gamepad: Left Stick to move, A to interact', {
            fontFamily: 'Arial',
            fontSize: '12px',
            color: '#888888'
        }).setDepth(100);

        // Interaction prompt (hidden initially)
        this.interactionPrompt = this.add.text(480, 560, 'Press E to interact', {
            fontFamily: 'Arial',
            fontSize: '16px',
            color: '#ffff00',
            backgroundColor: 'rgba(0,0,0,0.5)',
            padding: { left: 10, top: 5 }
        }).setOrigin(0.5).setDepth(100).setVisible(false).setName('interactionPrompt');
    }

    createHUD() {
        this.add.text(16, 40, `Score: ${this.score}`, {
            fontFamily: 'Arial',
            fontSize: '16px',
            color: '#ffffff',
            backgroundColor: 'rgba(0,0,0,0.5)'
        }).setDepth(100).setName('scoreText');

        this.add.text(16, 65, `Collectibles: ${this.collectibles}/${this.totalCollectibles}`, {
            fontFamily: 'Arial',
            fontSize: '14px',
            color: '#cccccc',
            backgroundColor: 'rgba(0,0,0,0.5)'
        }).setDepth(100).setName('collectText');
    }

    createCollectibles() {
        // Use world generator positions if available
        const positions = this.worldFeatures?.collectiblePositions ??
            Array.from({ length: this.totalCollectibles }, (_, i) => ({
                x: 100 + i * 80,
                y: 200 + Math.floor(i / 8) * 60
            }));

        this.collectibleGroup = this.physics.add.group();

        positions.forEach((pos: { x: number; y: number }, index: number) => {
            const sprite = this.physics.add.sprite(pos.x, pos.y, 'collectible').setScale(1.5);
            sprite.setDepth(5);

            // Add overlap collision to collect
            this.physics.add.overlap(this.player, sprite, () => {
                this.collectItem(sprite);
            }, undefined, this);
        });

        this.totalCollectibles = positions.length;
    }

    createNPCs() {
        const npcCount = 3;
        const npcNames = ['npc1', 'npc2', 'npc3'];
        const npcColors = [0xffcc00, 0x00ccff, 0xff66aa];

        // Use world generator positions if available, otherwise use defaults
        const npcPositions = this.worldFeatures?.npcPositions ??
            Array.from({ length: npcCount }, (_, i) => ({
                x: 100 + i * 250,
                y: 350
            }));

        this.npcs = [];

        npcPositions.forEach((pos: { x: number; y: number }, index: number) => {
            const npcKey = npcNames[index % npcNames.length];
            const npc = this.physics.add.sprite(pos.x, pos.y, 'npc').setScale(1.5);

            // Assign unique names and different colors for each NPC
            npc.setName(npcKey).setTint(npcColors[index % npcColors.length]);
            this.npcs.push(npc);
        });

        this.npcs.forEach((npc: Phaser.Physics.Arcade.Sprite) => {
            const npcBody = npc.body;
            if (npcBody) {
                npcBody.setAllowGravity(false);
                npcBody.setImmovable(true);
            }
            npc.setDepth(10);

            // Track nearby NPCs for interaction (only when not in dialogue)
            this.physics.add.overlap(this.player, npc, (player, other) => {
                if (!this.isDialogueActive) {
                    this.nearbyNPC = other as Phaser.Physics.Arcade.Sprite;
                }
            }, (player, other) => {
                if (this.nearbyNPC === other) {
                    this.nearbyNPC = null;
                }
            }, this);
        });
    }

    collectItem(sprite: Phaser.Physics.Arcade.Sprite) {
        this.tweens.add({
            targets: sprite,
            alpha: 0,
            duration: 300,
            onComplete: () => {
                sprite.destroy();
            }
        });

        this.collectibles++;
        this.score += 10;

        // Update HUD
        const collectText = this.children.getByName('collectText') as Phaser.GameObjects.Text;
        if (collectText) {
            collectText.setText(`Collectibles: ${this.collectibles}/${this.totalCollectibles}`);
        }
    }

    /**
     * Check if any movement input is active (for stopping player)
     */
    private hasMovementInput(): boolean {
        // Keyboard input
        if (this.cursors.left?.isDown || this.cursors.right?.isDown ||
            this.cursors.up?.isDown || this.cursors.down?.isDown) {
            return true;
        }

        // Gamepad input - check left stick
        if (this.activeJoy) {
            const x = this.activeJoy.x;
            const y = this.activeJoy.y;
            if (Math.abs(x) > 0.1 || Math.abs(y) > 0.1) {
                return true;
            }
        }

        return false;
    }

    /**
     * Get movement velocity from inputs
     */
    private getMovementInput(): { vx: number; vy: number } {
        const speed = 200;
        let vx = 0, vy = 0;

        // Keyboard input
        if (this.cursors.left?.isDown) {
            vx = -speed;
        } else if (this.cursors.right?.isDown) {
            vx = speed;
        }

        if (this.cursors.up?.isDown) {
            vy = -speed;
        } else if (this.cursors.down?.isDown) {
            vy = speed;
        }

        // Gamepad input - left stick takes precedence if moved
        if (this.activeJoy) {
            const x = this.activeJoy.x;
            const y = this.activeJoy.y;
            // Deadzone
            if (Math.abs(x) > 0.1 || Math.abs(y) > 0.1) {
                vx = x * speed;
                vy = y * speed;
            }
        }

        return { vx, vy };
    }

    update() {
        if (!this.player) return;

        // Handle dialogue mode first
        if (this.isDialogueActive) {
            const wantToInteract = this.interactKey?.isDown;
            const gamepadA = this.gamepad?.actionButton.isDown;
            const gamepadB = this.gamepad?.buttons[1]?.pressed;

            // Use one-shot detection with cooldown to prevent spam
            if ((wantToInteract || gamepadA) && !this.dialogueAdvanceCooldown) {
                this.dialogueAdvanceCooldown = true;
                this.npcDialogueIndex++;
                this.displayDialogue(this.npcDialogueIndex);
            }

            // Close dialogue
            if (gamepadB || this.escKey?.isDown) {
                this.closeDialogue();
            }

            // Reset cooldown when key is released
            if (!wantToInteract && !gamepadA) {
                this.dialogueAdvanceCooldown = false;
            }
            return;
        }

        // Toggle interaction prompt when near an NPC
        if (this.nearbyNPC) {
            if (!this.interactionPrompt.visible) {
                this.interactionPrompt.setVisible(true);
            }
        } else {
            if (this.interactionPrompt.visible) {
                this.interactionPrompt.setVisible(false);
            }
        }

        const { vx, vy } = this.getMovementInput();

        this.player.setVelocity(vx, vy);

        // Stop when no keys pressed
        if (!this.hasMovementInput()) {
            if (this.playerBody) {
                this.playerBody.setVelocity(0, 0);
            }
        }

        // Update HUD
        const scoreText = this.children.getByName('scoreText') as Phaser.GameObjects.Text;
        if (scoreText) scoreText.setText(`Score: ${this.score}`);

        // Handle NPC interaction (E key or gamepad A button)
        const wantToInteract = this.interactKey?.isDown;
        const gamepadA = this.gamepad?.actionButton.isDown;

        if ((wantToInteract || gamepadA) && this.nearbyNPC && !this.startDialogueCooldown) {
            this.startDialogue(this.nearbyNPC);
        }
    }

    startDialogue(npc: Phaser.Physics.Arcade.Sprite) {
        if (this.startDialogueCooldown) return;

        this.isDialogueActive = true;
        this.currentNPC = npc;
        this.dialogueAdvanceCooldown = false;
        this.startDialogueCooldown = true;

        // Hide interaction prompt
        if (this.interactionPrompt) {
            this.interactionPrompt.setVisible(false);
        }

        // Create dialogue container
        this.dialogueContainer = this.add.container(480, 620);
        this.dialogueContainer.setDepth(1000);

        // Background box
        const bg = this.add.rectangle(0, 0, 600, 150, 0x000000, 0.85);
        bg.setStrokeStyle(2, 0xcccccc);

        // Dialogue text
        this.dialogueTextObj = this.add.text(0, -35, '', {
            fontFamily: 'Arial',
            fontSize: '14px',
            color: '#ffffcc',
            wordWrap: { width: 560 },
            align: 'center',
            padding: { left: 10, top: 10 }
        }).setOrigin(0.5);

        // Name label
        const nameLabel = this.add.text(0, 35, 'NEXORA NPC', {
            fontFamily: 'Arial',
            fontSize: '14px',
            color: '#ffffff',
            fontStyle: 'bold'
        }).setOrigin(0.5);

        // Interaction hint
        const hintText = this.add.text(0, 70, 'A/E: Next | B/ESC: Close', {
            fontFamily: 'Arial',
            fontSize: '12px',
            color: '#aaaaaa'
        }).setOrigin(0.5);

        this.dialogueContainer.add([bg, this.dialogueTextObj, nameLabel, hintText]);

        // Start dialogue
        this.displayDialogue(0);
    }

    displayDialogue(index: number) {
        const npcKey = this.currentNPC?.getName() || 'npc';
        const lines = this.npcDialogues[npcKey] || ['Hello!'];
        const line = lines[index % lines.length];

        if (this.dialogueTextObj) {
            this.dialogueTextObj.setText(line);
        }

        this.npcDialogueIndex = index + 1;
    }

    closeDialogue() {
        if (this.dialogueContainer) {
            this.dialogueContainer.destroy();
        }
        this.isDialogueActive = false;
        this.npcDialogueIndex = 0;
        this.dialogueAdvanceCooldown = false;
        this.startDialogueCooldown = false;
        this.currentNPC = null as any;
    }
}
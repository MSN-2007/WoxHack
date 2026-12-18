# Character art: how to drop in new styles (for the creative dev)

No code changes needed. Make a folder `public/skins/<style-id>/` with a `skin.json` and PNG files, run `npm run validate`, then open the game:
**Settings → Character style**, or press **F3** in game to cycle styles live (great for comparing).
Working templates are in `public/skins/chalk`, `ghost` (parts) and `placeholder-frames` (frames + NPC images). They are *sample art*, regenerate with `python3 tools/make-sample-skins.py`.

The game keeps the **black-and-white Limbo direction**: keep art monochrome and high-contrast. A global grayscale lock is applied, so colour would be flattened anyway.

## Three modes (pick one per style)
| Mode | You deliver | Best when |
|---|---|---|
| `parts` | A few body-part PNGs (head, torso, arms, legs, blade). The game rides them on its animated skeleton (IK walk cycle, jump, slash, dash, crouch, squash & stretch). | You want **all the existing animation for free** in a new art style. **Recommended.** |
| `frames` | A few PNGs per state (idle, run, jump, fall, slash, dash, hurt, crouch). | Fully hand-animated or generated frame art. |
| `procedural` | nothing | The built-in silhouette (default). |
`npcs` (any mode): one PNG per NPC (`vane`, `marrow`, `sera`, `discard`) replaces their procedural figure.

## `parts` mode
```jsonc
{ "id": "my-style", "name": "My style", "author": "you", "mode": "parts", "eyes": true, "ribbon": true,
  "parts": {
    "head":     { "img": "head.png",     "w": 0.36 },
    "torso":    { "img": "torso.png",    "w": 0.27, "len": 1.12 },
    "upperArm": { "img": "upperArm.png", "w": 0.10 },  "foreArm": { "img": "foreArm.png", "w": 0.09 },
    "thigh":    { "img": "thigh.png",    "w": 0.14 },  "shin":    { "img": "shin.png",    "w": 0.11 },
    "foot":     { "img": "foot.png",     "w": 0.24 },
    "blade":    { "img": "blade.png",    "w": 0.09, "len": 1.0 } } }
```
- **Orientation:** limbs are drawn **vertically**, the *proximal joint at the TOP* (shoulder / hip / elbow / knee at the top edge). The game rotates and stretches each image along its bone.
- **Size:** `w` is the thickness **in metres** (the hero is about 1.3 m tall). Image pixels can be anything; 64x256 per limb and 128x128 for the head is a good start (under 2048 px).
- `len` (optional) = how much longer than the bone to draw, so joints overlap (default 1.08).
- Draw the character **facing right**; left-facing is the mirror image (so light the art evenly or from above).
- `eyes: true` keeps the game's **glowing white eyes** (the hero's signature); set `false` if you paint your own. `ribbon: false` hides the wrist ribbon.
- Head: the image is centred on the head position; keep the face looking right.

## `frames` mode
```jsonc
{ "id": "my-frames", "name": "My frames", "mode": "frames", "eyes": false,
  "frames": { "fps": 9, "height": 1.5, "anchor": [0.5, 0.97],
    "states": { "idle": ["idle_0.png","idle_1.png"], "run": ["run_0.png","run_1.png","run_2.png","run_3.png"],
                "jump": ["jump_0.png"], "fall": ["fall_0.png"], "slash": ["slash_0.png","slash_1.png"],
                "dash": ["dash_0.png"], "hurt": ["hurt_0.png"], "crouch": ["crouch_0.png"] } } }
```
`idle` is required (missing states fall back to it). `height` = the character's height in metres; `anchor` = where the feet are in the image (0..1). Face **right**. The game still applies squash & stretch, shadows-free silhouettes and flips.

## `npcs`
```jsonc
"npcs": { "vane": { "img": "npc_vane.png", "height": 1.7 }, "marrow": { "img": "npc_marrow.png", "height": 1.45 },
          "sera": { "img": "npc_sera.png", "height": 1.75 }, "discard": { "img": "npc_discard.png", "height": 7 } }
```
Optional `anchor` ([0.5,1] = bottom centre) and `flip: true` if the art faces left. NPCs keep their breathing and always turn to face the player.

## Making consistent art with image generators
- Generate a **single character sheet first**, then derive parts/frames from it (same seed or reference image) so all styles stay coherent.
- Ask for **flat side view, plain background, no shadows**, then remove the background (free tools such as `rembg` work well) and export **transparent PNG**.
- For `parts`, generate/cut each limb **straight and vertical**, with a little extra length at both joints.
- Keep the silhouette readable at ~100 px tall: thick shapes beat fine detail.

## Checklist before you push
1. `npm run validate` shows no errors for your folder (it checks files exist, are PNGs, and sizes).
2. In game: idle, run, jump (hold = higher), slash (J), dash (Shift), crouch (S), get hit, die. Press **F3** to compare against the other styles.
3. Add a one-line `note` in `skin.json` if there is anything the team should know.

## Extra frame states (new)
Besides `idle run jump fall slash dash hurt crouch` a frames skin may define `sprint`, `heavy`, `sprintSlash`, `plunge`, and an `_armed` variant of any state (`idle_armed`, `run_armed`...) used once the hero holds the blade. Missing states fall back (`heavy -> slash`, `sprintSlash -> slash`, `plunge -> fall`, `sprint -> run`, `X_armed -> X`). **Attack states play by swing progress**, so list the frames in order: wind-up, strike, follow-through.

### Turning a sprite sheet into a skin
`python3 tools/make-skin-from-sheet.py art/source/hero_sheet.png` cuts the 6 x 5 grid, removes the white background (flood fill, so the eyes stay), aligns every frame on a common canvas and writes `public/skins/hero-sheet/`. Edit the `MAP` at the top of the script to change which cell feeds which state. Source sheets live in `art/source/`.

# WebFPS

A browser FPS built with TypeScript, Three.js, Rapier physics, and Yuka navigation.

## Run locally

```sh
npm install
npm run dev
```

Open the URL printed by Vite. Solo play works without signing in. Online rooms and cloud profiles require the services described in `Firebase_Cloudflare_setups.md` and `.env.example`.

## Solo operations

The operations screen builds an isometric preview directly from the selected arena's geometry, including imported levels. Choose an opponent count, an elimination target (5, 15, or 30), and a time limit (3, 5, or 10 minutes), then deploy. Opponent counts cannot exceed the arena's authored AI spawns.

Reach the elimination target before time expires. The HUD shows match progress, confirmed hits, eliminations, incoming damage, and ammunition warnings. The after-action report records eliminations, deaths, accuracy, and elapsed gameplay time. Replay preserves the selected rules. Solo results are session-only; they do not update the online profile statistics.

Choose **Exploration / no bots** for untimed movement and weapon practice. Match limits are disabled in this mode. Editor playtests keep their existing open-ended behavior.

Default controls: WASD to move, mouse to look, left click to fire, hold right click to aim, hold Left Shift while moving forward to sprint, hold C to crouch, Space to jump while standing, R to reload, B to cycle fire modes, Tab to show scores, and Escape to pause. Click the game canvas to capture the mouse. Movement and weapon keys are configurable in Settings.

Aiming raises the receiver-mounted reflex sight over 170 ms, narrows the field of view and reduces sensitivity, recoil and spread. Moving and jumping widen the cone. Aiming, firing and reloading interrupt sprint. The first bullet follows the current aim with spread applied. Its recoil affects subsequent rounds. Solo and multiplayer share these handling rules. Update the client and server together for multiplayer.

Crouching lowers your eyes and hit regions by 49 cm, shortens the collision capsule, slows movement and quiets footsteps. Release C to stand when clear of overhead obstacles. At close walls the rifle retracts visually. The firing ray still starts at eye height.

Master Volume controls local and positional audio, including the rifle, reload, movement, impacts, near misses and wind. Escape pauses solo. In multiplayer the menu silences the client while the server continues the match.

The built-in training range uses procedural concrete panels, lane markings, steel ramps and supply crates. Its starting view faces the corridor. In embedded browsers without pointer lock, click the canvas once to activate limited mouse controls within the window.

Shots use body regions shared by local play and multiplayer: head hits use the weapon's headshot multiplier (2× by default), torso hits deal base damage, and arm/leg hits deal 75% damage. The nearest hit region is selected after world cover, and headshots have distinct hit feedback.

## Character visuals

Local bots and remote players share an articulated, procedural armored operator with faction-colored chest/shoulder markings and visors. Walk and strafe motion follow actual displacement; upper-body aim follows pitch. Weapon fire drives a short muzzle flash and recoil, and local hits flash the armor. Dead characters settle onto their backs and recover their standing pose on respawn.

First-person play retains the existing animated rifle and hands, with movement-driven sway, subtle breathing, and warm/cool fill lighting. Character and arena meshes participate in soft directional shadows. Model clones own their geometry and materials so removing one character does not invalidate another character's resources.

For visual review, run the dev server and open `/?characters`. The development-only character lab provides orbit/zoom controls and toggles for walking, aim, firing, impact, and death/respawn. It is excluded from the production build. These are stylized procedural characters, not imported or motion-captured human models.

## Validation

```sh
npm test
npm run build
npm run worker:check
```

For development profiling, open `/?perf` on the Vite server. The readout shows the actual render buffer size, FPS and 95th percentile frame interval over roughly 1.5 seconds, plus draw and resource counts. Include resolution, hardware and scene when reporting samples.

Solo regression tests cover victory, timeout, frozen final scores, accuracy, source-map isolation, and actual simulation creation with zero or one opponent. Browser smoke checks should also cover deployment, pause/resume (including a frozen clock), respawns, results/replay, and menu scrolling at narrow widths.

## Main modules

- `src/app/Game.ts`: session orchestration, gameplay clock, respawns, UI transitions.
- `src/core/gamemode/SoloMatch.ts`: local match progress and result state.
- `src/data/session/GameSessionDefinition.ts`: session definitions and solo opponent limits.
- `src/ui/menus/MainMenu.ts`: operations screen and session setup.
- `src/ui/components/MapBriefing.ts`: geometry-driven SVG arena preview.
- `src/ui/hud/HUD.ts`: combat feedback and match progress.
- `src/ui/menus/SoloResults.ts`: after-action report and replay controls.

Add JSON arenas under `src/data/levels/`, or import an arena from the operations screen. See `src/data/levels/README.md` for supported formats.

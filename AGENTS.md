# Working on WebFPS

Read ROADMAP.md and PROGRESS.md before editing. Check git status including untracked files and inspect the diff. Preserve existing changes, local configuration, assets and instructions. Keep work local unless the user explicitly authorizes a push or deployment. Never expose .env.local, tokens or account data.

## Direction

Build an original, responsive browser military FPS. Prioritize readable silhouettes, fast input response, believable weapon weight, consistent sight alignment and useful spatial combat cues. Use original or appropriately licensed assets and record provenance. Distinguish prototypes, verified features and hardware targets.

## Architecture

- Vite starts src/main.ts. Game owns modes, input, settings, HUD and sessions. GameLoop accumulates fixed 60 Hz solo updates. SessionController constructs SimulationWorld with Rapier controllers and Yuka navigation. Keep gameplay state independent of render frame count.
- InputManager produces PlayerCommand. Handling.ts, FireModeController, RecoilController and ShotResolver are shared with LanMatchSimulation. CharacterAwareHitscanQuery tests body regions against the nearest world hit. Keep camera, sight, spread, origins and damage consistent in both paths.
- Multiplayer uses LanProtocol and authoritative LanMatchSimulation, with separate volume collision. Check server/lanServer.ts and worker/src/index.ts for transport and tick changes. Game uses OnlineMultiplayerClient and Firebase identity/profile services. NetworkSnapshotBuffer interpolates remote movement. Handle transient shots on receipt only.
- RenderWorld bridges events and snapshots into Three.js. SceneManager draws the world and first-person pass separately. PlayerViewmodel owns the animated GLB, receiver-mounted sight and effects. CharacterModel drives remote players and bots. Release scene resources and listeners on session changes. Bound transient effects and reuse buffers.
- Hold C to crouch. Player.crouch is a continuous fraction. Use eyeHeight and CROUCH_DROP across camera, shots, hit volumes and remote pose. Keep Rapier feet anchored when resizing the capsule. Mouse deltas may be previewed on render frames, then consumed once by simulation.
- WorldAudio owns the Three.js listener, master gain, decoded rifle clips and original synthesized combat sounds. Feed Footsteps once per actor from actual displacement. ReloadCues follow gameplay time. Keep audio and rendering out of the server simulation. Reset effects and movement history across sessions.
- Maps, weapons and session defaults live in src/data/manifests. Preserve imported maps, editor playtests, bot-free exploration and timed solo. See src/data/levels/README.md for import formats and README.md for controls.

## Validation and handoff

- Run npm test, npm run build and npm run worker:check. Add focused Vitest coverage for behavior changes, including server parity where relevant.
- Run npm run dev and inspect actual gameplay in a browser. Check movement, firing, ADS, reload, pause/resume and restart. Use /?characters for the development character viewer. Open /?perf for frame intervals and both rendering passes. Check multiplayer locally when affected. Distinguish simulation tests from live matches.
- To test local online play, run `npx wrangler dev --local --config worker/wrangler.toml --port 8788`. Start a separate Vite process with `VITE_CLOUDFLARE_WORKER_URL=ws://127.0.0.1:8788/multiplayer` in its process environment. Use two guest clients, verify both views and avoid editing .env.local.
- Target smooth 2560 × 1440 on an RTX 3060 and support high refresh rates. Profile draw calls, memory, load time and frame pacing before claiming hardware performance.
- After significant work, update ROADMAP.md, PROGRESS.md and this guide with current priorities, verification, unresolved issues and the next concrete assignment. Keep documentation usable without chat history.

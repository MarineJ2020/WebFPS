# WebFPS progress

## Inherited working tree · 2026-12-24

Base commit 2f4469c on master. The initial tree had 36 modified and 18 untracked files, including README.md, codex-handoff.html, gameplay and rendering modules and tests. These changes are part of the working project. Preserve them.

Verified in source and manifests before implementation

- AutoRifle GLB with hands, split animation clips, a procedural reflex sight, ADS, sprint lowering, muzzle flash and brass.
- Shared solo and network handling, spread and recoil. Character-aware ray tests apply head, torso and limb damage behind world cover.
- Procedural articulated operators, textured training range, solo rules, results and replay. Online room and snapshot infrastructure spans Firebase, the Worker and local server code.

Initial issues included wall and character impacts using reload recordings, local audio bypassing settings, no movement audio and animation advancing during pause. Multiplayer uses simpler collision than solo and skips rotated volumes. Hosted play and target hardware were unverified at intake.

## Gameplay and audio pass · 2026-12-24

### Implemented

- Faster ADS (170 ms in, 120 ms out), 80 ms sprint exit, faster recoil recovery, high-refresh look preview, damped landing motion and modest strafe roll. Added receiver roll during reload and visual retraction within 1.12 m of a surface. The firing ray remains eye-based.
- Rebindable hold-C crouch lowers eyes, shot origins, head and torso by up to 49 cm. Rapier and server collision, stand clearance, speed, spread, bot aim, network poses and snapshot interpolation account for stance.
- Replaced large flat impact marks with smaller textured instanced decals. Instanced chips and sparks and a pooled muzzle smoke pass bound draw calls. Improved HUD contrast, limited redundant updates and cleared transient effects on session changes.
- WorldAudio mixes existing rifle recordings with original generated PCM. Shared master volume, a 32-voice limit plus ambience, pause gating, movement-based footsteps, landings, gear, wind, near misses and distinct concrete, metal and character impacts. Ceiling and opposing-wall probes select reflection tails.
- Fixed stale hit regions obstructing bot sight, corrected server bot forward movement, stopped solo reload animation during pause, and removed solo restart from online menus. The online server keeps running during pause. On resume the client skips elapsed reload cues.
- Added /?perf in development. Updated README controls and continuity guidance. No new third-party assets or dependencies.

### Verification

- npm test passed 92 tests across 20 files. New coverage includes low ceilings, stance and shot height, remote impact metadata, bot tracking, camera preview, 30–240 Hz landing motion, footstep cadence, flybys, reload cues and synthesized samples.
- npm run build and npm run worker:check passed. Vite warns about the roughly 3.78 MB minified client chunk. Rapier emits an initialization deprecation warning.
- Browser checks covered solo bots, exploration, wall retraction, bursts, ADS, crouching, death and respawn, reload, pause/resume and restart. Recorded movement, gunfire and reload audio, confirmed silence at zero master volume and restored the original setting.
- Two browser guests on a local Wrangler Worker joined opposing teams. Verified replicated stance, firing, a 40-point head hit, elimination and respawn. A separate online pause check confirmed hidden restart and a server-completed reload from 26/90 to 30/86.
- Short in-app browser samples at a 2560 × 1440 render buffer with two bots showed 60 FPS at spawn (220 draws, p95 19.7 ms) and 59 FPS during a burst (225 draws, p95 18.3 ms). The host reports GTX 1650 and Intel UHD 630 adapters. The active adapter was not identified. These samples do not establish RTX 3060 or high-refresh performance.

### Known gaps and next assignment

- Multiplayer still uses simplified volume collision, a fixed floor and skips rotated ramps. Surface sound follows volume kind. Cover and ramps use metal, walls and floors use concrete. Wall retraction is visual only. Spatial audio uses distance and reflection probes without full occlusion.
- Next, build and test the indoor/outdoor acoustic route in ROADMAP.md, beginning with authoritative ramp and raised-floor parity. Validate positional mixing through headphones, measure sustained target-hardware performance and audit inherited asset licenses before external distribution.
- Public hosting, authenticated online sessions and real internet latency were outside this local verification. Client and Worker changes need to ship together when deployment is authorized.

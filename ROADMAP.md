# WebFPS roadmap

Prioritize combat feel and reliable feedback before expanding content. Keep each milestone playable in solo and multiplayer. Track evidence and limitations in PROGRESS.md.

## 1. Gunplay and movement · playable first pass

Delivered shared crouching, aim and sprint tuning, recoil recovery, render-frame mouse preview, camera roll, landing motion, wall retraction, reload motion, muzzle smoke and batched impact effects.

Remaining work

- Check high-refresh movement and stance transitions on physical 120–240 Hz displays. Profile fixed-step position interpolation separately from input and shot timing.
- Evaluate side-wall clearance, dynamic cover, angled ramps and very low ceilings. Keep ADS and the ballistic ray aligned. Extend tests for cooperative and opposing player collision.
- Tune sustained-fire and reload animations with clip markers and inspect near-wall muzzle origins.

## 2. Audio · playable first pass

Delivered shared volume and pause handling, positional footsteps and landings, equipment rustle, distinct concrete, metal and character impacts, near misses, wind and layered shot reflections.

Remaining work

- **Next assignment** — Build a small repeatable acoustic test route with an open yard, covered steel walkway and enclosed concrete room. Match server ramp and raised-floor collision to solo before relying on surface and stance cues there.
- Add explicit surface metadata with fallbacks for existing levels. Compare indoor and outdoor tails and test obstruction and attenuation with two clients at several distances. Verify material transitions, foot contact, mute and reload timing.
- Record 1440p frame-time distributions during sustained combat on the target GPU and profile operator shadow draws. Track loading costs alongside frame timing.

## 3. Characters

Source original or licensed humanoid GLBs with documented rights. Build skeletal animation, blended locomotion, grip IK, aim offsets, hit reactions and death animations. Add tactical equipment and PBR materials. Verify visual and damage volumes together.

## 4. FOUNDRY and graphics

Build a flagship industrial arena with multiple routes, elevation, cover and environmental storytelling. Validate spawns, navigation and collision first. Add industrial architecture, PBR surfaces, directional light, shadows, ambient occlusion, atmosphere and scalable graphics presets. Profile at 1440p.

## 5. AI

Develop cover selection, flanks, tactical reloads, strafing, peeking and difficulty presets. Check decisions under limited visibility and pressure.

## 6. Multiplayer

Align collision and spawn selection. Add input prediction, reconciliation, lag compensation and stronger hit registration. Tune remote interpolation with latency, loss and respawn tests.

## 7. Content

Expand original weapons, loadouts, attachments and game modes. Add progression and cosmetics after the multiplayer rules stabilize.

import { describe, expect, it } from "vitest";
import { PerspectiveCamera, Vector3 } from "three";
import { eyeHeight } from "../../src/core/entities/Player";
import { CharacterAwareHitscanQuery } from "../../src/core/physics/raycast/CharacterAwareHitscanQuery";
import { SimulationWorld } from "../../src/core/simulation/SimulationWorld";
import { emptyPlayerCommand, type PlayerCommand } from "../../src/core/simulation/commands/PlayerCommand";
import { createDefaultSessionDefinition } from "../../src/data/session/GameSessionDefinition";
import type { MapDefinition } from "../../src/data/maps/MapDefinition";
import { LanMatchSimulation } from "../../src/net/LanMatchSimulation";
import { applyPlayerToCamera } from "../../src/render/CameraRig";
import { ViewmodelSway } from "../../src/render/ViewmodelSway";

const tunnel: MapDefinition = {
  navMeshRegions: [],
  spawnPoints: { player: { x: 0, y: .1, z: 0 }, ai: [] },
  volumes: [
    { kind: "floor", position: { x: 0, y: -.5, z: 0 }, halfExtents: { x: 6, y: .5, z: 12 } },
    { kind: "wall", position: { x: 0, y: 1.55, z: -2.5 }, halfExtents: { x: 2, y: .1, z: 1 } },
    { kind: "cover", position: { x: 0, y: 1, z: -8 }, halfExtents: { x: 2, y: 1, z: .3 } },
  ],
};

const idle = emptyPlayerCommand();
const crouch = { ...idle, crouchHeld: true, sprintHeld: true, moveZ: 1 };
const forward = { x: 0, y: 0, z: -1 };

describe("crouched movement", () => {
  it("keeps Rapier feet planted, blocks standing under a roof and fires at camera height", async () => {
    const sim = await SimulationWorld.create({ castRay: () => null }, createDefaultSessionDefinition(tunnel));
    const p = sim.player;
    const advance = (command: PlayerCommand, count: number) => {
      for (let i = 0; i < count; i++) sim.update(1/60, new Map([[p.id, command]]));
    };
    advance(idle, 30);
    const feet = p.position.y;
    advance(crouch, 64);
    expect(p.position.z).toBeLessThan(-2);
    expect(p.position.y).toBeCloseTo(feet, 2);
    expect(p.sprint).toBe(0);
    advance(idle, 25);
    expect(p.crouch).toBe(1);
    let shotY = 0;
    sim.events.on("weaponFired", e => { shotY = e.origin.y; });
    advance({ ...idle, fireHeld: true, jumpRequested: true }, 1);
    const camera = new PerspectiveCamera();
    applyPlayerToCamera(camera, p);
    expect(shotY).toBeCloseTo(camera.position.y);
    expect(shotY).toBeCloseTo(feet + eyeHeight(1), 2);
    advance({ ...idle, moveZ: 1 }, 75);
    expect(p.position.z).toBeLessThan(-4);
    expect(p.crouch).toBe(0);
    sim.respawnCharacter(p.id);
    expect(p.position).toEqual(tunnel.spawnPoints.player);
  });

  it("holds a network player under cover and emits one authoritative metal impact", () => {
    const sim = new LanMatchSimulation("stance", [
      { id: "a", name: "A", team: "A", connected: true, isHost: true },
    ], tunnel, () => 0);
    let now = performance.now()/1000 + 16;
    sim.update(0, now);
    sim.update(0, now += 6);
    const advance = (cmd: PlayerCommand, count: number) => {
      for (let i = 0; i < count; i++) {
        sim.setInput("a", cmd);
        sim.update(1/30, now += 1/30);
      }
    };
    advance(crouch, 32);
    advance(idle, 15);
    advance({ ...idle, fireHeld: true }, 1);
    const state = sim.snapshot(now);
    expect(state.players[0]).toMatchObject({ crouch: 1, sprint: 0 });
    expect(state.players[0].position.z).toBeLessThan(-2);
    expect(state.shots).toHaveLength(1);
    expect(state.shots[0].from.y).toBeCloseTo(.1 + eyeHeight(1));
    expect(state.shots[0]).toMatchObject({ normal: { z: 1 }, surface: "metal", impactKind: "world" });
    expect(sim.snapshot(now).shots).toHaveLength(0);
    advance({ ...idle, moveZ: 1 }, 38);
    expect(sim.snapshot(now).players[0].crouch).toBe(0);
  });

  it("lowers the head and torso without leaving hittable legs below the floor", () => {
    const hits = new CharacterAwareHitscanQuery({ castRay: () => null });
    hits.setCharacters([{ entityId: "p", position: { x: 0, y: 0, z: -3 }, yaw: 0, crouch: 1 }]);
    const hit = (y: number, x = 0) => hits.castRay({ x, y, z: 0 }, forward, 10)?.hitRegion;
    expect(hit(1.6)).toBeUndefined();
    expect(hit(1.11)).toBe("head");
    expect(hit(.68)).toBe("torso");
    expect(hit(.18, .14)).toBe("limb");
    expect(hit(-.1, .14)).toBeUndefined();
  });

  it("previews mouse deltas between ticks and consumes them only once", async () => {
    const sim = await SimulationWorld.create({ castRay: () => null }, createDefaultSessionDefinition(tunnel));
    const camera = new PerspectiveCamera();
    const p = sim.player;
    p.aim = 1;
    applyPlayerToCamera(camera, p, .12, -.07);
    const direction = camera.getWorldDirection(new Vector3());
    expect(p.yaw).toBe(0);
    expect(p.pitch).toBe(0);
    sim.update(1/60, new Map([[p.id, { ...idle, aimHeld: true, yawDelta: .12, pitchDelta: -.07 }]]));
    applyPlayerToCamera(camera, p);
    expect(camera.getWorldDirection(new Vector3()).distanceTo(direction)).toBeLessThan(1e-7);
  });

  it("keeps bots tracking a crouched target after their first hit", async () => {
    const map = { ...tunnel, spawnPoints: { player: tunnel.spawnPoints.player,
      ai: [{ position: { x: 0, y: .1, z: 5 }, patrolPoints: [] }] } };
    const sim = await SimulationWorld.create({ castRay: () => null }, createDefaultSessionDefinition(map), () => 0);
    let hits = 0;
    sim.events.on("weaponHit", hit => { if (hit.hitEntityId === sim.player.id) hits++; });
    const commands = new Map([[sim.player.id, { ...idle, crouchHeld: true }]]);
    for (let i = 0; i < 120; i++) sim.update(1/60, commands);
    expect(hits).toBeGreaterThan(2);
  });

  it("keeps jump inertia consistent across 30, 60 and 240 Hz", () => {
    function jump(hz: number) {
      const sway = new ViewmodelSway();
      let bob = 0;
      for (let i = 0; i < hz/10; i++) bob = sway.update(1/hz, 0, 0, false, 5).bob;
      return bob;
    }
    expect(jump(30)).toBeCloseTo(jump(240), 6);
    expect(jump(60)).toBeCloseTo(jump(240), 6);
  });
});

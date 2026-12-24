import { describe, expect, it } from "vitest";
import { Player } from "../../src/core/entities/Player";
import { createWeapon } from "../../src/core/entities/weapons/Weapon";
import { updateHandling, effectiveSpread, tickWeapon } from "../../src/core/entities/weapons/Handling";
import { emptyPlayerCommand } from "../../src/core/simulation/commands/PlayerCommand";
import { CharacterAwareHitscanQuery } from "../../src/core/physics/raycast/CharacterAwareHitscanQuery";
import { EventBus } from "../../src/core/EventBus";
import { ASSAULT_RIFLE_01 } from "../../src/data/weapons/weaponTypes";
import { LanMatchSimulation } from "../../src/net/LanMatchSimulation";

const dt = 1 / 60;
const idle = emptyPlayerCommand();
const player = () => new Player("p1", {x:0,y:0,z:0}, [createWeapon(ASSAULT_RIFLE_01)]);

describe("rifle handling", () => {
  it("tightens the cone and reduces look sensitivity at full aim", () => {
    const p = player();
    const base = effectiveSpread(p);
    for (let i = 0; i < 12; i++) updateHandling(p, { ...idle, aimHeld: true }, dt);
    expect(p.aim).toBeCloseTo(1);
    expect(effectiveSpread(p)).toBeLessThan(base);
    expect(updateHandling(p, { ...idle, aimHeld:true, yawDelta:1 }, dt)).toBeLessThan(5);
    expect(p.yaw).toBeCloseTo(.63);
    p.verticalVelocity = 4;
    expect(effectiveSpread(p)).toBeGreaterThan(base);
    p.currentWeapon.ammoInMag--;
    updateHandling(p, { ...idle, aimHeld:true, reloadRequested:true }, .2);
    expect(p.aim).toBe(0);
  });

  it("only sprints forward and lets fire or aim take priority", () => {
    const p = player();
    const run = { ...idle, sprintHeld:true, moveZ:1 };
    expect(updateHandling(p, { ...run, moveZ:-1 }, .2)).toBe(5);
    expect(updateHandling(p, run, .2)).toBeGreaterThan(5);
    updateHandling(p, { ...run, fireHeld:true }, .2);
    expect(p.sprint).toBe(0);
    updateHandling(p, { ...run, aimHeld:true }, .2);
    expect(p.sprint).toBe(0);
    p.resetHandling();
    expect(p.aim).toBe(0);
  });

  it("fires on the sight line, climbs on subsequent shots and recovers on release", () => {
    const p = player();
    const bus = new EventBus();
    const rays: number[] = [];
    bus.on("weaponFired", e => rays.push(e.direction.y));
    const query = new CharacterAwareHitscanQuery({ castRay: () => null });
    const tick = (fire: boolean) => tickWeapon(p, dt, fire, query, () => [], bus, () => 0);
    for (let i = 0; i < 60; i++) tick(true);
    expect(rays).toHaveLength(10);
    expect(rays[0]).toBeCloseTo(0);
    expect(rays[1]).toBeGreaterThan(0);
    for (let i = 0; i < 150; i++) tick(false);
    expect(p.recoil.pitch).toBeCloseTo(0, 4);
  });

  it("accumulates network mouse movement once and releases stale held input", () => {
    const sim = new LanMatchSimulation("test", [
      {id:"p1",name:"One",team:"A",isHost:true,connected:true},
    ], { volumes:[], navMeshRegions:[], spawnPoints:{ player:{x:0,y:.1,z:0}, ai:[] } });
    const now = performance.now()/1000;
    sim.update(0, now + 16);
    sim.update(0, now + 22);
    sim.setInput("p1", { ...idle, yawDelta:.05 });
    sim.setInput("p1", { ...idle, yawDelta:.25, moveZ:1, sprintHeld:true });
    for (let i=1;i<=30;i++) sim.update(dt, now+22+i*dt);
    const state = sim.snapshot(now+22.5).players[0];
    expect(state.yaw).toBeCloseTo(.30);
    expect(state.position.z).toBeLessThan(-.2);
    expect(state.position.z).toBeGreaterThan(-1.5);
    expect(state.sprint).toBe(0);
  });
});

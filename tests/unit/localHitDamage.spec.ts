import { describe, expect, it } from "vitest";
import { SimulationWorld } from "../../src/core/simulation/SimulationWorld";
import { createDefaultSessionDefinition } from "../../src/data/session/GameSessionDefinition";
import type { MapDefinition } from "../../src/data/maps/MapDefinition";
import { emptyPlayerCommand } from "../../src/core/simulation/commands/PlayerCommand";

const RANGE_MAP: MapDefinition = {
  volumes: [{ kind: "floor", halfExtents: { x: 10, y: .5, z: 10 }, position: { x: 0, y: -.5, z: -2 } }],
  navMeshRegions: [],
  spawnPoints: {
    player: { x: 0, y: .1, z: 0 },
    ai: [{ position: { x: 0, y: .1, z: -5 }, patrolPoints: [] }],
  },
};

describe("local hit damage", () => {
  it.each([
    ["head", 0, 40],
    ["torso", -.085, 20],
    ["limb", -.23, 15],
  ] as const)("subtracts %s damage from the bot's actual health", async (region, pitch, damage) => {
    const session = createDefaultSessionDefinition(RANGE_MAP);
    const world = await SimulationWorld.create({ castRay: () => null }, session, () => 0);
    world.player.pitch = pitch;
    if (region === "limb") world.player.yaw = .025; // Center the ray on one shin.
    world.player.currentWeapon.currentSpread = 0;
    let hitRegion: string | undefined;
    world.events.on("weaponHit", hit => { hitRegion = hit.hitRegion; });
    world.update(1 / 60, new Map([[world.player.id, { ...emptyPlayerCommand(), fireHeld: true }]]));
    expect(hitRegion).toBe(region);
    expect(world.aiCharacters[0].health).toBe(world.aiCharacters[0].maxHealth - damage);
  });
});

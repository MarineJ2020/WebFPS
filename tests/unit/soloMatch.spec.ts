import { describe, expect, it } from "vitest";
import { DEFAULT_SOLO_RULES, SoloMatch } from "../../src/core/gamemode/SoloMatch";
import { createSoloSessionDefinition } from "../../src/data/session/GameSessionDefinition";
import { BLOCKOUT_MAP_01 } from "../../src/data/maps/blockoutMap01";
import { SimulationWorld } from "../../src/core/simulation/SimulationWorld";

describe("solo operations", () => {
  it("wins at the target and freezes the final score and clock", () => {
    const match = new SoloMatch({ ...DEFAULT_SOLO_RULES, scoreLimit: 2 });
    match.update(12);
    match.recordKill();
    expect(match.finished).toBe(false);
    match.recordKill();
    match.update(20);
    match.recordKill();
    expect([match.finished, match.won, match.kills, match.elapsed]).toEqual([true, true, 2, 12]);
  });

  it("ends at the time limit without declaring victory", () => {
    const match = new SoloMatch({ ...DEFAULT_SOLO_RULES, timeLimitSeconds: 10 });
    match.update(9.5);
    expect(match.remaining).toBe(.5);
    match.update(1);
    match.recordKill();
    expect(match.elapsed).toBe(10);
    expect([match.remaining, match.finished, match.won, match.kills]).toEqual([0, true, false, 0]);
  });

  it("handles accuracy before the first shot and after misses", () => {
    const match = new SoloMatch(DEFAULT_SOLO_RULES);
    expect(match.accuracy).toBe(0);
    match.shots = 3;
    match.hits = 2;
    expect(match.accuracy).toBe(67);
  });

  it("limits opponents without mutating the source map", () => {
    const originalSpawns = BLOCKOUT_MAP_01.spawnPoints.ai;
    const session = createSoloSessionDefinition(BLOCKOUT_MAP_01, { ...DEFAULT_SOLO_RULES, botCount: 1 });
    expect(session.bots).toHaveLength(1);
    expect(session.map.spawnPoints.ai).toHaveLength(1);
    expect(BLOCKOUT_MAP_01.spawnPoints.ai).toBe(originalSpawns);
    expect(session.map).not.toBe(BLOCKOUT_MAP_01);
    const capped = createSoloSessionDefinition(BLOCKOUT_MAP_01, { ...DEFAULT_SOLO_RULES, botCount: 999 });
    expect(capped.bots).toHaveLength(originalSpawns.length);
  });

  it("actually creates an empty simulation for exploration", async () => {
    const session = createSoloSessionDefinition(BLOCKOUT_MAP_01, { ...DEFAULT_SOLO_RULES, botCount: 0 });
    expect(session.soloRules).toBeUndefined();
    const world = await SimulationWorld.create({ castRay: () => null }, session);
    expect(world.aiCharacters).toHaveLength(0);
    expect(world.player.currentWeapon).toBeDefined();
  });

  it("actually creates only the requested opponent in a skirmish", async () => {
    const session = createSoloSessionDefinition(BLOCKOUT_MAP_01, { ...DEFAULT_SOLO_RULES, botCount: 1 });
    const world = await SimulationWorld.create({ castRay: () => null }, session);
    expect(world.aiCharacters).toHaveLength(1);
    expect(world.aiCharacters[0].currentWeapon).toBeDefined();
  });
});

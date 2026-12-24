import { describe, expect, it } from "vitest";
import { CharacterAwareHitscanQuery } from "../../src/core/physics/raycast/CharacterAwareHitscanQuery";
import type { HitResult, IHitscanQuery } from "../../src/core/physics/raycast/IHitscanQuery";
import { damageForHit } from "../../src/core/physics/raycast/HitRegion";
import { resolveShot } from "../../src/core/entities/weapons/ShotResolver";
import { createWeapon } from "../../src/core/entities/weapons/Weapon";
import { EventBus, type WeaponHitEvent } from "../../src/core/EventBus";
import { ASSAULT_RIFLE_01, BOT_RIFLE_01 } from "../../src/data/weapons/weaponTypes";

const emptyWorld: IHitscanQuery = { castRay: () => null };
const forward = { x: 0, y: 0, z: -1 };

function targetQuery(world: IHitscanQuery = emptyWorld): CharacterAwareHitscanQuery {
  const query = new CharacterAwareHitscanQuery(world);
  query.setCharacters([{ entityId: "bot", position: { x: 0, y: 0, z: -5 }, yaw: 0 }]);
  return query;
}

describe("character hit regions", () => {
  it("distinguishes helmet, torso, arms, and legs by the first visible surface", () => {
    const query = targetQuery();
    expect(query.castRay({ x: 0, y: 1.59, z: 0 }, forward, 20)?.hitRegion).toBe("head");
    expect(query.castRay({ x: 0, y: 1.18, z: 0 }, forward, 20)?.hitRegion).toBe("torso");
    expect(query.castRay({ x: .44, y: 1.18, z: 0 }, forward, 20)?.hitRegion).toBe("limb");
    expect(query.castRay({ x: .14, y: .42, z: 0 }, forward, 20)?.hitRegion).toBe("limb");
    expect(query.castRay({ x: .8, y: 1.18, z: 0 }, forward, 20)).toBeNull();
  });

  it("respects facing, range, and nearer world cover", () => {
    const query = targetQuery();
    query.setCharacters([{ entityId: "bot", position: { x: -5, y: 0, z: 0 }, yaw: Math.PI / 2 }]);
    expect(query.castRay({ x: 0, y: 1.18, z: 0 }, { x: -1, y: 0, z: 0 }, 20)?.hitRegion).toBe("torso");
    expect(query.castRay({ x: 0, y: 1.18, z: 0 }, { x: -1, y: 0, z: 0 }, 3)).toBeNull();

    const wall: HitResult = { distance: 2, point: { x: 0, y: 1.59, z: -2 } };
    const covered = targetQuery({ castRay: () => wall });
    expect(covered.castRay({ x: 0, y: 1.59, z: 0 }, forward, 20)).toBe(wall);
  });

  it("applies weapon-specific head damage and lower limb damage in the actual shot event", () => {
    const query = targetQuery();
    const fireAt = (y: number, config = ASSAULT_RIFLE_01): WeaponHitEvent => {
      const events = new EventBus();
      let result: WeaponHitEvent | null = null;
      events.on("weaponHit", hit => { result = hit; });
      const weapon = createWeapon(config);
      weapon.currentSpread = 0;
      resolveShot({
        shooterId: "player",
        origin: { x: .14, y, z: 0 },
        yaw: 0,
        pitch: 0,
        weapon,
        config,
        hitscan: query,
        events,
        rng: () => 0,
      });
      expect(result).not.toBeNull();
      return result!;
    };
    expect(fireAt(1.59)).toMatchObject({ hitRegion: "head", damage: 40, hitEntityId: "bot" });
    expect(fireAt(1.18)).toMatchObject({ hitRegion: "torso", damage: 20, hitEntityId: "bot" });
    expect(fireAt(.42)).toMatchObject({ hitRegion: "limb", damage: 15, hitEntityId: "bot" });
    expect(fireAt(1.59, BOT_RIFLE_01).damage).toBe(12);
    expect(damageForHit(20, "head", 2.5)).toBe(50);
  });
});

import { CROUCH_DROP } from "../../entities/Player";
import type { IHitscanQuery, HitResult } from "./IHitscanQuery";
import type { HitRegion } from "./HitRegion";
import type { Vec3 } from "../../entities/Entity";

export interface CharacterHitboxTarget {
  entityId: string;
  /** Ground-anchored character position. */
  position: Vec3;
  /** Character facing in radians, matching the rendered body's Y rotation. */
  yaw: number;
  crouch?: number;
}

interface RegionBox {
  region: HitRegion;
  min: Vec3;
  max: Vec3;
}

// Approximate the visible operator: helmet, armored torso, exposed arms, and two legs.
// The local player has no third-person mesh, so the same proportions apply there.
const REGION_BOXES: readonly RegionBox[] = [
  { region: "torso", min: { x: -.36, y: .86, z: -.24 }, max: { x: .36, y: 1.42, z: .26 } },
  { region: "limb", min: { x: -.51, y: .87, z: -.43 }, max: { x: -.34, y: 1.4, z: .23 } },
  { region: "limb", min: { x: .34, y: .87, z: -.43 }, max: { x: .51, y: 1.4, z: .23 } },
  { region: "limb", min: { x: -.25, y: .03, z: -.23 }, max: { x: -.01, y: .87, z: .24 } },
  { region: "limb", min: { x: .01, y: .03, z: -.23 }, max: { x: .25, y: .87, z: .24 } },
];
const HEAD_CENTER: Vec3 = { x: 0, y: 1.59, z: 0 };
const HEAD_RADIUS = .20;

/** Selects the nearest visible body region after testing world geometry for cover. */
export class CharacterAwareHitscanQuery implements IHitscanQuery {
  private characters: readonly CharacterHitboxTarget[] = [];
  private readonly base: IHitscanQuery;

  constructor(base: IHitscanQuery) { this.base = base; }

  setCharacters(characters: readonly CharacterHitboxTarget[]): void {
    this.characters = characters;
  }

  castRay(origin: Vec3, direction: Vec3, maxDistance: number): HitResult | null {
    const baseHit = this.base.castRay(origin, direction, maxDistance);
    let closest = baseHit;
    let closestDistance = baseHit?.distance ?? maxDistance;

    for (const character of this.characters) {
      const cos = Math.cos(character.yaw);
      const sin = Math.sin(character.yaw);
      const dx = origin.x - character.position.x;
      const dz = origin.z - character.position.z;
      const drop = CROUCH_DROP * (character.crouch ?? 0);
      const localOrigin = {
        x: dx * cos - dz * sin,
        y: origin.y - character.position.y + drop,
        z: dx * sin + dz * cos,
      };
      const localDirection = {
        x: direction.x * cos - direction.z * sin,
        y: direction.y,
        z: direction.x * sin + direction.z * cos,
      };

      const headDistance = raySphereIntersectDistance(localOrigin, localDirection, HEAD_CENTER, HEAD_RADIUS);
      if (headDistance !== null && headDistance < closestDistance) {
        closestDistance = headDistance;
        closest = characterHit(origin, direction, headDistance, character.entityId, "head");
      }

      for (const box of REGION_BOXES) {
        // Upper regions translate with the shoulders. Legs shorten down to the feet.
        const min = drop && box.min.y < .1 ? { ...box.min, y: box.min.y + drop } : box.min;
        const distance = rayBoxIntersectDistance(localOrigin, localDirection, min, box.max);
        if (distance !== null && distance < closestDistance) {
          closestDistance = distance;
          closest = characterHit(origin, direction, distance, character.entityId, box.region);
        }
      }
    }

    return closest;
  }
}

function characterHit(origin: Vec3, direction: Vec3, distance: number, entityId: string, hitRegion: HitRegion): HitResult {
  return {
    point: {
      x: origin.x + direction.x * distance,
      y: origin.y + direction.y * distance,
      z: origin.z + direction.z * distance,
    },
    distance,
    hitEntityId: entityId,
    hitRegion,
  };
}

/** Assumes a normalized ray. Returns its first forward intersection. */
function raySphereIntersectDistance(origin: Vec3, direction: Vec3, center: Vec3, radius: number): number | null {
  const x = origin.x - center.x;
  const y = origin.y - center.y;
  const z = origin.z - center.z;
  const b = x * direction.x + y * direction.y + z * direction.z;
  const c = x * x + y * y + z * z - radius * radius;
  const discriminant = b * b - c;
  if (discriminant < 0) return null;
  const root = Math.sqrt(discriminant);
  const near = -b - root;
  return near >= 0 ? near : -b + root >= 0 ? -b + root : null;
}

function rayBoxIntersectDistance(origin: Vec3, direction: Vec3, min: Vec3, max: Vec3): number | null {
  let near = Number.NEGATIVE_INFINITY;
  let far = Number.POSITIVE_INFINITY;
  for (const axis of ["x", "y", "z"] as const) {
    const value = direction[axis];
    if (Math.abs(value) < 1e-8) {
      if (origin[axis] < min[axis] || origin[axis] > max[axis]) return null;
      continue;
    }
    let entry = (min[axis] - origin[axis]) / value;
    let exit = (max[axis] - origin[axis]) / value;
    if (entry > exit) [entry, exit] = [exit, entry];
    near = Math.max(near, entry);
    far = Math.min(far, exit);
    if (near > far) return null;
  }
  return near >= 0 ? near : far >= 0 ? far : null;
}

/** Body regions are chosen by the closest ray intersection, before any damage is applied. */
export type HitRegion = "head" | "torso" | "limb";

export const LIMB_DAMAGE_MULTIPLIER = 0.75;
export const DEFAULT_HEADSHOT_MULTIPLIER = 2;

export function damageForHit(baseDamage: number, region: HitRegion | undefined, headshotMultiplier?: number): number {
  switch (region) {
    case "head": return baseDamage * (headshotMultiplier ?? DEFAULT_HEADSHOT_MULTIPLIER);
    case "limb": return baseDamage * LIMB_DAMAGE_MULTIPLIER;
    default: return baseDamage;
  }
}

import type { Vec3 } from "../../entities/Entity";
import type { HitRegion } from "./HitRegion";

export interface HitResult {
  point: Vec3;
  distance: number;
  normal?: Vec3;
  surface?: "concrete" | "metal";
  hitEntityId?: string;
  hitRegion?: HitRegion;
}

export interface IHitscanQuery {
  castRay(origin: Vec3, direction: Vec3, maxDistance: number): HitResult | null;
}

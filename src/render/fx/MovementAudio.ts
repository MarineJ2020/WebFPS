import type { Vec3 } from "../../core/entities/Entity";

interface Track extends Vec3 {
  phase: number;
  grounded: boolean;
  fall: number;
  idle: number;
  seen: number;
  left: boolean;
}

export type StepCallback = (position: Vec3, gain: number, left: boolean, landing: boolean) => void;

export class Footsteps {
  private readonly tracks = new Map<string, Track>();
  private frame = 0;

  sample(id: string, pos: Vec3, dt: number, grounded: boolean, dead: boolean,
    sprint: number, crouch: number, emit: StepCallback): void {
    const track = this.tracks.get(id);
    if (dead) { this.tracks.delete(id); return; }
    const distance = track ? Math.hypot(pos.x - track.x, pos.z - track.z) : 0;
    if (!track || distance > 1.8 || Math.abs(pos.y - track.y) > 1.8 || dt > .3) {
      this.tracks.set(id, { ...pos, phase: .5, grounded, fall: 0, idle: 0, seen: this.frame, left: false });
      return;
    }
    const dy = pos.y - track.y;
    track.x = pos.x; track.y = pos.y; track.z = pos.z;
    track.seen = this.frame;
    if (!grounded) {
      track.fall += Math.max(0, -dy);
      track.grounded = false;
      track.phase = 0;
      return;
    }
    if (!track.grounded && track.fall > .22) emit(pos, Math.min(1.6, .85 + track.fall * .55), track.left, true);
    track.grounded = true;
    track.fall = 0;
    if (distance < .001) {
      track.idle += dt;
      if (track.idle > .2) track.phase = .5;
      return;
    }
    track.idle = 0;
    track.phase += distance / (1.54 + .28 * sprint - .43 * crouch);
    if (track.phase >= 1) {
      track.phase %= 1;
      track.left = !track.left;
      emit(pos, .78 + .42 * sprint - .46 * crouch, track.left, false);
    }
  }

  endFrame(): void {
    for (const [id, track] of this.tracks) if (track.seen !== this.frame) this.tracks.delete(id);
    this.frame++;
  }

  clear(): void { this.tracks.clear(); }
}

// Only a near pass along the unobstructed segment can produce a flyby.
export function flybyPoint(from: Vec3, to: Vec3, ear: Vec3): Vec3 | null {
  const x = to.x - from.x, y = to.y - from.y, z = to.z - from.z;
  const length = Math.hypot(x, y, z);
  if (length < 2) return null;
  const along = ((ear.x - from.x) * x + (ear.y - from.y) * y + (ear.z - from.z) * z) / length;
  if (along < 1.5 || along > length - .18) return null;
  const t = along / length;
  const p = { x: from.x + t * x, y: from.y + t * y, z: from.z + t * z };
  return Math.hypot(p.x - ear.x, p.y - ear.y, p.z - ear.z) < 1.85 ? p : null;
}

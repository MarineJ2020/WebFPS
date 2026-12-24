export const FIXED_TIMESTEP = 1 / 60;
export const MAX_FRAME_DELTA = 0.1;
export const MAX_RENDER_PIXEL_RATIO = 1.5;
export const DEFAULT_MOUSE_SENSITIVITY = 0.0022;
export const GUNSHOT_NOISE_RADIUS = 20;
/** Fraction of player eye height that bots use as their center-mass aim point. */
export const CHARACTER_HITBOX_HEIGHT_FRACTION = 0.55;
/** Shared by SimulationWorld (aim/hitscan) and CameraRig (display) so recoil-punched point of
 * impact can never diverge from what's shown on screen, even at extreme pitch. */
export const MAX_PLAYER_PITCH = Math.PI / 2 - 0.01;

export const CollisionLayer = {
  Static: 0b0001,
  Player: 0b0010,
  AI: 0b0100,
  Projectile: 0b1000,
} as const;

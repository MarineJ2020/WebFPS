const LOOK_SWAY_AMOUNT = 0.5;
const LOOK_SWAY_SMOOTHING = 12;
const BOB_FREQUENCY = 13.5;
const JUMP_KICK = -.52;
const LAND_KICK = -.95;

/** Procedural viewmodel sway: gun lags behind mouse-look, and dips on jump/land. */
export class ViewmodelSway {
  private yawOffset = 0;
  private pitchOffset = 0;
  private bobOffset = 0;
  private bobVelocity = 0;
  private wasGrounded = true;
  private fallSpeed = 0;
  private stridePhase = 0;
  private movement = 0;
  private breathPhase = 0;

  update(
    dt: number,
    yawDelta: number,
    pitchDelta: number,
    grounded: boolean,
    verticalVelocity: number,
    horizontalSpeed = 0,
  ): { yaw: number; pitch: number; bob: number; lateral: number; roll: number } {
    dt = Math.min(Math.max(dt, 0), .05);
    const lag = LOOK_SWAY_AMOUNT / Math.max(dt * 60, .2);
    const targetYaw = Math.max(-.07, Math.min(.07, -yawDelta * lag));
    const targetPitch = Math.max(-.06, Math.min(.06, -pitchDelta * lag));
    const smoothing = 1 - Math.exp(-LOOK_SWAY_SMOOTHING * dt);
    this.yawOffset += (targetYaw - this.yawOffset) * smoothing;
    this.pitchOffset += (targetPitch - this.pitchOffset) * smoothing;

    if (!grounded && this.wasGrounded && verticalVelocity > 0) this.bobVelocity += JUMP_KICK;
    if (grounded && !this.wasGrounded) this.bobVelocity += LAND_KICK * Math.min(1.5, this.fallSpeed / 6);
    this.fallSpeed = grounded ? 0 : Math.max(this.fallSpeed, -verticalVelocity);
    this.wasGrounded = grounded;

    // Exact damped return keeps jump and landing travel consistent across frame rates.
    const decay = Math.exp(-BOB_FREQUENCY * dt);
    const slope = this.bobVelocity + BOB_FREQUENCY * this.bobOffset;
    this.bobOffset = (this.bobOffset + slope * dt) * decay;
    this.bobVelocity = (this.bobVelocity - BOB_FREQUENCY * slope * dt) * decay;
    this.movement += ((grounded ? Math.min(horizontalSpeed / 5, 1) : 0) - this.movement) * (1 - Math.exp(-10 * dt));
    if (grounded) this.stridePhase += dt * Math.min(horizontalSpeed, 7.25) * 2.04;
    this.breathPhase += dt * 1.8;

    return {
      yaw: this.yawOffset,
      pitch: this.pitchOffset,
      bob: this.bobOffset + Math.cos(this.stridePhase * 2) * .008 * this.movement + Math.sin(this.breathPhase) * .0015 * (1 - this.movement),
      lateral: Math.sin(this.stridePhase) * .009 * this.movement,
      roll: Math.sin(this.stridePhase) * .006 * this.movement,
    };
  }
}

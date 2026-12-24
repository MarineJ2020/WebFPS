import RAPIER from "@dimforge/rapier3d-compat";
import { PhysicsWorld } from "./PhysicsWorld";

export interface CharacterControllerOptions {
  radius: number;
  halfHeight: number;
  spawn: { x: number; y: number; z: number };
  maxSlopeClimbRadians: number;
  autoStepMaxHeight: number;
  autoStepMinWidth: number;
  snapToGroundDistance: number;
}

/**
 * Wraps a Rapier kinematic capsule + character controller. `spawn`/`position`/`move`
 * all operate in "feet space" (ground contact point) rather than the capsule's
 * center, since that's the natural coordinate for spawn points and camera eye-height.
 */
export class CharacterController {
  private readonly body: RAPIER.RigidBody;
  private readonly collider: RAPIER.Collider;
  private readonly controller: RAPIER.KinematicCharacterController;
  private readonly centerOffsetY: number;
  private grounded = false;
  private readonly world: RAPIER.World;
  private readonly radius: number;
  private drop = 0;

  constructor(physics: PhysicsWorld, options: CharacterControllerOptions) {
    this.world = physics.world;
    this.radius = options.radius;
    this.centerOffsetY = options.halfHeight + options.radius;

    this.body = physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
        options.spawn.x,
        options.spawn.y + this.centerOffsetY,
        options.spawn.z,
      ),
    );
    this.collider = physics.world.createCollider(
      RAPIER.ColliderDesc.capsule(options.halfHeight, options.radius),
      this.body,
    );

    this.controller = physics.world.createCharacterController(0.02);
    this.controller.setMaxSlopeClimbAngle(options.maxSlopeClimbRadians);
    this.controller.enableAutostep(
      options.autoStepMaxHeight,
      options.autoStepMinWidth,
      true,
    );
    this.controller.enableSnapToGround(options.snapToGroundDistance);
  }

  // Keep the body origin fixed relative to the feet. Only the capsule shrinks.
  setDrop(drop: number): void {
    if (this.drop === drop) return;
    this.drop = drop;
    this.collider.setHalfHeight(this.centerOffsetY - this.radius - drop / 2);
    this.collider.setTranslationWrtParent({ x: 0, y: -drop / 2, z: 0 });
    // Rapier normally propagates the local offset at the next physics step.
    // Movement queries run earlier, so give them the matching world center now.
    const center = this.body.translation();
    center.y -= drop / 2;
    this.collider.setTranslation(center);
  }

  canStand(): boolean {
    if (!this.drop) return true;
    const top = this.body.translation();
    top.y += this.centerOffsetY - this.radius - this.drop / 2;
    return !this.world.intersectionWithShape(top, { x: 0, y: 0, z: 0, w: 1 },
      new RAPIER.Capsule(this.drop / 2, this.radius), undefined, undefined, this.collider);
  }

  get isGrounded(): boolean {
    return this.grounded;
  }

  get position(): { x: number; y: number; z: number } {
    const center = this.body.translation();
    return { x: center.x, y: center.y - this.centerOffsetY, z: center.z };
  }

  move(desiredTranslation: { x: number; y: number; z: number }): {
    x: number;
    y: number;
    z: number;
  } {
    this.controller.computeColliderMovement(this.collider, desiredTranslation);
    this.grounded = this.controller.computedGrounded();

    const correction = this.controller.computedMovement();
    const current = this.body.translation();
    const next = {
      x: current.x + correction.x,
      y: current.y + correction.y,
      z: current.z + correction.z,
    };
    this.body.setNextKinematicTranslation(next);
    return { x: next.x, y: next.y - this.centerOffsetY, z: next.z };
  }

  teleport(position: { x: number; y: number; z: number }): void {
    const center = {
      x: position.x,
      y: position.y + this.centerOffsetY,
      z: position.z,
    };
    this.body.setTranslation(center, true);
    this.body.setNextKinematicTranslation(center);
    this.grounded = false;
  }
}

import * as THREE from "three";
import type { WeaponConfig } from "../data/weapons/weaponTypes";
import { MuzzleFlash } from "./fx/MuzzleFlash";
import { loadModelInstance } from "./GLTFModelCache";
import { ViewmodelAnimator } from "./ViewmodelAnimator";
import { ViewmodelSway } from "./ViewmodelSway";
import { MuzzleSmoke } from "./fx/MuzzleSmoke";
import { clipDurationSeconds } from "./WeaponAnimationClips";
import { disposeCharacterObject } from "./CharacterModel";

import { Brass } from "./fx/Brass";
import { buildReflexSight, buildReticle, SIGHT_HEIGHT } from "./RifleOptic";

const VIEWMODEL_ENV_INTENSITY = 1.35;

export class PlayerViewmodel {
  private readonly group = new THREE.Group();
  private readonly muzzleFlash = new MuzzleFlash();
  private sway = new ViewmodelSway();
  private readonly reticle = buildReticle();
  private readonly receiver = new THREE.Group();
  private readonly brass = new Brass();
  private kick = 0;
  private lean = 0;
  private draw = 1;
  private reloading = 0;
  private reloadDuration = 1;
  private obstruction = 0;
  private readonly smoke: MuzzleSmoke;
  private modelRoot: THREE.Object3D | null = null;
  private animator: ViewmodelAnimator | null = null;
  private currentConfigId: string | null = null;
  private loadToken = 0;

  constructor(scene: THREE.Scene) {
    this.smoke = new MuzzleSmoke(scene);
    scene.add(this.group, this.reticle, this.brass.root);
    this.group.add(this.muzzleFlash.object);
  }

  /** Returns the muzzle's current world position, e.g. as a tracer origin. */
  getMuzzleWorldPosition(target: THREE.Vector3): THREE.Vector3 {
    return this.muzzleFlash.object.getWorldPosition(target);
  }

  async setWeapon(config: WeaponConfig): Promise<void> {
    if (this.currentConfigId === config.id) return;
    this.currentConfigId = config.id;
    const token = ++this.loadToken;

    this.clearModel();

    if (config.firstPersonModelUrl) {
      const { scene, animations } = await loadModelInstance(config.firstPersonModelUrl);
      if (token !== this.loadToken) { disposeCharacterObject(scene); return; }

      applyViewmodelMaterialLighting(scene);

      const modelRoot = new THREE.Group();
      modelRoot.add(scene);
      this.group.add(modelRoot);
      this.modelRoot = modelRoot;

      const sourceClip = animations.find((clip) => clip.name === "allanims") ?? animations[0];
      if (sourceClip) {
        this.animator = new ViewmodelAnimator(scene, sourceClip);
      }

      const base = scene.getObjectByName("base");
      if (base) {
        // The authored clip uses centimetres and points down +Z. Calibrate once
        // from its ready pose, retaining the full animated hands and reloads.
        base.add(this.receiver);
        this.receiver.scale.setScalar(100);
        this.receiver.rotation.y = Math.PI;
        this.receiver.updateWorldMatrix(true, false);
        const rest = new THREE.Matrix4().copy(this.receiver.matrixWorld).invert().multiply(this.group.matrixWorld);
        rest.decompose(modelRoot.position, modelRoot.quaternion, modelRoot.scale);
        this.receiver.add(buildReflexSight(), this.muzzleFlash.object);
        this.muzzleFlash.object.position.set(0, .099, -.565);
      }
      this.draw = 1;
      return;
    }

    const primitive = config.viewmodel;
    if (!primitive) return;

    const [width, height, length] = primitive.scale;
    let geometry: THREE.BufferGeometry;
    if (primitive.primitiveShape === "cylinder") {
      geometry = new THREE.CylinderGeometry(width / 2, width / 2, length, 12);
      geometry.rotateX(Math.PI / 2); // cylinder's default axis is Y; a gun barrel points along local Z
    } else {
      geometry = new THREE.BoxGeometry(width, height, length);
    }

    const material = new THREE.MeshStandardMaterial({ color: primitive.color });
    const mesh = new THREE.Mesh(geometry, material);
    this.group.add(mesh);
    this.modelRoot = mesh;

    this.muzzleFlash.object.position.set(0, 0, -length / 2);
  }

  /** `isLastRound` should reflect ammo remaining *after* this shot. */
  playFireEffect(isLastRound: boolean): void {
    this.kick = Math.min(1.4, this.kick + 1);
    if (this.receiver.parent) this.brass.eject(this.receiver);
    this.muzzleFlash.trigger();
    this.animator?.playFire(isLastRound);
    this.smoke.emit(this.muzzleFlash.object);
  }

  playReloadEffect(isEmpty: boolean, remaining?: number): number {
    this.reloadDuration = clipDurationSeconds(isEmpty ? "reloadB" : "reloadA");
    this.reloading = Math.min(this.reloadDuration, remaining ?? this.reloadDuration);
    this.animator?.playReload(isEmpty, this.reloadDuration - this.reloading);
    return this.reloadDuration;
  }

  /** Suppresses the idle fidget and keeps the slide/bolt held back while the mag is dry. */
  setMagazineEmpty(empty: boolean): void {
    this.animator?.setMagazineEmpty(empty);
  }

  update(
    dt: number,
    yawDelta: number,
    pitchDelta: number,
    grounded: boolean,
    verticalVelocity: number,
    horizontalSpeed = 0,
    aim = 0,
    sprint = 0,
    strafe = 0,
    obstruction = 0,
    crouch = 0,
  ): void {
    const step = Math.min(.05, dt);
    this.reloading = Math.max(0, this.reloading - dt);
    this.brass.update(dt);
    this.smoke.update(dt);
    this.muzzleFlash.update(dt);
    this.animator?.update(dt, aim > 0 || sprint > 0 || horizontalSpeed > .5);
    const ads = aim * aim * (3 - 2 * aim);
    const run = sprint * sprint * (3 - 2 * sprint);
    this.reticle.visible = ads > .91 && this.reloading <= 0;
    this.lean = THREE.MathUtils.damp(this.lean, strafe, 12, step);
    this.draw = Math.max(0, this.draw - step * 2.8);
    const lower = this.draw * this.draw;
    const { yaw, pitch, bob, lateral, roll } = this.sway.update(step, yawDelta, pitchDelta, grounded, verticalVelocity, horizontalSpeed);
    this.obstruction = THREE.MathUtils.damp(this.obstruction, obstruction, obstruction > this.obstruction ? 24 : 13, step);
    // Pull straight back when sighted to keep the red dot on the firing ray.
    const tuck = this.obstruction * (1 - ads) * (1 - run);
    const motion = (1 - .91 * ads + .65 * run) * (1 - .28 * crouch);
    // Let the support hand travel with the authored clip and roll the
    // receiver inward while the magazine is out, easing back before ADS.
    const reload = Math.sin(Math.PI * this.reloading / this.reloadDuration) ** 2;
    const kick = this.kick * (1 - .72 * ads);
    this.group.rotation.set(
      .053 * (1 - ads) + pitch * motion - .25 * run - .44 * lower + .027 * kick - .355 * tuck + .046 * reload,
      .19 * (1 - ads) + yaw * motion + .56 * run + .14 * lower + .16 * tuck,
      -.042 * (1 - ads) + (roll - .043 * this.lean) * motion + .46 * run + .013 * kick + .32 * tuck + .115 * reload,
      "YXZ",
    );
    this.group.position.set(
      .157 * (1 - ads) + (lateral - this.lean * .009) * motion + .045 * run - .046 * tuck - .022 * reload,
      -SIGHT_HEIGHT - .075 * (1 - ads) + bob * motion - .016 * run - .21 * lower - .047 * tuck,
      -.326 + .047 * ads + .029 * kick + .052 * run + this.obstruction * .046 + .014 * reload,
    );
    this.kick *= Math.exp(-22 * step);
  }

  reset(): void {
    this.brass.clear();
    this.animator?.reset();
    this.reticle.visible = false;
    this.draw = 1;
    this.kick = this.lean = this.reloading = 0;
    this.sway = new ViewmodelSway();
    this.obstruction = 0;
    this.smoke.clear();
    this.muzzleFlash.clear();
  }

  dispose(): void {
    ++this.loadToken;
    this.clearModel();
    this.smoke.dispose();
    disposeCharacterObject(this.group);
    disposeCharacterObject(this.reticle);
    disposeCharacterObject(this.brass.root);
    this.brass.root.removeFromParent();
    this.group.removeFromParent();
    this.reticle.removeFromParent();
  }

  private clearModel(): void {
    this.group.add(this.muzzleFlash.object);
    disposeCharacterObject(this.receiver);
    this.receiver.clear();
    this.receiver.removeFromParent();
    this.animator?.dispose();
    this.animator = null;

    if (this.modelRoot) {
      this.group.remove(this.modelRoot);
      disposeCharacterObject(this.modelRoot);
      this.modelRoot = null;
    }
  }
}

function applyViewmodelMaterialLighting(root: THREE.Object3D): void {
  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    for (const material of materials) {
      if (material instanceof THREE.MeshStandardMaterial || material instanceof THREE.MeshPhysicalMaterial) {
        material.envMapIntensity = Math.max(material.envMapIntensity, VIEWMODEL_ENV_INTENSITY);
        material.needsUpdate = true;
      }
    }
  });
}

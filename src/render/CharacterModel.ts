import { CROUCH_DROP } from "../core/entities/Player";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export type CharacterFaction = "hostile" | "A" | "B";
const COLORS = { hostile: 0xe79057, A: 0xaad67d, B: 0x71bce3 };
const SHOULDERS = [new THREE.Vector3(-.25, .26, 0), new THREE.Vector3(.25, .26, 0)];
const ELBOWS = [new THREE.Vector3(-.27, -.035, -.13), new THREE.Vector3(.29, -.04, -.02)];

/** Articulated, asset-independent operator. Feet at y=0; forward is local -Z. */
export class CharacterModel {
  readonly root = new THREE.Group();
  readonly weaponSocket = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly upper = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly legs: THREE.Group[] = [];
  private readonly ankles: THREE.Group[] = [];
  private readonly knees: THREE.Group[] = [];
  private readonly arms: THREE.Mesh[] = [];
  private readonly forearms: THREE.Mesh[] = [];
  private readonly hands: THREE.Mesh[] = [];
  private readonly grips = [new THREE.Vector3(), new THREE.Vector3()];
  private readonly accent: THREE.MeshStandardMaterial;
  private readonly armor: THREE.MeshStandardMaterial;
  private readonly visor: THREE.MeshStandardMaterial;
  private readonly fallback = new THREE.Group();
  private readonly muzzle: THREE.Mesh;
  private readonly recoilPivot = new THREE.Group();
  private phase = 0;
  private reload = 0;
  private raise = 0;
  private readonly elbow = new THREE.Vector3();
  private age = 0;
  private movement = 0;
  private deathBlend = 0;
  private recoil = 0;
  private flash = 0;
  private hit = 0;
  private disposed = false;
  private readonly direction = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor(faction: CharacterFaction) {
    const material = (color: number, roughness = .75, metalness = .05) => {
      const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
      return mat;
    };
    const fabric = material(0x414838, .98);
    this.armor = material(0x383f39, .68, .22);
    const rubber = material(0x141a1e, .9);
    const webbing = material(0x746d50, .92);
    this.accent = material(COLORS[faction], .5, .2);
    this.visor = material(0x172d34, .2, .7);
    this.visor.emissive.set(COLORS[faction]);
    this.visor.emissiveIntensity = .18;
    this.root.add(this.body);
    this.body.add(this.upper);
    this.upper.position.y = 1.02;
    this.box(this.upper, [.46, .43, .31], [0, .17, 0], fabric, .13);
    this.box(this.upper, [.34, .14, .28], [0, .35, .01], webbing, .058);
    this.box(this.upper, [.36, .25, .075], [0, .18, -.19], webbing, .035);
    for (const y of [.115,.16,.205]) this.box(this.upper, [.32,.025,.015], [0,y,-.23], this.armor, .005);
    this.box(this.upper, [.012,.26,.012], [-.16,.44,.20], rubber);
    this.box(this.upper, [.075,.17,.09], [-.16,.28,.19], rubber);
    this.box(this.upper, [.37, .32, .10], [0, .18, -.15], this.armor);
    this.box(this.upper, [.18, .045, .015], [0, .26, -.23], this.accent);
    this.box(this.upper, [.36, .31, .11], [0, .18, .16], this.armor);
    this.box(this.upper, [.30, .26, .12], [0, .15, .25], webbing);
    for (const x of [-.12, 0, .12]) {
      this.box(this.upper, [.109,.17,.076], [x,.039,-.201], webbing, .015);
      this.box(this.upper, [.11,.06,.024], [x,.074,-.235], fabric, .01);
      this.box(this.upper, [.026,.085,.013], [x,.053,-.248], this.armor, .006);
    }
    this.box(this.body, [.37, .18, .25], [0, .93, 0], fabric);
    this.box(this.body, [.4, .055, .28], [0, .99, 0], rubber);
    this.box(this.body, [.085, .055, .025], [0, .99, -.151], this.accent);
    this.upper.add(this.head);
    this.head.position.set(.022, .435, -.053);
    this.box(this.head, [.19,.17,.18], [0,0,.025], fabric, .072);
    this.box(this.head, [.247,.267,.269], [0,.115,0], rubber, .115);
    // A rounded helmet shell, low brow, goggle frame, cheek guards and headset.
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12, 0, 2*Math.PI, 0, 1.83), this.armor);
    dome.scale.set(.165,.146,.184);
    dome.position.set(0,.173,0);
    dome.castShadow = dome.receiveShadow = true;
    this.head.add(dome);
    this.box(this.head, [.275,.033,.11], [0,.192,-.119], webbing, .016);
    this.box(this.head, [.082,.074,.036], [0,.23,-.171], rubber, .009);
    this.box(this.head, [.046,.044,.014], [0,.23,-.193], this.armor, .004);
    this.box(this.head, [.27,.103,.1], [0,.134,-.108], rubber, .045);
    this.box(this.head, [.245,.076,.08], [0,.134,-.127], this.visor, .036);
    this.box(this.head, [.146,.112,.092], [0,.055,-.11], fabric, .043);
    for (const y of [.037,.057,.077]) this.box(this.head,[.082,.009,.015],[0,y,-.15],rubber);
    for (const side of [-1, 1]) {
      this.box(this.head, [.053,.094,.09], [side*.148,.106,.015], webbing);
      this.box(this.upper, [.055,.20,.042], [side*.16,.286,-.146], webbing).rotation.z = -side*.18;
      this.box(this.upper, [.082,.14,.137], [side*.222,-.034,.033], webbing);
      this.box(this.upper, [.182,.094,.255], [side*.247,.232,-.006], fabric, .045);
      this.box(this.head, [.046, .115, .11], [side * .139, .12, .025], rubber);
      this.box(this.upper, [.09,.048,.018], [side*.25,.28,-.13], this.accent);
      const arm = this.limb(this.upper, .082, fabric);
      const forearm = this.limb(this.upper, .07, this.armor);
      const hand = this.box(this.upper, [.095, .10, .12], [0, 0, 0], rubber);
      this.arms.push(arm); this.forearms.push(forearm); this.hands.push(hand);
      const shoulder = this.box(this.upper, [.184, .196, .265], [side * .25, .28, 0], this.armor, .078);
      shoulder.rotation.z = side * -.15;
      const hip = new THREE.Group();
      hip.position.set(side * .115, .87, 0);
      this.body.add(hip);
      this.box(hip, [.205, .424, .231], [0, -.164, 0], fabric, .093);
      this.box(hip, [.068,.18,.16], [side*.095,-.18,0], webbing);
      this.box(hip, [.073,.057,.167], [side*.096,-.126,0], this.armor, .012);
      this.box(hip, [.192,.043,.217], [0,-.298,0], rubber, .021);
      this.box(hip, [.12, .19, .05], [side * .04, -.15, .10], webbing);
      const knee = new THREE.Group();
      knee.position.y = -.38;
      hip.add(knee);
      this.box(knee, [.172,.172,.121], [0,-.027,-.082], this.armor, .058);
      this.box(knee, [.167,.39,.192], [0,-.149,0], fabric, .077);
      this.box(knee,[.154,.19,.185],[0,-.309,0],rubber,.057);
      const ankle = new THREE.Group();
      knee.add(ankle);
      ankle.position.y = -.385;
      this.ankles.push(ankle);
      this.box(ankle, [.18,.134,.29], [0,-.02,-.05], rubber,.06);
      this.box(ankle, [.19,.035,.30], [0,-.085,-.05], this.armor);
      this.legs.push(hip); this.knees.push(knee);
    }
    this.upper.add(this.recoilPivot);
    this.recoilPivot.add(this.weaponSocket);
    this.weaponSocket.position.set(.10, .16, -.28);
    for (const part of [this.upper, this.head, ...this.legs, ...this.knees]) {
      this.batchGear(part);
    }
    this.weaponSocket.add(this.fallback);
    this.box(this.fallback, [.08, .10, .52], [0, 0, -.06], rubber);
    this.box(this.fallback, [.045, .045, .26], [0, .018, -.43], this.armor);
    this.box(this.fallback, [.065, .17, .085], [0, -.11, .005], this.armor);
    this.box(this.fallback, [.06, .08, .18], [0, .07, -.10], this.armor);
    this.muzzle = new THREE.Mesh(new THREE.OctahedronGeometry(.065), new THREE.MeshBasicMaterial({ color: 0xffdf93, toneMapped: false }));
    this.muzzle.position.set(.10, .305, -.79);
    this.muzzle.scale.set(.7, .7, 2);
    this.recoilPivot.add(this.muzzle);
    this.muzzle.visible = false;
    this.update(0, 0, 0, false);
  }

  setFaction(faction: CharacterFaction): void {
    this.accent.color.set(COLORS[faction]);
    this.visor.emissive.set(COLORS[faction]);
  }

  /** Caller owns the independent model instance; it is disposed with this rig. */
  setWeapon(model: THREE.Group): void {
    if (this.disposed) { disposeCharacterObject(model); return; }
    // The supplied world rifle points along +Z. Normalize its dimensions and origin.
    const mount = new THREE.Group();
    mount.add(model);
    mount.rotation.y = Math.PI;
    mount.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(mount);
    const size = bounds.getSize(new THREE.Vector3());
    const scale = .76 / Math.max(size.x, size.y, size.z, .001);
    mount.scale.setScalar(scale);
    mount.updateMatrixWorld(true);
    const center = new THREE.Box3().setFromObject(mount).getCenter(new THREE.Vector3());
    mount.position.sub(center);
    mount.position.z -= .12;
    this.fallback.visible = false;
    model.traverse(child => { if (child instanceof THREE.Mesh) { child.castShadow = true; child.receiveShadow = true; } });
    this.weaponSocket.add(mount);
  }

  fire(): void { this.recoil = .045; this.flash = .065; }
  impact(): void { this.hit = .16; }

  update(dt: number, speed: number, pitch: number, dead: boolean, strafe = 0, forward = 1, reloading = false, sprint = 0, crouch = 0): void {
    const step = Math.min(Math.max(dt, 0), .05);
    this.age += step;
    this.movement = THREE.MathUtils.damp(this.movement, dead ? 0 : Math.min(speed / 3.2, 1), 12, step);
    this.phase += step * Math.min(speed, 6) * 3.6;
    this.deathBlend = THREE.MathUtils.damp(this.deathBlend, dead ? 1 : 0, dead ? 9 : 30, step);
    const alive = 1 - this.deathBlend;
    // Two approximately equal leg segments fold at the knee while boots stay level.
    const drop = CROUCH_DROP * crouch * alive;
    const squat = Math.acos(1 - drop / .765);
    const stride = Math.sin(this.phase) * this.movement;
    this.legs.forEach((leg, i) => {
      const side = i === 0 ? -1 : 1;
      const swing = -side * stride;
      const lift = Math.max(0, -side * Math.cos(this.phase)) * this.movement;
      const bend = (.29 + lift * .85) * alive * (1 - crouch) + 2 * squat + lift * .18 * crouch;
      leg.rotation.x = swing * forward * (.54 - .28 * crouch) + bend * .5 - side * .095 * (1 - this.movement);
      leg.rotation.z = side * .066 + swing * strafe * .47;
      this.knees[i].rotation.x = -bend;
      this.ankles[i].rotation.x = bend - leg.rotation.x - lift * .35;
      this.ankles[i].rotation.z = -leg.rotation.z;
    });
    this.body.position.y = -.009 - drop + Math.abs(stride) * .018;
    this.body.rotation.set(this.deathBlend * Math.PI * .5, 0, this.deathBlend * .04);
    this.body.position.y += this.deathBlend * .35;
    const aim = THREE.MathUtils.clamp(pitch, -.8, .8) * alive;
    const flinch = Math.sin(Math.PI * this.hit / .16) * alive;
    this.upper.rotation.set(aim * .49 - .045 * alive + flinch * .11, -.068 * stride, -.08 * strafe * this.movement + .08 * flinch);
    this.head.rotation.x = aim * .51 + .044 - .12 * flinch;
    this.upper.position.y = 1.02 + Math.sin(this.age * 2.1) * .003 * (1 - this.movement);
    this.recoil = THREE.MathUtils.damp(this.recoil, 0, 20, step);
    this.raise = THREE.MathUtils.damp(this.raise, dead ? 0 : 1 - sprint, 16, step);
    this.reload = THREE.MathUtils.damp(this.reload, !dead && reloading ? 1 : 0, 10, step);
    this.recoilPivot.position.set(0, .127 * this.raise - .045 * this.reload, this.recoil - .036 * alive);
    this.recoilPivot.rotation.set(
      aim * .51 + .045 * alive + this.recoil * 1.8 - (1 - this.raise) * .48 * alive - this.deathBlend * 1.56,
      sprint * .49 + .24 * this.reload, this.reload * .46 + .04 * stride,
    );
    this.flash = Math.max(0, this.flash - step);
    this.hit = Math.max(0, this.hit - step);
    this.muzzle.visible = !dead && this.flash > 0;
    this.armor.emissive.setHex(this.hit > 0 ? 0x7c4124 : 0);
    this.visor.emissiveIntensity = dead ? 0 : .18;
    this.grips[0].set(.10, .17, -.51).lerp(this.direction.set(.09, .065, -.33), this.reload);
    this.grips[1].set(.10, .2, -.254);
    this.grips.forEach(grip => grip.applyQuaternion(this.recoilPivot.quaternion).add(this.recoilPivot.position));
    for (let i = 0; i < 2; i++) {
      this.elbow.copy(ELBOWS[i]);
      this.elbow.y += .075 * this.raise + .03 * stride;
      this.elbow.z -= i === 0 ? .125 : .065;
      this.connect(this.arms[i], SHOULDERS[i], this.elbow);
      this.connect(this.forearms[i], this.elbow, this.grips[i]);
      this.hands[i].position.copy(this.grips[i]);
    }
  }

  dispose(): void {
    this.disposed = true;
    disposeCharacterObject(this.root);
  }

  // Merge rigid details per joint and material. The arms still move independently.
  private batchGear(parent: THREE.Group): void {
    const batches = new Map<THREE.Material, THREE.Mesh[]>();
    for (const mesh of parent.children) {
      if (!(mesh instanceof THREE.Mesh) || this.hands.includes(mesh) || this.arms.includes(mesh) || this.forearms.includes(mesh)) continue;
      if (!(mesh.geometry instanceof RoundedBoxGeometry)) continue;
      if (!batches.has(mesh.material)) batches.set(mesh.material, []);
      batches.get(mesh.material)!.push(mesh);
    }
    for (const [material, meshes] of batches) {
      if (meshes.length < 2) continue;
      const geometry = mergeGeometries(meshes.map(mesh => {
        mesh.updateMatrix();
        return mesh.geometry.applyMatrix4(mesh.matrix);
      }));
      const merged = new THREE.Mesh(geometry, material);
      merged.castShadow = merged.receiveShadow = true;
      parent.add(merged);
      for (const mesh of meshes) { parent.remove(mesh); mesh.geometry.dispose(); }
    }
  }

  private box(parent: THREE.Object3D, size: number[], position: number[], material: THREE.Material, radius = .025): THREE.Mesh {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(size[0], size[1], size[2], 2, Math.min(radius, Math.min(...size) / 2)), material);
    mesh.position.set(position[0], position[1], position[2]);
    mesh.castShadow = true; mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  private limb(parent: THREE.Group, radius: number, material: THREE.Material): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius * .8, radius, 1, 8), material);
    mesh.castShadow = true; mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  private connect(mesh: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3): void {
    mesh.position.copy(from).add(to).multiplyScalar(.5);
    this.direction.subVectors(to, from);
    mesh.scale.y = this.direction.length();
    mesh.quaternion.setFromUnitVectors(this.up, this.direction.normalize());
  }
}

export function disposeCharacterObject(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  root.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return;
    geometries.add(child.geometry);
    for (const material of Array.isArray(child.material) ? child.material : [child.material]) materials.add(material);
    if (child instanceof THREE.SkinnedMesh) child.skeleton.dispose();
  });
  geometries.forEach(geometry => geometry.dispose());
  materials.forEach(material => material.dispose());
}

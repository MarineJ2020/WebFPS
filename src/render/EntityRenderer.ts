import { CROUCH_DROP } from "../core/entities/Player";
import * as THREE from "three";
import type { AICharacter } from "../core/entities/AICharacter";
import type { Vec3 } from "../core/entities/Entity";
import { getWeaponConfig } from "../data/weapons/weaponTypes";
import type { LanPickupSnapshot, LocalTeam } from "../net/LanProtocol";
import { loadModelInstance } from "./GLTFModelCache";
import { CharacterModel, type CharacterFaction } from "./CharacterModel";

export interface RenderableNetworkCharacter {
  id: string;
  name: string;
  team: LocalTeam;
  position: Vec3;
  yaw: number;
  pitch?: number;
  dead: boolean;
  weaponConfigId: string;
  reloading?: boolean;
  sprint?: number;
  crouch?: number;
}

interface CharacterVisual {
  model: CharacterModel;
  previous: Vec3;
  weaponId: string;
  label?: THREE.Sprite;
  name?: string;
}

/** Shared articulated visuals for local bots and remote players. */
export class EntityRenderer {
  private readonly scene: THREE.Scene;
  private readonly characters = new Map<string, CharacterVisual>();
  private readonly pickupMeshesById = new Map<string, THREE.Mesh>();

  constructor(scene: THREE.Scene) { this.scene = scene; }

  sync(bots: readonly AICharacter[], dt = 1 / 60): void {
    this.prune(new Set(bots.map(bot => bot.id)));
    for (const bot of bots) {
      this.syncCharacter(bot.id, bot.position, bot.yaw, bot.pitch, bot.isDead, bot.currentWeapon.configId, "hostile", dt, bot.currentWeapon.reloadTimer > 0);
    }
  }

  syncNetwork(characters: readonly RenderableNetworkCharacter[], dt = 1 / 60): void {
    this.prune(new Set(characters.map(character => character.id)));
    for (const character of characters) {
      const visual = this.syncCharacter(character.id, character.position, character.yaw, character.pitch ?? 0, character.dead, character.weaponConfigId, character.team, dt, character.reloading, character.sprint, character.crouch);
      if (visual.name !== character.name) {
        if (visual.label) { this.scene.remove(visual.label); disposeSprite(visual.label); }
        visual.label = createNameLabel(character.name);
        visual.name = character.name;
        this.scene.add(visual.label);
      }
      if (visual.label) {
        visual.label.visible = !character.dead;
        visual.label.position.set(character.position.x, character.position.y + 2.05 - CROUCH_DROP * (character.crouch ?? 0), character.position.z);
      }
    }
  }

  fire(id: string): void { this.characters.get(id)?.model.fire(); }
  impact(id: string): void { this.characters.get(id)?.model.impact(); }

  private syncCharacter(id: string, position: Vec3, yaw: number, pitch: number, dead: boolean, weaponId: string, faction: CharacterFaction, dt: number, reloading = false, sprint = 0, crouch = 0): CharacterVisual {
    let visual = this.characters.get(id);
    if (visual && visual.weaponId !== weaponId) { this.remove(id, visual); visual = undefined; }
    if (!visual) {
      const model = new CharacterModel(faction);
      visual = { model, previous: { ...position }, weaponId };
      this.characters.set(id, visual);
      this.scene.add(model.root);
      const url = getWeaponConfig(weaponId).thirdPersonModelUrl;
      if (url) {
        // The rig owns late arrivals too: disposed rigs immediately release them.
        void loadModelInstance(url).then(({ scene }) => model.setWeapon(scene)).catch(() => {
          // The built-in rifle remains visible if an asset fails to load.
        });
      }
    }
    const dx = position.x - visual.previous.x;
    const dz = position.z - visual.previous.z;
    const distance = Math.hypot(dx, dz);
    const speed = distance > 2 ? 0 : distance / Math.max(dt, .001);
    const strafe = distance > .0001 ? (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / distance : 0;
    const forward = distance > .0001 ? -(dx * Math.sin(yaw) + dz * Math.cos(yaw)) / distance : 1;
    visual.model.setFaction(faction);
    visual.model.root.position.set(position.x, position.y, position.z);
    visual.model.root.rotation.y = yaw;
    visual.model.update(dt, speed, pitch, dead, strafe, forward, reloading, sprint, crouch);
    visual.previous.x = position.x; visual.previous.y = position.y; visual.previous.z = position.z;
    return visual;
  }

  private remove(id: string, visual: CharacterVisual): void {
    this.scene.remove(visual.model.root);
    visual.model.dispose();
    if (visual.label) { this.scene.remove(visual.label); disposeSprite(visual.label); }
    this.characters.delete(id);
  }

  private prune(active: Set<string>): void {
    for (const [id, visual] of this.characters) if (!active.has(id)) this.remove(id, visual);
  }

  syncPickups(pickups: readonly LanPickupSnapshot[]): void {
    const activeIds = new Set(pickups.map(pickup => pickup.id));
    for (const [id, mesh] of this.pickupMeshesById) {
      if (activeIds.has(id)) continue;
      this.scene.remove(mesh);
      disposeObject3D(mesh);
      this.pickupMeshesById.delete(id);
    }
    for (const pickup of pickups) {
      let mesh = this.pickupMeshesById.get(pickup.id);
      if (!mesh) {
        mesh = createPickupMesh(pickup.kind);
        this.scene.add(mesh);
        this.pickupMeshesById.set(pickup.id, mesh);
      }
      mesh.position.set(pickup.position.x, pickup.position.y + .35, pickup.position.z);
      mesh.rotation.y += .035;
    }
  }

  clear(): void {
    for (const [id, visual] of this.characters) this.remove(id, visual);
    for (const mesh of this.pickupMeshesById.values()) { this.scene.remove(mesh); disposeObject3D(mesh); }
    this.pickupMeshesById.clear();
  }
}

function createPickupMesh(kind: LanPickupSnapshot["kind"]): THREE.Mesh {
  const geometry = kind === "ammo_box"
    ? new THREE.BoxGeometry(0.55, 0.28, 0.35)
    : new THREE.IcosahedronGeometry(0.28, 1);
  const material = new THREE.MeshStandardMaterial({
    color: kind === "ammo_box" ? 0xffd166 : 0x62f28f,
    emissive: kind === "ammo_box" ? 0x4a3300 : 0x063f1b,
  });
  return new THREE.Mesh(geometry, material);
}

function disposeSprite(sprite: THREE.Sprite): void {
  const material = sprite.material;
  material.map?.dispose();
  material.dispose();
}

function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      const material = child.material;
      if (Array.isArray(material)) material.forEach((m) => m.dispose());
      else material.dispose();
    }
  });
}

function createNameLabel(name: string): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#ffffff";
  ctx.font = "28px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(name, canvas.width / 2, canvas.height / 2);
  const texture = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.scale.set(1.5, 0.375, 1);
  return sprite;
}

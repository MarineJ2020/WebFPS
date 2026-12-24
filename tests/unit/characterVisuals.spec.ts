import { describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { CharacterModel } from "../../src/render/CharacterModel";
import { cloneModelResources } from "../../src/render/GLTFModelCache";
import { ViewmodelSway } from "../../src/render/ViewmodelSway";

describe("character visuals", () => {
  it("keeps feet at floor level and the silhouette near the character height", () => {
    const model = new CharacterModel("hostile");
    const bounds = new THREE.Box3().setFromObject(model.root);
    expect(bounds.min.y).toBeGreaterThan(-.02);
    expect(bounds.max.y).toBeGreaterThan(1.65);
    expect(bounds.max.y).toBeLessThan(1.85);
    model.dispose();
  });

  it("settles a downed body above the ground and restores the standing pose", () => {
    const model = new CharacterModel("A");
    for (let i = 0; i < 180; i++) model.update(1 / 60, 0, .5, true);
    const down = new THREE.Box3().setFromObject(model.root);
    expect(down.min.y).toBeGreaterThan(-.03);
    expect(down.max.y).toBeLessThan(1);
    for (let i = 0; i < 90; i++) model.update(1 / 60, 0, 0, false);
    expect(new THREE.Box3().setFromObject(model.root).max.y).toBeGreaterThan(1.65);
    model.dispose();
  });

  it("releases a weapon that finishes loading after its character was removed", () => {
    const model = new CharacterModel("B");
    model.dispose();
    const weapon = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    const geometryDispose = vi.spyOn(mesh.geometry, "dispose");
    const materialDispose = vi.spyOn(mesh.material, "dispose");
    weapon.add(mesh);
    model.setWeapon(weapon);
    expect(geometryDispose).toHaveBeenCalledOnce();
    expect(materialDispose).toHaveBeenCalledOnce();
    expect(weapon.parent).toBeNull();
  });

  it("isolates cloned geometry/materials while sharing immutable textures", () => {
    const source = new THREE.Group();
    const material = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), material);
    source.add(mesh);
    const first = cloneModelResources(source).children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    const second = cloneModelResources(source).children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    first.material.color.set(0xff0000);
    expect(second.material.color.getHex()).toBe(0xffffff);
    expect(first.geometry).not.toBe(second.geometry);
    expect(first.geometry).not.toBe(mesh.geometry);
    expect(first.material.map).toBe(second.material.map);
    expect(first.material.map).toBe(material.map);
  });

  it("keeps first-person sway bounded after a long frame and settles after movement", () => {
    const sway = new ViewmodelSway();
    for (let i = 0; i < 120; i++) sway.update(1 / 60, .01, .01, true, 0, 5);
    sway.update(1 / 60, 0, 0, false, 6, 5);
    const delayed = sway.update(5, 0, 0, true, 0, 5);
    expect(Math.abs(delayed.bob)).toBeLessThan(.3);
    let resting = delayed;
    for (let i = 0; i < 300; i++) resting = sway.update(1 / 60, 0, 0, true, 0, 0);
    expect(Math.abs(resting.lateral)).toBeLessThan(.0001);
    expect(Math.abs(resting.roll)).toBeLessThan(.0001);
    expect(Math.abs(resting.bob)).toBeLessThan(.002);
  });
});

import { readFile } from "node:fs/promises";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, expect, it, vi } from "vitest";
import { ASSAULT_RIFLE_01 } from "../../src/data/weapons/weaponTypes";
import { PlayerViewmodel } from "../../src/render/PlayerViewmodel";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("keeps the actual animated rifle centered after fire, reload, idle and re-equipping", async () => {
  vi.stubGlobal("self", globalThis);
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("createImageBitmap", async () => ({ width: 1, height: 1 }));
  vi.stubGlobal("Audio", class { async play() {} });
  const bytes = await readFile("public" + ASSAULT_RIFLE_01.firstPersonModelUrl);
  const asset = await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer, "");
  vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(asset);
  const scene = new THREE.Scene();
  const rifle = new PlayerViewmodel(scene);
  await rifle.setWeapon(ASSAULT_RIFLE_01);
  const sight = scene.getObjectByName("Reflex")!;
  const tick = (frames: number, aim = 1) => {
    for (let i=0; i<frames; i++) rifle.update(1/60, 0, 0, true, 0, 0, aim);
  };
  const centered = () => {
    const point = sight.getWorldPosition(new THREE.Vector3());
    expect(Math.abs(point.x)).toBeLessThan(.001);
    expect(Math.abs(point.y)).toBeLessThan(.001);
    expect(point.z).toBeLessThan(-.25);
    const muzzle = rifle.getMuzzleWorldPosition(new THREE.Vector3());
    expect(muzzle.z).toBeLessThan(point.z - .3);
    expect(Math.abs(muzzle.x)).toBeLessThan(.003);
  };
  tick(60);
  centered();
  for (let i=0; i<5; i++) { rifle.playFireEffect(false); tick(6); }
  tick(45);
  centered();
  rifle.playReloadEffect(false);
  tick(150, 0);
  tick(60);
  centered();
  rifle.playReloadEffect(true, .55);
  tick(45, 0);
  tick(60);
  centered();
  tick(720, 0);
  tick(60);
  centered();
  rifle.reset();
  tick(60);
  centered();
  rifle.dispose();
  expect(scene.children).toHaveLength(0);
});

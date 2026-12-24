import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { CharacterModel } from "./CharacterModel";
import { loadModelInstance } from "./GLTFModelCache";

/** Development-only art review. Open /?characters to compare silhouettes and poses. */
export function showCharacterPreview(container: HTMLElement): void {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x111a1e);
  scene.fog = new THREE.Fog(0x111a1e, 10, 25);
  const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, .1, 50);
  camera.position.set(3.5, 2.4, -7.8);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  container.append(renderer.domElement);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, .95, 0);
  controls.minDistance = 2;
  controls.maxDistance = 12;
  controls.maxPolarAngle = Math.PI * .48;
  controls.enableDamping = true;
  scene.add(new THREE.HemisphereLight(0xe0eeff, 0x373b32, 2));
  const key = new THREE.DirectionalLight(0xffebcd, 4);
  key.position.set(-3, 5, -4);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.normalBias = .02;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x8cd2ff, 3);
  rim.position.set(2, 3, 3);
  scene.add(rim);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(100, 100), new THREE.MeshStandardMaterial({ color: 0x202c30, roughness: .9 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const grid = new THREE.GridHelper(20, 40, 0x536366, 0x2a393d);
  grid.position.y = .002;
  scene.add(grid);
  const models = (["A", "hostile", "B"] as const).map((faction, i) => {
    const model = new CharacterModel(faction);
    model.root.position.x = (i - 1) * 1.65;
    scene.add(model.root);
    void loadModelInstance("/3D/weapon/AutoRifle/W_AutoRifle.glb").then(({ scene }) => model.setWeapon(scene));
    return model;
  });
  const panel = document.createElement("div");
  panel.style.cssText = "position:absolute;inset:24px 24px auto;color:#eaf2e8;font:13px system-ui;pointer-events:none";
  panel.innerHTML = '<div style="letter-spacing:.2em;color:#c9e89d;font-size:10px">WEBFPS / CHARACTER LAB</div><h1 style="font-size:28px;margin:10px 0">Operator visual study</h1><p>Team A · Hostile · Team B — drag to orbit, scroll to inspect</p>';
  const actions = document.createElement("div");
  actions.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;margin-top:18px;pointer-events:auto";
  let walking = false;
  let dead = false;
  let aim = false;
  const button = (label: string, action: () => void) => {
    const element = document.createElement("button");
    element.className = "ui-button";
    element.textContent = label;
    element.onclick = action;
    actions.append(element);
    return element;
  };
  const walk = button("Walk", () => { walking = !walking; walk.setAttribute("aria-pressed", String(walking)); });
  const aimButton = button("Aim up", () => { aim = !aim; aimButton.setAttribute("aria-pressed", String(aim)); });
  button("Fire", () => models.forEach(model => model.fire()));
  button("Hit reaction", () => models.forEach(model => model.impact()));
  const death = button("Down / respawn", () => { dead = !dead; death.setAttribute("aria-pressed", String(dead)); });
  button("Play game", () => { location.href = location.pathname; });
  panel.append(actions);
  container.append(panel);
  let previous = performance.now();
  renderer.setAnimationLoop(now => {
    const dt = Math.min((now - previous) / 1000, .05);
    previous = now;
    models.forEach(model => model.update(dt, walking ? 3.2 : 0, aim ? .5 : 0, dead));
    controls.update();
    renderer.render(scene, camera);
  });
  window.addEventListener("resize", () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });
}

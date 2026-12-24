import * as THREE from "three";
import { loadSkybox } from "./Skybox";
import { MAX_RENDER_PIXEL_RATIO } from "../config/constants";

export class SceneManager {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly viewmodelScene: THREE.Scene;
  readonly viewmodelCamera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  private reportFrame?: () => void;
  private readonly viewmodelEnvironmentQuaternion = new THREE.Quaternion();
  private readonly viewmodelEnvironmentEuler = new THREE.Euler(0, 0, 0, "YXZ");

  constructor(container: HTMLElement) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x87ceeb);

    this.camera = new THREE.PerspectiveCamera(
      75,
      window.innerWidth / window.innerHeight,
      0.1,
      1000,
    );
    this.camera.position.set(0, 1.7, 5);
    this.scene.add(this.camera);

    this.viewmodelScene = new THREE.Scene();
    this.viewmodelCamera = new THREE.PerspectiveCamera(
      58,
      window.innerWidth / window.innerHeight,
      0.01,
      10,
    );
    this.viewmodelScene.add(this.viewmodelCamera);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.autoClear = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setPixelRatio(renderPixelRatio());
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    container.appendChild(this.renderer.domElement);
    if (import.meta.env.DEV && new URLSearchParams(location.search).has("perf")) {
      this.reportFrame = frameMeter(container, this.renderer);
    }

    this.addLights();
    this.addViewmodelLights();
    loadSkybox(this.scene, this.renderer, [this.scene, this.viewmodelScene]);

    window.addEventListener("resize", this.onResize);
  }

  private addViewmodelLights(): void {
    this.viewmodelScene.add(new THREE.HemisphereLight(0xe6efff, 0x55534a, .85));
    const key = new THREE.DirectionalLight(0xfff1de, 2);
    key.position.set(1, 2, 2);
    this.viewmodelScene.add(key);
    const rim = new THREE.DirectionalLight(0xb4d7ff, .8);
    rim.position.set(-2, 1, -1);
    this.viewmodelScene.add(rim);
  }

  private addLights(): void {
    const hemi = new THREE.HemisphereLight(0xffffff, 0x5f6d7a, 1.7);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff4df, 2.2);
    sun.position.set(12, 20, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -30;
    sun.shadow.camera.right = 30;
    sun.shadow.camera.top = 30;
    sun.shadow.camera.bottom = -30;
    sun.shadow.camera.near = .5;
    sun.shadow.camera.far = 100;
    sun.shadow.normalBias = .025;
    sun.shadow.bias = -.0001;
    sun.target.position.set(0, 0, 18);
    this.scene.add(sun.target);
    this.scene.add(sun);
  }

  private onResize = (): void => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.viewmodelCamera.aspect = this.camera.aspect;
    this.viewmodelCamera.updateProjectionMatrix();
    this.renderer.setPixelRatio(renderPixelRatio());
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  };

  render(): void {
    if (this.reportFrame) this.renderer.info.reset();
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    this.renderer.clearDepth();
    this.syncViewmodelEnvironmentRotation();
    this.renderer.render(this.viewmodelScene, this.viewmodelCamera);
    this.reportFrame?.();
  }

  private syncViewmodelEnvironmentRotation(): void {
    this.viewmodelEnvironmentQuaternion.copy(this.camera.quaternion).invert();
    this.viewmodelEnvironmentEuler.setFromQuaternion(this.viewmodelEnvironmentQuaternion, "YXZ");
    this.viewmodelScene.environmentRotation.copy(this.viewmodelEnvironmentEuler);
  }

  dispose(): void {
    window.removeEventListener("resize", this.onResize);
    this.renderer.domElement.parentElement?.querySelector(".dev-perf")?.remove();
    this.renderer.dispose();
  }
}

/** Count both passes, including shadows. Frame intervals include browser scheduling. */
function frameMeter(container: HTMLElement, renderer: THREE.WebGLRenderer): () => void {
  const label = document.createElement("output");
  label.className = "dev-perf";
  label.style.cssText = "position:absolute;top:10px;left:10px;z-index:99;background:#071418dc;color:#d3f792;padding:7px;font:12px monospace;white-space:pre;pointer-events:none";
  container.appendChild(label);
  renderer.info.autoReset = false;
  const samples: number[] = [];
  let last = performance.now(), start = last;
  return () => {
    const now = performance.now();
    samples.push(now - last);
    last = now;
    if (now - start < 1500) return;
    samples.sort((a, b) => a - b);
    const fps = Math.round(1000 * samples.length / (now - start));
    const p95 = samples[Math.ceil(.95 * samples.length) - 1];
    const { memory, render } = renderer.info;
    const { width, height } = renderer.domElement;
    label.textContent = [
      `${width} × ${height}   ${fps} FPS   p95 ${p95.toFixed(1)} ms`,
      `${render.calls} draws   ${render.triangles} triangles`,
      `${memory.geometries} geometries   ${memory.textures} textures`,
    ].join("\n");
    samples.length = 0;
    start = now;
  };
}

function renderPixelRatio(): number {
  return Math.min(window.devicePixelRatio || 1, MAX_RENDER_PIXEL_RATIO);
}

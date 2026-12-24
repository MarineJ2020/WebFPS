import * as THREE from "three";

/** Additive tapered jets and a short light pulse, attached to the barrel. */
export class MuzzleFlash {
  readonly object = new THREE.Group();
  private readonly light = new THREE.PointLight(0xffb261, 0, 1.25);
  private readonly flare: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private timer = 0;

  constructor() {
    const points: number[] = [], colors: number[] = [];
    for (let i = 0; i < 11; i++) {
      const a = i * 2 * Math.PI / 11;
      const r = i % 2 ? .046 : .078;
      const x = Math.cos(a), y = Math.sin(a);
      points.push(-y*.021,x*.021,0, y*.021,-x*.021,0, x*r,y*r,-.085 - (i%3)*.036);
      colors.push(1.6,.51,.10, 1.6,.51,.10, 0,0,0);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(points,3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors,3));
    this.flare = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      vertexColors: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false,
      blending: THREE.AdditiveBlending, transparent: true,
    }));
    this.object.add(this.flare, this.light);
    this.flare.visible = false;
  }

  trigger(): void {
    this.timer = .052;
    this.flare.rotation.z = Math.random() * Math.PI * 2;
    this.flare.scale.setScalar(.75 + Math.random() * .55);
    this.flare.visible = true;
  }

  clear(): void {
    this.timer = this.light.intensity = 0;
    this.flare.visible = false;
  }

  update(dt: number): void {
    if (!this.flare.visible) return;
    this.timer = Math.max(0, this.timer - Math.min(dt,.033));
    const strength = this.timer / .052;
    this.flare.material.opacity = strength;
    this.flare.visible = this.timer > 0;
    this.light.intensity = strength * strength * 2.1;
  }
}

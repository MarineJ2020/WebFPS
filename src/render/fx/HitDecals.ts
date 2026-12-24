import * as THREE from "three";
import type { Vec3 } from "../../core/entities/Entity";

const MAX_DECALS = 64;
const OUT = new THREE.Vector3(0, 0, 1);

// Ragged dark bore, chipped rim and a translucent halo of concrete dust.
function impactMap(): THREE.DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = x - size / 2, dy = y - size / 2;
    const a = Math.atan2(dy, dx);
    const grit = Math.random();
    const r = Math.hypot(dx, dy) / (size / 2) + .055 * Math.sin(7*a) + .036 * Math.cos(15*a) + .09 * grit;
    const shade = r < .33 ? 8 + grit * 9 : r < .54 ? 58 + dy * 2 + grit * 55 : 90;
    const opacity = r < .36 ? 1 : r < .54 ? .88 : Math.max(0, .95 - r) * grit;
    data.set([shade, shade, shade * .93, 255 * opacity], (x + y * size) * 4);
  }
  const map = new THREE.DataTexture(data, size, size);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export class HitDecals {
  private readonly marks = new THREE.InstancedMesh(new THREE.PlaneGeometry(.088, .088),
    new THREE.MeshBasicMaterial({
      map: impactMap(), transparent: true, depthWrite: false, polygonOffset: true,
      polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    }), MAX_DECALS);
  private readonly transform = new THREE.Object3D();
  private readonly normal = new THREE.Vector3();
  private next = 0;

  constructor(scene: THREE.Scene) {
    this.marks.frustumCulled = false;
    this.clear();
    scene.add(this.marks);
  }

  spawn(point: Vec3, normal: Vec3): void {
    this.normal.copy(normal).normalize();
    const t = this.transform;
    t.position.copy(point).addScaledVector(this.normal, .001);
    t.quaternion.setFromUnitVectors(OUT, this.normal);
    t.rotateZ(Math.random() * Math.PI * 2);
    t.scale.setScalar(.8 + Math.random() * .35);
    t.updateMatrix();
    this.marks.setMatrixAt(this.next++ % MAX_DECALS, t.matrix);
    this.marks.count = Math.min(this.next, MAX_DECALS);
    this.marks.visible = true;
    this.marks.instanceMatrix.needsUpdate = true;
  }

  clear(): void {
    this.marks.visible = false;
    this.next = this.marks.count = 0;
  }

  dispose(): void {
    this.marks.removeFromParent();
    this.marks.material.map?.dispose();
    this.marks.material.dispose();
    this.marks.geometry.dispose();
    this.marks.dispose();
  }
}

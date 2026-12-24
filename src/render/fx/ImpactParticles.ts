import * as THREE from "three";
import type { Vec3 } from "../../core/entities/Entity";

const MAX_PARTICLES = 140;
const UP = new THREE.Vector3(0, 1, 0);

export class ImpactParticles {
  private readonly mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1),
    new THREE.MeshBasicMaterial({ toneMapped: false }), MAX_PARTICLES);
  private readonly particles = Array.from({ length: MAX_PARTICLES }, () => ({
    position: new THREE.Vector3(), velocity: new THREE.Vector3(), color: new THREE.Color(),
    life: 0, duration: 0, size: 0, stretch: 1,
  }));
  private readonly transform = new THREE.Object3D();
  private readonly axis = new THREE.Vector3();
  private next = 0;

  constructor(scene: THREE.Scene) {
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.clear();
    scene.add(this.mesh);
  }

  spawnBlood(point: Vec3): void {
    this.burst(point, UP, "character");
  }

  spawnWall(point: Vec3, normal: Vec3 = UP, surface: "metal" | "concrete" = "concrete"): void {
    this.burst(point, normal, surface);
  }

  private burst(point: Vec3, normal: Vec3, kind: "character" | "metal" | "concrete"): void {
    const blood = kind === "character";
    for (let i = 0; i < 10; i++) {
      const p = this.particles[this.next++ % MAX_PARTICLES];
      const spark = kind === "metal" && i < 7;
      p.position.copy(point).addScaledVector(normal, .015);
      p.velocity.randomDirection().multiplyScalar(blood ? 1.65 : spark ? 2.8 : .85);
      p.velocity.addScaledVector(normal, (spark ? 3.2 : .92) * (.6 + Math.random()));
      p.color.setHex(blood ? 0x991622 : spark ? 0xffcd72 : i % 2 ? 0x877c67 : 0xd6ccb8);
      p.size = (spark ? .003 : blood ? .019 : .009) * (.55 + Math.random());
      p.stretch = spark ? 11 : 1.45;
      p.life = p.duration = (spark ? .18 : .34) * (.7 + .6 * Math.random());
    }
    this.mesh.visible = true;
  }

  update(dt: number): void {
    if (!this.mesh.visible) return;
    const t = this.transform;
    let count = 0;
    for (const p of this.particles) {
      if (p.life <= 0 || (p.life -= dt) <= 0) continue;
      p.position.addScaledVector(p.velocity, dt);
      p.position.y -= 4.9 * dt * dt;
      p.velocity.y -= 9.8 * dt;
      t.position.copy(p.position);
      const radius = p.size * p.life / p.duration;
      t.scale.set(radius, radius * p.stretch, radius);
      t.quaternion.setFromUnitVectors(UP, this.axis.copy(p.velocity).normalize());
      t.updateMatrix();
      this.mesh.setMatrixAt(count, t.matrix);
      this.mesh.setColorAt(count++, p.color);
    }
    this.mesh.count = count;
    this.mesh.visible = count > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  clear(): void {
    for (const p of this.particles) p.life = 0;
    this.mesh.visible = false;
    this.mesh.count = 0;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}

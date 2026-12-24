import * as THREE from "three";

/** Short-lived casings move in view space after leaving the animated receiver. */
export class Brass {
  readonly root = new THREE.Group();
  private readonly cases: { mesh: THREE.Mesh; velocity: THREE.Vector3; life: number }[] = [];
  private index = 0;

  constructor() {
    const geometry = new THREE.LatheGeometry([
      [0,0], [.006,0], [.006,.002], [.005,.002], [.005,.004], [.006,.004],
      [.0055,.028], [.004,.031], [.004,.035], [.003,.035], [.003,.024], [0,.024],
    ].map(([x,y]) => new THREE.Vector2(x, y - .017)), 12);
    const material = new THREE.MeshStandardMaterial({ color: 0xd6a452, roughness: .26, metalness: .76 });
    for (let i = 0; i < 6; i++) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.visible = false;
      this.root.add(mesh);
      this.cases.push({ mesh, velocity: new THREE.Vector3(), life: 0 });
    }
  }

  eject(receiver: THREE.Group): void {
    const casing = this.cases[this.index++ % this.cases.length];
    receiver.localToWorld(casing.mesh.position.set(.033, .098, -.106));
    casing.velocity.set(1.25 + Math.random() * .65, .72 + Math.random() * .6, .42);
    casing.mesh.rotation.set(1.5, .1, Math.random());
    casing.mesh.visible = true;
    casing.life = .36;
  }

  update(dt: number): void {
    for (const casing of this.cases) {
      if (!casing.mesh.visible) continue;
      casing.life -= dt;
      casing.mesh.visible = casing.life > 0;
      casing.velocity.y -= dt * 9.8;
      casing.mesh.position.addScaledVector(casing.velocity, dt);
      casing.mesh.rotation.x += dt * 25;
      casing.mesh.rotation.z += dt * 19;
    }
  }

  clear(): void { for (const casing of this.cases) casing.mesh.visible = false; }
}

import * as THREE from "three";

// One cloud of softly feathered particles in the first-person pass.
export class MuzzleSmoke {
  private readonly puffs = Array.from({ length: 12 }, () => ({
    position: new THREE.Vector3(), drift: new THREE.Vector3(), life: 0,
  }));
  private readonly geometry = new THREE.BufferGeometry();
  private readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly positions = new THREE.BufferAttribute(new Float32Array(36), 3);
  private readonly life = new THREE.BufferAttribute(new Float32Array(12), 1);
  private next = 0;

  constructor(scene: THREE.Scene) {
    this.geometry.setAttribute("position", this.positions);
    this.geometry.setAttribute("life", this.life);
    this.points = new THREE.Points(this.geometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { height: { value: 720 } },
      vertexShader: `
        attribute float life;
        uniform float height;
        varying float alpha;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position,1.);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = height * (.028 + .14 * (1. - life)) / max(.3, -mv.z);
          alpha = life * .19;
        }`,
      fragmentShader: `
        varying float alpha;
        void main(){
          vec2 uv = gl_PointCoord - .5;
          float d = length(uv) + .036 * sin(uv.x * 19.) * cos(uv.y * 17.);
          gl_FragColor = vec4(.62,.65,.65,alpha * (1. - smoothstep(.05,.5,d)));
        }`,
    }));
    this.points.frustumCulled = this.points.visible = false;
    this.points.onBeforeRender = renderer => {
      this.points.material.uniforms.height.value = renderer.domElement.height;
    };
    scene.add(this.points);
  }

  emit(muzzle: THREE.Object3D): void {
    for (let i = 0; i < 2; i++) {
      const puff = this.puffs[this.next++ % this.puffs.length];
      muzzle.getWorldPosition(puff.position);
      puff.drift.set((Math.random() - .5) * .22, .18 + .12 * Math.random(), -.32 - i * .38);
      puff.life = 1;
    }
    this.points.visible = true;
  }

  update(dt: number): void {
    if (!this.points.visible) return;
    let count = 0;
    for (const p of this.puffs) {
      if (p.life <= 0 || (p.life -= dt / .38) <= 0) continue;
      p.position.addScaledVector(p.drift, dt);
      this.positions.setXYZ(count, p.position.x, p.position.y, p.position.z);
      this.life.setX(count++, p.life);
    }
    this.geometry.setDrawRange(0, count);
    this.points.visible = count > 0;
    this.positions.needsUpdate = this.life.needsUpdate = true;
  }

  clear(): void {
    this.points.visible = false;
    for (const puff of this.puffs) puff.life = 0;
  }

  dispose(): void {
    this.points.removeFromParent();
    this.geometry.dispose();
    this.points.material.dispose();
  }
}

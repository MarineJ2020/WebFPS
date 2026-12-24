import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export const SIGHT_HEIGHT = .193;

// All dimensions in metres, relative to the animated receiver, forward along -Z.
export function buildReflexSight(): THREE.Group {
  const sight = new THREE.Group();
  sight.name = "Reflex";
  sight.position.set(0, SIGHT_HEIGHT, -.115);
  const alloy = new THREE.MeshStandardMaterial({ color: 0x30383b, metalness: .65, roughness: .39 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x101518, roughness: .72 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x737879, metalness: .85, roughness: .28 });
  const parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  function add(mat: THREE.Material, geometry: THREE.BufferGeometry, x: number, y: number, z: number) {
    if (!parts.has(mat)) parts.set(mat, []);
    parts.get(mat)!.push((geometry.index ? geometry.toNonIndexed() : geometry).translate(x, y, z));
  }
  function block(mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) {
    add(mat, new RoundedBoxGeometry(w, h, d, 1, .0014), x, y, z);
  }
  function outline(w: number, h: number) {
    return [[-w, -h + .007], [-w, h - .014], [-w + .014, h], [w - .014, h],
      [w, h - .014], [w, -h + .007], [w - .007, -h], [-w + .007, -h]].map(([x,y]) => new THREE.Vector2(x,y));
  }
  function hood(w: number, h: number, rim: number, d: number, z: number, mat: THREE.Material) {
    const shape = new THREE.Shape(outline(w,h));
    shape.holes.push(new THREE.Path(outline(w-rim, h-rim).reverse()));
    add(mat, new THREE.ExtrudeGeometry(shape, { depth: d, bevelThickness: .0008,
      bevelSize: .0008, bevelSegments: 2 }), 0, 0, z);
  }
  hood(.053, .044, .006, .038, -.018, alloy);
  hood(.047, .038, .002, .013, -.004, rubber);
  hood(.052, .043, .002, .002, .020, rubber);
  block(alloy, .096, .022, .098, 0, -.049, .012);
  block(rubber, .081, .009, .102, 0, -.064, .012);
  block(alloy, .053, .015, .196, 0, -.073, -.005);
  for (let i = 0; i < 13; i++) block(rubber, .056, .005, .009, 0, -.065, -.096 + i * .015);
  for (const side of [-1, 1]) {
    block(alloy, .013, .032, .082, side * .045, -.048, .009);
    for (const z of [-.018,.036]) {
      add(steel, new THREE.CylinderGeometry(.006,.006,.005,8).rotateZ(Math.PI/2), side*.053, -.049, z);
      add(rubber, new THREE.CylinderGeometry(.003,.003,.006,6).rotateZ(Math.PI/2), side*.053, -.049, z);
    }
    add(steel, new THREE.CylinderGeometry(.004,.004,.003,14).rotateX(Math.PI/2), side*.035, -.049, .061);
    block(rubber, .005, .0012, .001, side*.035, -.049, .063);
    block(rubber, .017, .012, .005, side*.011, -.049, .062);
    block(steel, .008, .0015, .001, side*.011, -.049, .065);
  }
  block(steel, .0015, .008, .001, .011, -.049, .065);
  block(new THREE.MeshBasicMaterial({color:0x9ee6ac}), .004, .002, .001, .024, -.049, .062);
  for (const [mat, geometries] of parts) {
    sight.add(new THREE.Mesh(mergeGeometries(geometries), mat));
    geometries.forEach(g => g.dispose());
  }
  const glass = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(outline(.046, .037))),
    new THREE.MeshBasicMaterial({ color: 0x4aacbb, transparent: true, opacity: .105, depthWrite: false }));
  sight.add(glass);
  return sight;
}

export function buildReticle(): THREE.Group {
  const group = new THREE.Group();
  const red = new THREE.MeshBasicMaterial({ color: 0xff3216, toneMapped: false, depthWrite: false });
  const glow = red.clone();
  glow.transparent = true;
  glow.opacity = .22;
  group.add(new THREE.Mesh(new THREE.CircleGeometry(.0022, 24), red));
  group.add(new THREE.Mesh(new THREE.CircleGeometry(.005, 24), glow));
  for (let i = 0; i < 4; i++) {
    group.add(new THREE.Mesh(new THREE.RingGeometry(.018,.0195,18,1,i * Math.PI/2 + .32, Math.PI/2 - .64), red));
  }
  group.position.z = -1;
  group.visible = false;
  return group;
}

import * as THREE from "three";
import type { MapVolume, VolumeKind } from "../data/maps/MapDefinition";

// One repeatable surface per material for the built-in training range.
export class RangeSurfaces {
  private readonly maps = new Map<VolumeKind, THREE.CanvasTexture>();

  apply(mesh: THREE.Mesh, volume: MapVolume): void {
    if (!(mesh.material instanceof THREE.MeshStandardMaterial)) return;
    const kind = volume.kind;
    let texture = this.maps.get(kind);
    if (!texture) {
      texture = paintSurface(kind);
      this.maps.set(kind, texture);
    }
    mesh.material.color.set(0xffffff);
    mesh.material.map = texture;
    mesh.material.bumpMap = texture;
    mesh.material.bumpScale = kind === "cover" ? .012 : .006;
    mesh.material.roughness = kind === "cover" ? .55 : .88;
    mesh.material.metalness = kind === "ramp" || kind === "cover" ? .32 : 0;
    mesh.material.envMapIntensity = .55;
    // Project in metres so long walls and narrow returns share a texel density.
    const { uv, position, normal } = mesh.geometry.attributes;
    const half = volume.halfExtents;
    for (let i = 0; i < uv.count; i++) {
      const top = Math.abs(normal.getY(i)) > .5;
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      const u = normal.getX(i) ? -z * normal.getX(i) : x * (normal.getZ(i) || 1);
      const v = top ? -z : y;
      const tile = kind === "ramp" ? 1 : 4;
      if (kind === "cover") continue;
      uv.setXY(i, u / tile + .5, kind === "wall" && !top ? (v + half.y) / 4 : v / tile + .5);
    }
    uv.needsUpdate = true;
  }

  dispose(): void {
    for (const map of this.maps.values()) map.dispose();
    this.maps.clear();
  }
}

function paintSurface(kind: VolumeKind): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  const fill = (c: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  let seed = 712;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const panel = (x: number, y: number, w: number, h: number) => {
    fill("#0006",x,y,w,2);
    fill("#0006",x,y,2,h);
    fill("#fff3",x+2,y+2,w-2,1);
    fill("#fff3",x+2,y+2,1,h-2);
  };
  if (kind === "wall") {
    fill("#999992",0,0,512,512);
    fill("#42555c",0,340,512,172);
    fill("#b47234",0,320,512,13);
    fill("#dad2b9",0,335,512,5);
    fill("#343d41",0,482,512,30);
    fill("#293137",0,0,512,13);
    for (let x = 0; x < 512; x += 256) {
      for (let y = 0; y < 512; y += 256) {
        panel(x,y,256,256);
        for (const dx of [25,231]) for (const dy of [32,224]) {
          fill("#ffffff44",x+dx,y+dy+1,5,5);
          fill("#0008",x+dx,y+dy,5,5);
        }
      }
    }
    for (let i=0; i<350; i++) fill("#20160808",random()*512,0,random()*5,random()*300);
    const gradient = ctx.createLinearGradient(0,350,0,512);
    gradient.addColorStop(0,"#1110");
    gradient.addColorStop(1,"#080c10a0");
    ctx.fillStyle = gradient;
    ctx.fillRect(0,350,512,162);
  } else if (kind === "floor") {
    fill("#777672",0,0,512,512);
    for (let x = 0; x < 512; x += 256) for (let y = 0; y < 512; y += 256) panel(x,y,256,256);
    for (let i=0;i<950;i++) fill("#201c1522",random()*512,random()*512,random()*9,random()*2);
    for (const x of [112,368]) for (let y=0;y<512;y+=128) fill("#d7bb7277",x,y,6,65);
  } else if (kind === "cover") {
    fill("#232b2c",0,0,512,512);
    fill("#6b725b",9,12,494,488);
    fill("#363c35",32,62,448,389);
    for (let x=43;x<460;x+=62) {
      fill("#545e4a",x,74,53,365);
      fill("#89907a",x,74,4,365);
    }
    for (const x of [68,413]) {
      fill("#242c29",x,0,30,512);
      fill("#576054",x+2,0,5,512);
      fill("#95937a",x-3,47,36,40);
      fill("#282f2a",x+3,52,24,27);
    }
    fill("#272d2b",147,180,215,110);
    ctx.font = "bold 56px monospace";
    ctx.fillStyle = "#d4cdb2";
    ctx.fillText("R-04",185,254);
    for (let x=146;x<357;x+=32) fill("#cf8d37",x,312,20,14);
  } else {
    fill("#414b50",0,0,512,512);
    for (let y=0;y<512;y+=32) {
      fill("#141c21",0,y,512,5);
      fill("#869090",0,y+5,512,3);
    }
  }
  const pixels = ctx.getImageData(0,0,512,512);
  for (let i=0;i<pixels.data.length;i+=4) {
    const n = (random()+random()-1)*24;
    for (let j=0;j<3;j++) pixels.data[i+j] += n;
  }
  ctx.putImageData(pixels,0,0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

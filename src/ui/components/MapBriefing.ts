import { Quaternion, Vector3 } from "three";
import type { MapDefinition } from "../../data/maps/MapDefinition";

const NS = "http://www.w3.org/2000/svg";

/** An inexpensive isometric briefing drawn from the actual level geometry. */
export function createMapBriefing(map: MapDefinition): SVGSVGElement {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Isometric arena preview. Green marker: player spawn. Orange markers: bot spawns.");
  const project = (v: Vector3) => ({ x: (v.x - v.z) * 0.866, y: (v.x + v.z) * 0.5 - v.y });
  const points: { x: number; y: number }[] = [];
  const faces: { points: { x: number; y: number }[]; depth: number; fill: string }[] = [];
  for (const volume of map.volumes) {
    const rotation = volume.rotation ? new Quaternion(volume.rotation.x, volume.rotation.y, volume.rotation.z, volume.rotation.w) : new Quaternion();
    const vertices = [-1, 1].flatMap(x => [-1, 1].flatMap(y => [-1, 1].map(z =>
      new Vector3(x * volume.halfExtents.x, y * volume.halfExtents.y, z * volume.halfExtents.z)
        .applyQuaternion(rotation).add(new Vector3(volume.position.x, volume.position.y, volume.position.z)),
    )));
    const color = volume.kind === "cover" ? ["#998058", "#756044", "#c4a473"]
      : volume.kind === "ramp" ? ["#597c75", "#3c5d58", "#8eb3a0"]
      : volume.kind === "floor" ? ["#303e40", "#263234", "#4b5b5b"] : ["#71817f", "#4c605e", "#a4b4a8"];
    [[4, 5, 7, 6], [1, 3, 7, 5], [2, 6, 7, 3]].forEach((indices, index) => {
      const face = indices.map(i => project(vertices[i]));
      points.push(...face);
      faces.push({ points: face, depth: indices.reduce((sum, i) => sum + vertices[i].x + vertices[i].z + vertices[i].y * 0.1, 0) / 4, fill: color[index] });
    });
  }
  faces.sort((a, b) => a.depth - b.depth);
  for (const face of faces) {
    const polygon = document.createElementNS(NS, "polygon");
    polygon.setAttribute("points", face.points.map(p => `${p.x},${p.y}`).join(" "));
    polygon.setAttribute("fill", face.fill);
    polygon.setAttribute("stroke", "#132628");
    polygon.setAttribute("stroke-width", "0.08");
    svg.appendChild(polygon);
  }
  for (const [index, spawn] of [map.spawnPoints.player, ...map.spawnPoints.ai.map(s => s.position)].entries()) {
    const p = project(new Vector3(spawn.x, spawn.y + 1, spawn.z));
    points.push(p);
    const marker = document.createElementNS(NS, "circle");
    marker.setAttribute("cx", String(p.x));
    marker.setAttribute("cy", String(p.y));
    marker.setAttribute("r", "0.45");
    marker.setAttribute("fill", index === 0 ? "#d3f792" : "#f2ae75");
    marker.setAttribute("stroke", "#172b29");
    marker.setAttribute("stroke-width", "0.18");
    svg.appendChild(marker);
  }
  const minX = Math.min(...points.map(p => p.x), 0) - 3;
  const minY = Math.min(...points.map(p => p.y), 0) - 3;
  svg.setAttribute("viewBox", `${minX} ${minY} ${Math.max(...points.map(p => p.x), 1) - minX + 3} ${Math.max(...points.map(p => p.y), 1) - minY + 3}`);
  return svg;
}

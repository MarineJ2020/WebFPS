import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone as cloneSkeleton } from "three/addons/utils/SkeletonUtils.js";

export interface LoadedModel {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

const loader = new GLTFLoader();
const cache = new Map<string, Promise<LoadedModel>>();

function loadBase(url: string): Promise<LoadedModel> {
  let pending = cache.get(url);
  if (!pending) {
    pending = loader.loadAsync(url).then((gltf) => ({ scene: gltf.scene, animations: gltf.animations })).catch(error => {
      cache.delete(url);
      throw error;
    });
    cache.set(url, pending);
  }
  return pending;
}

/**
 * Loads (and caches) a GLTF model, returning an independent clone safe to add to the render
 * tree - regular Object3D.clone() doesn't correctly duplicate skinned-mesh bone bindings, so
 * this uses SkeletonUtils. Animation clips are stateless data and are shared, not cloned.
 */
export async function loadModelInstance(url: string): Promise<LoadedModel> {
  const base = await loadBase(url);
  return { scene: cloneModelResources(base.scene), animations: base.animations };
}

/** Geometry and materials are instance-owned; immutable texture data remains cache-owned. */
export function cloneModelResources(source: THREE.Group): THREE.Group {
  const scene = cloneSkeleton(source) as THREE.Group;
  const geometries = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
  const materials = new Map<THREE.Material, THREE.Material>();
  const cloneMaterial = (material: THREE.Material) => {
    let clone = materials.get(material);
    if (!clone) { clone = material.clone(); materials.set(material, clone); }
    return clone;
  };
  scene.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return;
    const geometry: THREE.BufferGeometry = geometries.get(child.geometry) ?? child.geometry.clone();
    geometries.set(child.geometry, geometry);
    child.geometry = geometry;
    child.material = Array.isArray(child.material) ? child.material.map(cloneMaterial) : cloneMaterial(child.material);
  });
  return scene;
}

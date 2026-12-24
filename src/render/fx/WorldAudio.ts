import * as THREE from "three";
import type { Vec3 } from "../../core/entities/Entity";
import type { IHitscanQuery } from "../../core/physics/raycast/IHitscanQuery";
import { SAMPLE_RATE, SOUND_LENGTHS, synthesize, type CombatSound } from "./CombatSounds";
import { flybyPoint, Footsteps } from "./MovementAudio";
import { ReloadCues, RIFLE_CLIPS } from "./WeaponSounds";

type Sound = CombatSound | keyof typeof RIFLE_CLIPS;
const MAX_VOICES = 32;
const DOWN = { x: 0, y: -1, z: 0 };
const UP = { x: 0, y: 1, z: 0 };
const ACROSS = [{ x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }];

export class WorldAudio {
  readonly reload = new ReloadCues();
  private readonly listener = new THREE.AudioListener();
  private readonly context = this.listener.context;
  private readonly buffers = new Map<Sound, AudioBuffer>();
  private readonly voices = new Set<AudioBufferSourceNode>();
  private readonly steps = new Footsteps();
  private readonly camera: THREE.Camera;
  private readonly map: IHitscanQuery;
  private wind?: AudioBufferSourceNode;
  private active = false;
  private volume = 1;
  private prepared = false;

  constructor(camera: THREE.Camera, map: IHitscanQuery) {
    this.camera = camera;
    this.map = map;
    camera.add(this.listener);
    window.addEventListener("pointerdown", this.unlock);
    window.addEventListener("keydown", this.unlock);
  }

  private unlock = (): void => {
    if (this.context.state === "suspended") void this.context.resume().catch(() => {});
  };

  prepare(): void {
    if (this.prepared) return;
    this.prepared = true;
    const loader = new THREE.AudioLoader();
    for (const key of Object.keys(RIFLE_CLIPS) as (keyof typeof RIFLE_CLIPS)[]) {
      void loader.loadAsync("/Sound/Gun/AutoRifle/" + RIFLE_CLIPS[key])
        .then(buffer => this.buffers.set(key, buffer))
        .catch(() => console.warn("Rifle sound unavailable", key));
    }
    for (const key of Object.keys(SOUND_LENGTHS) as CombatSound[]) {
      const samples = synthesize(key);
      const buffer = this.context.createBuffer(1, samples.length, SAMPLE_RATE);
      buffer.copyToChannel(samples, 0);
      this.buffers.set(key, buffer);
    }
  }

  setVolume(volume: number): void {
    this.volume = Number.isFinite(volume) ? THREE.MathUtils.clamp(volume, 0, 1) : 1;
    this.listener.gain.gain.value = this.volume;
    if (!this.volume) this.stopVoices();
  }

  setActive(active: boolean): void {
    this.active = active;
    if (!active) {
      this.stopVoices();
      this.steps.clear();
    }
  }

  playShot(origin: Vec3, local: boolean): void {
    if (!this.active || !this.volume) return;
    const position = local ? undefined : origin;
    const pitch = .955 + Math.random() * .09;
    const enclosed = !!this.map.castRay(origin, UP, 7) || ACROSS.some(axis =>
      this.map.castRay(origin, axis, 2.8) && this.map.castRay(origin, { x: -axis.x, y: 0, z: -axis.z }, 2.8));
    this.play("shoot", local ? .54 : .43, pitch, position);
    this.play(enclosed ? "room" : "open", enclosed ? .48 : .33, pitch, position);
  }

  flyby(from: Vec3, to: Vec3): void {
    const near = flybyPoint(from, to, this.camera.position);
    if (near) this.play("crack", .43, .94 + Math.random() * .15, near);
  }

  playImpact(position: Vec3, kind: "concrete" | "metal" | "character"): void {
    this.play(kind, kind === "character" ? .47 : .34, .86 + Math.random() * .28, position);
  }

  move(id: string, position: Vec3, dt: number, grounded: boolean, dead: boolean, sprint = 0, crouch = 0): void {
    if (!this.active || !this.volume) return;
    this.steps.sample(id, position, dt, grounded, dead, sprint, crouch, (pos, gain, left, landing) => {
      if (this.camera.position.distanceToSquared(pos) > 32 * 32) return;
      const floor = this.map.castRay({ ...pos, y: pos.y + .2 }, DOWN, .65);
      const pitch = (landing ? .74 : left ? .95 : 1.02) + Math.random() * .07;
      this.play(floor?.surface === "metal" ? "tread" : "step", gain * .34, pitch, pos, 2.4);
      this.play("gear", gain * .064, pitch, pos, 1.9);
    });
  }

  update(dt: number): void {
    this.steps.endFrame();
    if (!this.active) return;
    this.reload.advance(dt, this.mechanical);
    if (!this.wind) this.wind = this.play("wind", .038, 1);
  }

  private mechanical = (sound: keyof typeof RIFLE_CLIPS): void => { this.play(sound, .48, 1); };

  private play(sound: Sound, volume: number, rate: number, position?: Vec3, refDistance = 4): AudioBufferSourceNode | undefined {
    const buffer = this.buffers.get(sound);
    if (!this.active || !this.volume || !buffer || this.context.state !== "running") return;
    if (position && this.camera.position.distanceToSquared(position) > 65 * 65) return;
    if (this.voices.size >= MAX_VOICES) {
      const oldest = this.voices.values().next().value!;
      oldest.stop();
      this.voices.delete(oldest);
    }
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const gain = this.context.createGain();
    gain.gain.value = volume;
    gain.connect(this.listener.getInput());
    const pan = position && this.context.createPanner();
    if (pan && position) {
      pan.refDistance = refDistance;
      pan.rolloffFactor = 1.35;
      pan.positionX.value = position.x;
      pan.positionY.value = position.y;
      pan.positionZ.value = position.z;
      source.connect(pan).connect(gain);
    } else source.connect(gain);
    source.loop = sound === "wind";
    if (!source.loop) this.voices.add(source);
    source.onended = () => {
      this.voices.delete(source);
      source.disconnect();
      pan?.disconnect();
      gain.disconnect();
    };
    source.start();
    return source;
  }

  private stopVoices(): void {
    for (const source of this.voices) source.stop();
    this.voices.clear();
    this.wind?.stop();
    this.wind = undefined;
  }

  reset(): void {
    this.stopVoices();
    this.steps.clear();
    this.reload.clear();
  }

  dispose(): void {
    this.reset();
    window.removeEventListener("pointerdown", this.unlock);
    window.removeEventListener("keydown", this.unlock);
    this.listener.removeFromParent();
    this.listener.gain.disconnect();
  }
}

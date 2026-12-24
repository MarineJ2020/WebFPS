import * as THREE from "three";
import { SceneManager } from "./SceneManager";
import { MapSceneController } from "./MapRenderer";
import { EntityRenderer } from "./EntityRenderer";
import { PlayerViewmodel } from "./PlayerViewmodel";
import { HitDecals } from "./fx/HitDecals";
import { ImpactParticles } from "./fx/ImpactParticles";
import { Tracer } from "./fx/Tracer";
import { TracerCoordinator } from "./fx/TracerCoordinator";
import { WorldAudio } from "./fx/WorldAudio";
import { BotDebugVisualizer } from "./debug/BotDebugVisualizer";
import { ThreeHitscanQuery } from "../core/physics/raycast/ThreeHitscanQuery";
import { applyPlayerToCamera } from "./CameraRig";
import { getWeaponConfig } from "../data/weapons/weaponTypes";
import type { MapDefinition } from "../data/maps/MapDefinition";
import type { SimulationWorld } from "../core/simulation/SimulationWorld";
import type { LanCharacterSnapshot, LanMatchSnapshot, LanShotEvent } from "../net/LanProtocol";
import type { Vec3 } from "../core/entities/Entity";
import { eyeHeight } from "../core/entities/Player";

export class RenderWorld {
  readonly sceneManager: SceneManager;
  readonly hitscan = new ThreeHitscanQuery();
  private readonly mapScene: MapSceneController;
  private readonly entityRenderer: EntityRenderer;
  private readonly viewmodel: PlayerViewmodel;
  private readonly hitDecals: HitDecals;
  private readonly impactParticles: ImpactParticles;
  private readonly tracer: Tracer;
  private readonly worldAudio: WorldAudio;
  private readonly botDebug: BotDebugVisualizer;
  private tracerCoordinator: TracerCoordinator | null = null;
  private eventUnsubscribers: Array<() => void> = [];
  private readonly direction = new THREE.Vector3();
  private cameraRoll = 0;
  private baseFov = 75;
  private wasDead = false;
  private lastReloadTimer = 0;
  private speedSampleTime = 0;
  private sampledSpeed = 0;
  private lastPlayerPosition: THREE.Vector3 | null = null;

  constructor(container: HTMLElement) {
    this.sceneManager = new SceneManager(container);
    this.mapScene = new MapSceneController(this.sceneManager.scene);
    this.entityRenderer = new EntityRenderer(this.sceneManager.scene);
    this.viewmodel = new PlayerViewmodel(this.sceneManager.viewmodelScene);
    this.hitDecals = new HitDecals(this.sceneManager.scene);
    this.impactParticles = new ImpactParticles(this.sceneManager.scene);
    this.tracer = new Tracer(this.sceneManager.scene);
    this.worldAudio = new WorldAudio(this.camera, this.hitscan);
    this.botDebug = new BotDebugVisualizer(this.sceneManager.scene);
  }

  get domElement(): HTMLElement {
    return this.sceneManager.renderer.domElement;
  }

  get camera(): THREE.PerspectiveCamera {
    return this.sceneManager.camera;
  }

  loadMap(map: MapDefinition): void {
    const meshes = this.mapScene.load(map);
    this.hitscan.setTargets(meshes);
    this.entityRenderer.clear();
  }

  getMapMeshes(): THREE.Mesh[] {
    return this.mapScene.getHitscanTargets();
  }

  async bindSimulation(simulation: SimulationWorld): Promise<void> {
    this.clearSimulationBindings();
    this.worldAudio.prepare();
    await this.viewmodel.setWeapon(getWeaponConfig(simulation.player.currentWeapon.configId));

    this.tracerCoordinator = new TracerCoordinator(simulation.events, this.tracer, event =>
      event.entityId === simulation.player.id ? this.muzzlePosition() : null,
      (id, from, to) => { if (id !== simulation.player.id) this.worldAudio.flyby(from, to); });

    this.eventUnsubscribers = [
      simulation.events.on("weaponFired", (event) => {
        this.worldAudio.playShot(event.origin, event.entityId === simulation.player.id);
        if (event.entityId === simulation.player.id) {
          const isLastRound = simulation.player.currentWeapon.ammoInMag === 0;
          this.viewmodel.playFireEffect(isLastRound);
          return;
        }
        this.entityRenderer.fire(event.entityId);
      }),
      simulation.events.on("weaponHit", (hit) => {
        if (!hit.hitEntityId) {
          this.wallImpact(hit.point, hit.normal, hit.surface);
        } else {
          this.entityRenderer.impact(hit.hitEntityId);
          this.impactParticles.spawnBlood(hit.point);
          this.worldAudio.playImpact(hit.point, "character");
        }
      }),
    ];
  }

  async bindNetworkWeapon(configId: string): Promise<void> {
    this.clearSimulationBindings();
    this.worldAudio.prepare();
    await this.viewmodel.setWeapon(getWeaponConfig(configId));
  }

  update(
    dt: number,
    simulation: SimulationWorld,
    yawDelta: number,
    pitchDelta: number,
    pendingYaw = 0,
    pendingPitch = 0,
  ): void {
    const player = simulation.player;
    applyPlayerToCamera(this.camera, player, pendingYaw, pendingPitch);
    this.updateLife(player.health <= 0);
    const weapon = player.currentWeapon;

    this.updateReload(weapon);

    this.viewmodel.update(dt, yawDelta, pitchDelta, player.grounded, player.verticalVelocity,
      this.playerSpeed(player.position, dt), player.aim, player.sprint, player.strafe, this.clearance(), player.crouch);
    this.motion(dt, player.aim, player.sprint, player.strafe);
    this.tracer.update(dt);
    this.impactParticles.update(dt);
    const bots = simulation.aiCharacters;
    this.worldAudio.move(player.id, player.position, dt,
      player.grounded, player.health <= 0, player.sprint, player.crouch);
    for (const bot of bots) this.worldAudio.move(bot.id, bot.position, dt, bot.grounded, bot.isDead);
    this.worldAudio.update(dt);
    this.entityRenderer.sync(bots, dt);
    this.botDebug.sync(bots);
  }

  updateNetwork(
    dt: number,
    localPlayer: LanCharacterSnapshot,
    snapshot: LanMatchSnapshot,
    yawDelta: number,
    pitchDelta: number,
  ): void {
    this.updateLife(localPlayer.dead);
    const weapon = localPlayer.weapon;
    this.updateReload(weapon);

    this.sceneManager.camera.position.set(
      localPlayer.position.x,
      localPlayer.position.y + eyeHeight(localPlayer.crouch),
      localPlayer.position.z,
    );
    this.sceneManager.camera.rotation.set(localPlayer.pitch, localPlayer.yaw, 0, "YXZ");

    this.viewmodel.update(dt, yawDelta, pitchDelta, localPlayer.grounded ?? true, localPlayer.verticalVelocity ?? 0,
      this.playerSpeed(localPlayer.position, dt), localPlayer.aim, localPlayer.sprint, localPlayer.strafe, this.clearance(), localPlayer.crouch);
    this.motion(dt, localPlayer.aim, localPlayer.sprint, localPlayer.strafe);
    this.networkSteps(localPlayer, dt);
    for (const remote of snapshot.players) if (remote.id !== localPlayer.id) this.networkSteps(remote, dt);
    for (const bot of snapshot.bots) this.networkSteps(bot, dt);
    this.entityRenderer.syncNetwork([
      ...snapshot.players
        .filter((player) => player.id !== localPlayer.id)
        .map((player) => ({
          id: player.id,
          name: player.name,
          team: player.team,
          position: player.position,
          yaw: player.yaw,
          pitch: player.pitch,
          dead: player.dead,
          weaponConfigId: player.weapon.configId,
          reloading: player.weapon.reloadTimer > 0, sprint: player.sprint, crouch: player.crouch,
        })),
      ...snapshot.bots.map((bot) => ({
        id: bot.id,
        name: bot.name,
        team: bot.team,
        position: bot.position,
        yaw: bot.yaw,
        pitch: bot.pitch,
        dead: bot.dead,
          weaponConfigId: bot.weapon.configId,
          reloading: bot.weapon.reloadTimer > 0,
        })),
    ], dt);
    this.entityRenderer.syncPickups(snapshot.pickups);

    this.tracer.update(dt);
    this.impactParticles.update(dt);
    this.worldAudio.update(dt);
  }

  private networkSteps(actor: LanCharacterSnapshot, dt: number): void {
    this.worldAudio.move(actor.id, actor.position, dt, actor.grounded ?? true, actor.dead, actor.sprint, actor.crouch);
  }

  private updateReload(weapon: { reloadTimer: number; ammoInMag: number }): void {
    if (!this.wasDead && weapon.reloadTimer > 0 && this.lastReloadTimer <= 0) {
      const empty = weapon.ammoInMag <= 0;
      const duration = this.viewmodel.playReloadEffect(empty, weapon.reloadTimer);
      this.worldAudio.reload.start(empty, duration, Math.max(0, duration - weapon.reloadTimer));
    }
    if (this.wasDead || weapon.reloadTimer <= 0) this.worldAudio.reload.clear();
    this.lastReloadTimer = weapon.reloadTimer;
    this.viewmodel.setMagazineEmpty(weapon.ammoInMag <= 0 && weapon.reloadTimer <= 0);
  }

  private clearance(): number {
    const hit = this.hitscan.castRay(this.camera.position, this.camera.getWorldDirection(this.direction), 1.12);
    return hit ? 1 - THREE.MathUtils.smoothstep(hit.distance, .41, 1.12) : 0;
  }

  private wallImpact(point: Vec3, normal?: Vec3, surface: "concrete" | "metal" = "concrete"): void {
    if (normal) this.hitDecals.spawn(point, normal);
    this.impactParticles.spawnWall(point, normal, surface);
    this.worldAudio.playImpact(point, surface);
  }

  // Interpolation deliberately drops transient events. Play each shot once on receipt.
  playNetworkShots(localPlayer: LanCharacterSnapshot, shots: readonly LanShotEvent[]): void {
    for (const shot of shots) {
      this.worldAudio.playShot(shot.from, shot.shooterId === localPlayer.id);
      if (shot.shooterId === localPlayer.id) this.viewmodel.playFireEffect(localPlayer.weapon.ammoInMag === 0);
      else { this.entityRenderer.fire(shot.shooterId); this.worldAudio.flyby(shot.from, shot.to); }
      this.tracer.spawn(shot.shooterId === localPlayer.id ? this.muzzlePosition() : shot.from, shot.to);
      if (shot.impactKind === "character") {
        this.impactParticles.spawnBlood(shot.to);
        this.worldAudio.playImpact(shot.to, "character");
      } else if (shot.impactKind === "world") {
        this.wallImpact(shot.to, shot.normal, shot.surface);
      }
    }
  }

  resetPlayerMotion(): void {
    this.lastPlayerPosition = null;
    this.cameraRoll = this.sampledSpeed = this.speedSampleTime = 0;
    this.lastReloadTimer = 0;
    this.worldAudio.reload.clear();
    this.viewmodel.reset();
  }

  private updateLife(dead: boolean): void {
    if (!dead && this.wasDead) this.resetPlayerMotion();
    this.wasDead = dead;
  }

  private muzzlePosition(): THREE.Vector3 {
    const point = this.viewmodel.getMuzzleWorldPosition(new THREE.Vector3());
    const scale = Math.tan(this.camera.fov * Math.PI / 360) / Math.tan(this.sceneManager.viewmodelCamera.fov * Math.PI / 360);
    point.x *= scale;
    point.y *= scale;
    return point.applyQuaternion(this.camera.quaternion).add(this.camera.position);
  }

  private motion(dt: number, aim = 0, sprint = 0, strafe = 0): void {
    this.setZoom(aim, sprint);
    const target = -strafe * .014 * Math.min(1, this.sampledSpeed / 4);
    this.cameraRoll = THREE.MathUtils.damp(this.cameraRoll, target, 11, dt);
    // Roll about the firing axis only. Pitch and yaw remain authoritative.
    this.camera.rotateZ(this.cameraRoll * (1 - aim));
  }

  private setZoom(aim: number, sprint: number): void {
    const eased = aim * aim * (3 - 2 * aim);
    const fov = this.baseFov * (1 - .28 * eased) + sprint * 4;
    if (this.camera.fov !== fov) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  render(): void {
    this.sceneManager.render();
  }

  setAudioActive(active: boolean): void { this.worldAudio.setActive(active); }

  applySettings(settings: { fov: number; masterVolume: number }): void {
    this.worldAudio.setVolume(settings.masterVolume);
    this.baseFov = settings.fov;
    this.setZoom(0, 0);
  }

  clearSimulationBindings(): void {
    this.wasDead = false;
    this.setZoom(0, 0);
    this.resetPlayerMotion();
    this.tracerCoordinator?.dispose();
    this.tracerCoordinator = null;
    for (const unsubscribe of this.eventUnsubscribers) unsubscribe();
    this.eventUnsubscribers = [];
    this.entityRenderer.clear();
    this.impactParticles.clear();
    this.hitDecals.clear();
    this.tracer.clear();
    this.worldAudio.reset();
  }

  dispose(): void {
    this.clearSimulationBindings();
    this.botDebug.dispose();
    this.mapScene.clear();
    this.entityRenderer.clear();
    this.viewmodel.dispose();
    this.worldAudio.dispose();
    this.hitDecals.dispose();
    this.impactParticles.dispose();
    this.sceneManager.dispose();
  }

  private playerSpeed(position: { x: number; y: number; z: number }, dt: number): number {
    const distance = this.lastPlayerPosition ? Math.hypot(position.x - this.lastPlayerPosition.x, position.z - this.lastPlayerPosition.z) : 0;
    if (!this.lastPlayerPosition) this.lastPlayerPosition = new THREE.Vector3();
    this.lastPlayerPosition.set(position.x, position.y, position.z);
    // A high-refresh display can render several frames between physics ticks.
    this.speedSampleTime += dt;
    if (distance > .0001 || this.speedSampleTime >= .065) {
      this.sampledSpeed = distance > 2 ? 0 : Math.min(7.25, distance / Math.max(this.speedSampleTime, .001));
      this.speedSampleTime = 0;
    }
    return this.sampledSpeed;
  }
}

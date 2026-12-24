import { AICharacter, AI_EYE_HEIGHT } from "../core/entities/AICharacter";
import { Character } from "../core/entities/Character";
import type { Vec3 } from "../core/entities/Entity";
import { Player, CROUCH_DROP, eyeHeight } from "../core/entities/Player";
import { EventBus } from "../core/EventBus";
import type { HitResult, IHitscanQuery } from "../core/physics/raycast/IHitscanQuery";
import { CharacterAwareHitscanQuery } from "../core/physics/raycast/CharacterAwareHitscanQuery";
import type { HitRegion } from "../core/physics/raycast/HitRegion";
import type { PlayerCommand } from "../core/simulation/commands/PlayerCommand";
import { emptyPlayerCommand } from "../core/simulation/commands/PlayerCommand";
import { MAX_PLAYER_PITCH } from "../config/constants";
import type { MapDefinition, MapVolume } from "../data/maps/MapDefinition";
import { createDefaultSessionDefinition } from "../data/session/GameSessionDefinition";
import { getWeaponConfig, ASSAULT_RIFLE_01, BOT_RIFLE_01 } from "../data/weapons/weaponTypes";
import { DeathmatchGameMode } from "../core/gamemode/DeathmatchGameMode";
import { tickWeapon, updateHandling, effectiveSpread } from "../core/entities/weapons/Handling";
import { createWeapon } from "../core/entities/weapons/Weapon";
import type {
  LanCharacterSnapshot,
  LanKillEvent,
  LanMatchSnapshot,
  LanRoomPlayer,
  LanShotEvent,
  LocalTeam,
} from "./LanProtocol";

const BOT_MOVE_SPEED = 2.6;
const BOT_VIEW_RANGE = 26;
const GRAVITY_Y = -9.81;
const JUMP_SPEED = 6;
const FLOOR_Y = 0.1;
const BOT_REACTION_SECONDS = 0.25;
const CHARACTER_COLLISION_RADIUS = 0.35;
const CHARACTER_COLLISION_HEIGHT = 1.7;

interface PlayerRig {
  player: Player;
  name: string;
  team: LocalTeam;
  spawn: Vec3;
  command: PlayerCommand;
  inputAge?: number;
  dead: boolean;
  respawnAt: number;
}

interface BotRig {
  bot: AICharacter;
  name: string;
  team: LocalTeam;
  spawn: Vec3;
  dead: boolean;
  respawnAt: number;
  reactionTimer: number;
}

export class LanMatchSimulation {
  private readonly roomId: string;
  private readonly events = new EventBus();
  private readonly hitscan: CharacterAwareHitscanQuery;
  private readonly map: MapDefinition;
  private readonly players = new Map<string, PlayerRig>();
  private readonly bots: BotRig[] = [];
  private readonly gameMode: DeathmatchGameMode;
  private readonly pendingShots: LanShotEvent[] = [];
  private readonly pendingKills: LanKillEvent[] = [];

  private readonly rng: () => number;

  constructor(roomId: string, roomPlayers: readonly LanRoomPlayer[], map = createDefaultSessionDefinition().map, rng = Math.random) {
    this.rng = rng;
    this.roomId = roomId;
    this.map = map;
    this.hitscan = new CharacterAwareHitscanQuery(new VolumeHitscanQuery(map.volumes));
    this.gameMode = new DeathmatchGameMode({ now: performanceNowSeconds() });

    const teamSpawnState: Record<LocalTeam, number> = { A: 0, B: 0 };
    for (const player of roomPlayers) {
      const spawn = pickTeamSpawn(map, player.team, teamSpawnState[player.team]++);
      this.players.set(player.id, {
        player: this.createPlayer(player, spawn),
        name: player.name,
        team: player.team,
        spawn,
        command: emptyPlayerCommand(),
        dead: false,
        respawnAt: 0,
      });
    }

    this.bots = map.spawnPoints.ai.map((spawn, index) => ({
      bot: new AICharacter(`bot-${index}`, spawn.position, [createWeapon(getWeaponConfig(BOT_RIFLE_01.id))], spawn.patrolPoints),
      name: `Bot ${index + 1}`,
      team: "B",
      spawn: { ...spawn.position },
      dead: false,
      respawnAt: 0,
      reactionTimer: BOT_REACTION_SECONDS,
    }));

    this.events.on("weaponFired", (event) => {
      this.pendingShots.push({
        shooterId: event.entityId,
        from: event.origin,
        to: {
          x: event.origin.x + event.direction.x * event.range,
          y: event.origin.y + event.direction.y * event.range,
          z: event.origin.z + event.direction.z * event.range,
        },
        impactKind: undefined,
      });
    });

    this.events.on("weaponHit", (hit) => this.applyDamage(hit.shooterId, hit.hitEntityId, hit.damage, hit.point, hit.hitRegion, hit.normal, hit.surface));
  }

  private createPlayer(member: LanRoomPlayer, spawn: Vec3): Player {
    const player = new Player(member.id, spawn, [createWeapon(ASSAULT_RIFLE_01)]);
    player.yaw = member.team === "A" ? this.map.playerYaw ?? 0 : 0;
    return player;
  }

  get respawnSeconds(): number {
    return this.gameMode.respawnSeconds;
  }

  setInput(playerId: string, command: PlayerCommand): void {
    const rig = this.players.get(playerId);
    if (!rig) return;
    const prev = rig.command;
    const pending = rig.inputAge === 0;
    rig.inputAge = 0;
    rig.command = {
      ...command,
      yawDelta: prev.yawDelta + command.yawDelta,
      pitchDelta: prev.pitchDelta + command.pitchDelta,
      jumpRequested: prev.jumpRequested || command.jumpRequested,
      reloadRequested: prev.reloadRequested || command.reloadRequested,
      switchFireModeRequested: prev.switchFireModeRequested || command.switchFireModeRequested,
      fireHeld: (pending && prev.fireHeld) || command.fireHeld,
    };
  }

  addPlayer(player: LanRoomPlayer): void {
    const existing = this.players.get(player.id);
    if (existing) {
      existing.name = player.name;
      existing.team = player.team;
      return;
    }

    const teamIndex = [...this.players.values()].filter((rig) => rig.team === player.team).length;
    const spawn = pickTeamSpawn(this.map, player.team, teamIndex);
    this.players.set(player.id, {
      player: this.createPlayer(player, spawn),
      name: player.name,
      team: player.team,
      spawn,
      command: emptyPlayerCommand(),
      dead: false,
      respawnAt: 0,
    });
  }

  update(dt: number, now: number): void {
    this.gameMode.update(now, [...this.players.keys()]);

    for (const rig of this.players.values()) {
      if (rig.dead) {
        if (now >= rig.respawnAt) this.respawnPlayer(rig);
        continue;
      }
      if (this.gameMode.canMoveAndShoot()) this.updatePlayer(rig, dt);
      else rig.command = emptyPlayerCommand();
      this.gameMode.collectPickups(rig.player, now);
    }

    for (const rig of this.bots) {
      if (rig.dead) {
        if (now >= rig.respawnAt) this.respawnBot(rig);
        continue;
      }
      if (this.gameMode.canMoveAndShoot()) this.updateBot(rig, dt);
    }
  }

  voteRematch(playerId: string): void {
    this.gameMode.voteRematch(playerId);
  }

  resetForRematch(now: number): void {
    this.gameMode.resetForRematch(now);
    for (const rig of this.players.values()) this.respawnPlayer(rig);
    for (const rig of this.bots) this.respawnBot(rig);
  }

  shouldReturnToLobby(now: number): boolean {
    return this.gameMode.shouldReturnToLobby(now);
  }

  snapshot(now: number): LanMatchSnapshot {
    const shots = this.pendingShots.splice(0);
    const kills = this.pendingKills.splice(0);
    const phase = this.gameMode.getPhaseState(now, [...this.players.keys()]);
    return {
      roomId: this.roomId,
      serverTime: now,
      phase: phase.phase,
      phaseRemaining: phase.phaseRemaining,
      scoreLimit: this.gameMode.scoreLimit,
      timeLimit: this.gameMode.timeLimit,
      winner: phase.winner,
      rematchVotes: phase.rematchVotes,
      rematchNeeded: phase.rematchNeeded,
      players: [...this.players.values()].map((rig) => this.snapshotRig(rig, now)),
      bots: this.bots.map((rig) => this.snapshotRig(rig, now)),
      pickups: [...this.gameMode.pickups],
      shots,
      kills,
    };
  }

  private updatePlayer(rig: PlayerRig, dt: number): void {
    const fresh = rig.inputAge === 0;
    rig.inputAge = (rig.inputAge ?? 0) + dt;
    const command = fresh || rig.inputAge <= .18 ? rig.command : emptyPlayerCommand();
    const player = rig.player;
    const canStand = !player.crouch || command.crouchHeld || !this.map.volumes.some(volume =>
      !volume.rotation && volume.position.y - volume.halfExtents.y >= player.position.y &&
      characterOverlapsVolume(player.position, volume, CHARACTER_COLLISION_HEIGHT));
    const speed = updateHandling(player, command, dt, canStand);
    moveCharacter(player, command.moveX, command.moveZ, command.jumpRequested && !player.crouch, dt, speed, this.map.volumes);
    this.updateWeapon(player, dt, command.fireHeld);

    // Keep continuous controls across short packet gaps, never replay delta input.
    rig.command = {
      ...emptyPlayerCommand(), moveX: command.moveX, moveZ: command.moveZ,
      aimHeld: command.aimHeld, crouchHeld: command.crouchHeld, sprintHeld: command.sprintHeld, fireHeld: command.fireHeld,
    };
  }

  private updateBot(rig: BotRig, dt: number): void {
    const target = this.closestAliveEnemy(rig.team, rig.bot.position);
    if (!target) return;

    rig.bot.yaw = yawTowards(rig.bot.position, target.position);
    rig.bot.pitch = pitchTowards({ x: rig.bot.position.x, y: rig.bot.position.y + AI_EYE_HEIGHT, z: rig.bot.position.z }, {
      x: target.position.x,
      y: target.position.y + eyeHeight(target instanceof Player ? target.crouch : 0) * 0.6,
      z: target.position.z,
    });

    const distanceToTarget = distance(rig.bot.position, target.position);
    if (distanceToTarget > 9) {
      // moveCharacter expects local input. The bot already faces its target.
      moveCharacter(rig.bot, 0, 1, false, dt, BOT_MOVE_SPEED, this.map.volumes);
    }

    const canFire = distanceToTarget <= BOT_VIEW_RANGE && this.hasLineOfSight(rig.bot, target);
    if (canFire && rig.reactionTimer > 0) rig.reactionTimer -= dt;
    this.updateWeapon(rig.bot, dt, canFire && rig.reactionTimer <= 0);
  }

  private updateWeapon(character: Character, dt: number, fireHeld: boolean): void {
    tickWeapon(character, dt, fireHeld, this.hitscan,
      () => this.characterHitboxTargets(character.id, this.teamFor(character.id)), this.events, this.rng);
  }

  private applyDamage(shooterId: string, targetId: string | undefined, damage: number, point: Vec3, hitRegion?: HitRegion, normal?: Vec3, surface?: HitResult["surface"]): void {
    if (!targetId) {
      const pending = this.pendingShots.at(-1);
      if (pending && pending.shooterId === shooterId) {
        pending.to = point;
        pending.impactKind = "world";
        pending.normal = normal;
        pending.surface = surface;
      }
      return;
    }

    const target = this.findRig(targetId);
    const shooter = this.findRig(shooterId);
    if (!target || !shooter || target.dead || target.team === shooter.team || !this.gameMode.canDealDamage()) return;

    target.character.health = Math.max(0, target.character.health - damage);
    const pending = this.pendingShots.at(-1);
    if (pending && pending.shooterId === shooterId) {
      pending.to = point;
      pending.impactKind = "character";
      pending.hitRegion = hitRegion;
    }

    if (target.character.health > 0) return;

    target.dead = true;
    const now = performanceNowSeconds();
    target.respawnAt = now + this.gameMode.respawnSeconds;
    if (target.character instanceof AICharacter) target.character.isDead = true;
    this.gameMode.recordKill({
      killerId: shooterId,
      killerName: shooter.name,
      killerTeam: shooter.team,
      victimId: targetId,
      victimName: target.name,
      victimTeam: target.team,
      victimPosition: target.character.position,
      now,
    });

    this.pendingKills.push({
      killerId: shooterId,
      victimId: targetId,
      killerName: shooter.name,
      victimName: target.name,
    });
  }

  private respawnPlayer(rig: PlayerRig): void {
    resetCharacter(rig.player);
    rig.player.resetHandling();
    rig.player.yaw = rig.team === "A" ? this.map.playerYaw ?? 0 : 0;
    rig.command = emptyPlayerCommand();
    rig.player.position = { ...rig.spawn };
    rig.dead = false;
    rig.respawnAt = 0;
  }

  private respawnBot(rig: BotRig): void {
    resetCharacter(rig.bot);
    rig.bot.position = { ...rig.spawn };
    rig.bot.isDead = false;
    rig.dead = false;
    rig.respawnAt = 0;
    rig.reactionTimer = BOT_REACTION_SECONDS;
  }

  private closestAliveEnemy(team: LocalTeam, from: Vec3): Character | null {
    let closest: Character | null = null;
    let closestDistance = Number.POSITIVE_INFINITY;
    for (const rig of this.players.values()) {
      if (rig.team === team || rig.dead) continue;
      const nextDistance = distance(from, rig.player.position);
      if (nextDistance < closestDistance) {
        closest = rig.player;
        closestDistance = nextDistance;
      }
    }
    return closest;
  }

  private hasLineOfSight(bot: AICharacter, target: Character): boolean {
    const origin = { x: bot.position.x, y: bot.position.y + AI_EYE_HEIGHT, z: bot.position.z };
    const targetPoint = { x: target.position.x, y: target.position.y + eyeHeight(target instanceof Player ? target.crouch : 0) * 0.6, z: target.position.z };
    const direction = directionTo(origin, targetPoint);
    const hit = this.hitscan.castRay(origin, direction, distance(origin, targetPoint));
    return !hit || hit.hitEntityId === target.id;
  }

  private characterHitboxTargets(excludeId: string, shooterTeam: LocalTeam | null) {
    const targets: Array<{ entityId: string; position: Vec3; yaw: number; crouch?: number }> = [];
    for (const rig of this.players.values()) {
      if (rig.player.id === excludeId || rig.dead || rig.team === shooterTeam) continue;
      targets.push({ entityId: rig.player.id, position: rig.player.position, yaw: rig.player.yaw, crouch: rig.player.crouch });
    }
    for (const rig of this.bots) {
      if (rig.bot.id === excludeId || rig.dead || rig.team === shooterTeam) continue;
      targets.push({ entityId: rig.bot.id, position: rig.bot.position, yaw: rig.bot.yaw });
    }
    return targets;
  }

  private teamFor(entityId: string): LocalTeam | null {
    const player = this.players.get(entityId);
    if (player) return player.team;
    return this.bots.find((rig) => rig.bot.id === entityId)?.team ?? null;
  }

  private findRig(entityId: string): {
    character: Character;
    name: string;
    team: LocalTeam;
    dead: boolean;
    respawnAt: number;
  } | null {
    const player = this.players.get(entityId);
    if (player) {
      return {
        get character() { return player.player; },
        get name() { return player.name; },
        get team() { return player.team; },
        get dead() { return player.dead; },
        set dead(value) { player.dead = value; },
        get respawnAt() { return player.respawnAt; },
        set respawnAt(value) { player.respawnAt = value; },
      };
    }

    const bot = this.bots.find((rig) => rig.bot.id === entityId);
    if (!bot) return null;
    return {
      get character() { return bot.bot; },
      get name() { return bot.name; },
      get team() { return bot.team; },
      get dead() { return bot.dead; },
      set dead(value) { bot.dead = value; },
      get respawnAt() { return bot.respawnAt; },
      set respawnAt(value) { bot.respawnAt = value; },
    };
  }

  private snapshotRig(rig: PlayerRig | BotRig, now: number): LanCharacterSnapshot {
    const character = "player" in rig ? rig.player : rig.bot;
    const weapon = character.currentWeapon;
    const config = getWeaponConfig(weapon.configId);
    const fireMode = config.fireModes[weapon.currentFireModeIndex];
    const score = this.gameMode.getScore(character.id);
    return {
      id: character.id,
      name: rig.name,
      team: rig.team,
      position: { ...character.position },
      yaw: character.yaw + (character instanceof Player ? character.recoil.yaw : 0),
      pitch: Math.min(MAX_PLAYER_PITCH, character.pitch + (character instanceof Player ? character.recoil.pitch : 0)),
      grounded: character.grounded,
      verticalVelocity: character.verticalVelocity,
      ...(character instanceof Player ? {
        aim: character.aim, crouch: character.crouch, sprint: character.sprint, strafe: character.strafe, spread: effectiveSpread(character),
      } : {}),
      health: character.health,
      maxHealth: character.maxHealth,
      dead: rig.dead,
      respawnRemaining: rig.dead ? Math.max(0, rig.respawnAt - now) : 0,
      kills: score.kills,
      deaths: score.deaths,
      weapon: {
        configId: weapon.configId,
        ammoInMag: weapon.ammoInMag,
        ammoReserve: weapon.ammoReserve,
        reloadTimer: weapon.reloadTimer,
        fireModeKind: fireMode.kind,
      },
      kind: "player" in rig ? "player" : "bot",
    };
  }
}

class VolumeHitscanQuery implements IHitscanQuery {
  private readonly volumes: readonly MapVolume[];

  constructor(volumes: readonly MapVolume[]) {
    this.volumes = volumes;
  }

  castRay(origin: Vec3, direction: Vec3, maxDistance: number): HitResult | null {
    let closest: HitResult | null = null;
    for (const volume of this.volumes) {
      const hit = intersectAabb(origin, direction, volume, maxDistance);
      if (hit && (!closest || hit.distance < closest.distance)) closest = hit;
    }
    return closest;
  }
}

function intersectAabb(origin: Vec3, direction: Vec3, volume: MapVolume, maxDistance: number): HitResult | null {
  if (volume.rotation) return null;
  const min = {
    x: volume.position.x - volume.halfExtents.x,
    y: volume.position.y - volume.halfExtents.y,
    z: volume.position.z - volume.halfExtents.z,
  };
  const max = {
    x: volume.position.x + volume.halfExtents.x,
    y: volume.position.y + volume.halfExtents.y,
    z: volume.position.z + volume.halfExtents.z,
  };

  const normal = { x: 0, y: 0, z: 0 };
  let tMin = 0;
  let tMax = maxDistance;
  for (const axis of ["x", "y", "z"] as const) {
    const component = direction[axis];
    if (Math.abs(component) < 0.00001) {
      if (origin[axis] < min[axis] || origin[axis] > max[axis]) return null;
      continue;
    }
    const inv = 1 / component;
    let near = (min[axis] - origin[axis]) * inv;
    let far = (max[axis] - origin[axis]) * inv;
    if (near > far) [near, far] = [far, near];
    if (near > tMin) {
      tMin = near;
      normal.x = normal.y = normal.z = 0;
      normal[axis] = -Math.sign(component);
    }
    tMax = Math.min(tMax, far);
    if (tMin > tMax) return null;
  }

  return {
    distance: tMin,
    normal,
    surface: volume.kind === "cover" || volume.kind === "ramp" ? "metal" : "concrete",
    point: {
      x: origin.x + direction.x * tMin,
      y: origin.y + direction.y * tMin,
      z: origin.z + direction.z * tMin,
    },
  };
}

function pickTeamSpawn(map: MapDefinition, team: LocalTeam, index: number): Vec3 {
  const points = map.spawnPoints.points?.filter((point) => point.kind === "player" && point.team === team && point.enabled !== false && point.hidden !== true) ?? [];
  const point = points[index % Math.max(1, points.length)];
  if (point) return { ...point.position };

  const offset = team === "A" ? index : index + 4;
  return {
    x: map.spawnPoints.player.x + (offset % 4) * 1.2,
    y: map.spawnPoints.player.y,
    z: map.spawnPoints.player.z + Math.floor(offset / 4) * 1.2,
  };
}

function moveCharacter(
  character: Character,
  moveX: number,
  moveZ: number,
  jumpRequested: boolean,
  dt: number,
  speed: number,
  volumes: readonly MapVolume[],
): void {
  const rawLen = Math.hypot(moveX, moveZ);
  const scale = rawLen > 1 ? 1 / rawLen : 1;
  const nx = moveX * scale;
  const nz = moveZ * scale;
  const sin = Math.sin(character.yaw);
  const cos = Math.cos(character.yaw);
  const worldX = nx * cos - nz * sin;
  const worldZ = -nx * sin - nz * cos;

  if (character.grounded && jumpRequested) {
    character.verticalVelocity = JUMP_SPEED;
    character.grounded = false;
  } else if (!character.grounded) {
    character.verticalVelocity += GRAVITY_Y * dt;
  }

  const start = { ...character.position };
  const next = {
    x: character.position.x + worldX * speed * dt,
    y: character.position.y + character.verticalVelocity * dt,
    z: character.position.z + worldZ * speed * dt,
  };

  if (next.y <= FLOOR_Y) {
    next.y = FLOOR_Y;
    character.verticalVelocity = 0;
    character.grounded = true;
  }

  const height = CHARACTER_COLLISION_HEIGHT - (character instanceof Player ? CROUCH_DROP * character.crouch : 0);
  if (next.y > start.y) {
    for (const volume of volumes) {
      const underside = volume.position.y - volume.halfExtents.y;
      if (start.y + height <= underside && characterOverlapsVolume(next, volume, height)) {
        next.y = underside - height;
        character.verticalVelocity = 0;
      }
    }
  }
  const resolvedX = resolveHorizontalAxis(start, next, "x", volumes, height);
  const resolvedZ = resolveHorizontalAxis({ ...start, x: resolvedX.x }, { ...next, x: resolvedX.x }, "z", volumes, height);
  character.position = resolvedZ;
}

function resolveHorizontalAxis(
  start: Vec3,
  proposed: Vec3,
  axis: "x" | "z",
  volumes: readonly MapVolume[],
  height: number,
): Vec3 {
  const resolved = { ...proposed };
  const delta = proposed[axis] - start[axis];
  if (Math.abs(delta) < 0.00001) return resolved;

  for (const volume of volumes) {
    if (!isSolidCharacterBlocker(volume)) continue;
    if (!characterOverlapsVolume(resolved, volume, height) && !crossesVolumeOnAxis(start, proposed, axis, volume, height)) continue;
    const halfExtent = volume.halfExtents[axis] + CHARACTER_COLLISION_RADIUS;
    resolved[axis] = delta > 0
      ? volume.position[axis] - halfExtent
      : volume.position[axis] + halfExtent;
  }

  return resolved;
}

function crossesVolumeOnAxis(start: Vec3, proposed: Vec3, axis: "x" | "z", volume: MapVolume, height: number): boolean {
  if (volume.rotation || !characterYOverlapsVolume(proposed, volume, height)) return false;
  const otherAxis = axis === "x" ? "z" : "x";
  const otherMin = volume.position[otherAxis] - volume.halfExtents[otherAxis] - CHARACTER_COLLISION_RADIUS;
  const otherMax = volume.position[otherAxis] + volume.halfExtents[otherAxis] + CHARACTER_COLLISION_RADIUS;
  if (proposed[otherAxis] < otherMin || proposed[otherAxis] > otherMax) return false;

  const delta = proposed[axis] - start[axis];
  if (delta > 0) {
    const boundary = volume.position[axis] - volume.halfExtents[axis] - CHARACTER_COLLISION_RADIUS;
    return start[axis] <= boundary && proposed[axis] > boundary;
  }
  if (delta < 0) {
    const boundary = volume.position[axis] + volume.halfExtents[axis] + CHARACTER_COLLISION_RADIUS;
    return start[axis] >= boundary && proposed[axis] < boundary;
  }
  return false;
}

function characterOverlapsVolume(position: Vec3, volume: MapVolume, height: number): boolean {
  if (volume.rotation || !characterYOverlapsVolume(position, volume, height)) return false;
  const closestX = clamp(position.x, volume.position.x - volume.halfExtents.x, volume.position.x + volume.halfExtents.x);
  const closestZ = clamp(position.z, volume.position.z - volume.halfExtents.z, volume.position.z + volume.halfExtents.z);
  return Math.hypot(position.x - closestX, position.z - closestZ) < CHARACTER_COLLISION_RADIUS;
}

function characterYOverlapsVolume(position: Vec3, volume: MapVolume, height: number): boolean {
  const minY = volume.position.y - volume.halfExtents.y;
  const maxY = volume.position.y + volume.halfExtents.y;
  const feetY = position.y;
  const headY = position.y + height;
  return headY > minY && feetY < maxY;
}

function isSolidCharacterBlocker(volume: MapVolume): boolean {
  return volume.kind === "wall" || volume.kind === "cover";
}

function resetCharacter(character: Character): void {
  character.health = character.maxHealth;
  character.verticalVelocity = 0;
  character.grounded = false;
  character.lastFireHeld = false;
  character.pitch = 0;
  for (const weapon of character.weapons) {
    const config = getWeaponConfig(weapon.configId);
    weapon.ammoInMag = config.magazineSize;
    weapon.ammoReserve = config.reserveAmmoMax;
    weapon.currentFireModeIndex = config.defaultFireModeIndex;
    weapon.currentSpread = config.baseSpread;
    weapon.cooldownTimer = 0;
    weapon.reloadTimer = 0;
    weapon.burstState = null;
  }
}

function yawTowards(from: Vec3, to: Vec3): number {
  return Math.atan2(from.x - to.x, from.z - to.z);
}

function pitchTowards(from: Vec3, to: Vec3): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  return clamp(Math.atan2(dy, Math.hypot(dx, dz)), -MAX_PLAYER_PITCH, MAX_PLAYER_PITCH);
}

function directionTo(from: Vec3, to: Vec3): Vec3 {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const length = Math.hypot(dx, dy, dz) || 1;
  return { x: dx / length, y: dy / length, z: dz / length };
}

function distance(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function performanceNowSeconds(): number {
  return performance.now() / 1000;
}

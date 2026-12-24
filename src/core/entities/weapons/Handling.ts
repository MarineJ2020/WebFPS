import { MAX_PLAYER_PITCH } from "../../../config/constants";
import { getWeaponConfig } from "../../../data/weapons/weaponTypes";
import type { EventBus } from "../../EventBus";
import type { CharacterAwareHitscanQuery, CharacterHitboxTarget } from "../../physics/raycast/CharacterAwareHitscanQuery";
import type { PlayerCommand } from "../../simulation/commands/PlayerCommand";
import { AI_EYE_HEIGHT } from "../AICharacter";
import type { Character } from "../Character";
import { Player, eyeHeight } from "../Player";
import { cycleFireMode, startReload, updateFireMode, updateReload } from "./FireModeController";
import { applyRecoilKick, updateRecoilRecovery } from "./RecoilController";
import { resolveShot } from "./ShotResolver";
import { applySpreadPerShot, decaySpread } from "./SpreadController";

function approach(value: number, on: boolean, step: number): number {
  return on ? Math.min(1, value + step) : Math.max(0, value - step);
}

export function lookScale(aim: number): number {
  return 1 - .37 * aim;
}

export function updateHandling(player: Player, command: PlayerCommand, dt: number, canStand = true): number {
  const weapon = player.currentWeapon;
  const config = getWeaponConfig(weapon.configId);
  if (command.switchFireModeRequested) cycleFireMode(weapon, config);
  if (command.reloadRequested) startReload(weapon, config);

  const ready = weapon.reloadTimer <= 0;
  const aiming = ready && command.aimHeld;
  const low = command.crouchHeld || !canStand;
  player.crouch = approach(player.crouch, low, dt / (low ? .18 : .22));
  const running = !low && player.crouch < .1 && ready && command.sprintHeld && command.moveZ > 0 &&
    !aiming && !command.fireHeld && !weapon.burstState;
  player.sprint = approach(player.sprint, running, dt / (running ? .16 : .08));
  player.aim = approach(player.aim, aiming, dt / (aiming ? .17 : .12));
  player.moveAmount = Math.min(1, Math.hypot(command.moveX, command.moveZ));
  player.strafe = command.moveX;
  const sensitivity = lookScale(player.aim);
  player.yaw += command.yawDelta * sensitivity;
  player.pitch = Math.max(-MAX_PLAYER_PITCH, Math.min(MAX_PLAYER_PITCH, player.pitch + command.pitchDelta * sensitivity));
  const uprightSpeed = 5 + 2.25 * player.sprint - 2.35 * player.aim;
  return uprightSpeed + player.crouch * (2.15 - .6 * player.aim - uprightSpeed);
}

export function effectiveSpread(player: Player): number {
  const airborne = !player.grounded && Math.abs(player.verticalVelocity) > 1;
  return (player.currentWeapon.currentSpread + .009 * player.moveAmount * (1 - .55 * player.crouch)) * (1 - .67 * player.aim)
    + (airborne ? .027 : 0) + .016 * player.sprint;
}

// Local and network simulations have different collision worlds but identical weapon rules.
export function tickWeapon(
  character: Character, dt: number, fireHeld: boolean, hitscan: CharacterAwareHitscanQuery,
  targets: () => CharacterHitboxTarget[], events: EventBus, rng: () => number,
): void {
  const weapon = character.currentWeapon;
  const config = getWeaponConfig(weapon.configId);
  const player = character instanceof Player ? character : null;
  updateReload(weapon, config, dt);
  if (!player && !weapon.ammoInMag && !weapon.reloadTimer) startReload(weapon, config);

  const triggerPressedEdge = fireHeld && !character.lastFireHeld;
  character.lastFireHeld = fireHeld;
  const result = updateFireMode(weapon, config, { dt, triggerHeld: fireHeld, triggerPressedEdge });
  if (result.firedShots) {
    const origin = { ...character.position };
    origin.y += player ? eyeHeight(player.crouch) : AI_EYE_HEIGHT;
    hitscan.setCharacters(targets());
    // This round leaves on the current sight line. Its impulse affects the next round.
    resolveShot({
      shooterId: character.id, origin, weapon, config, hitscan, events, rng,
      yaw: character.yaw + (player?.recoil.yaw ?? 0),
      pitch: Math.min(MAX_PLAYER_PITCH, character.pitch + (player?.recoil.pitch ?? 0)),
      spread: player ? effectiveSpread(player) : weapon.currentSpread,
    });
    // Perception shares this query. Don't let the previous shot's targets
    // obstruct the next bot's view of itself or of the player.
    hitscan.setCharacters([]);
    if (player) {
      const strength = 1 - .32 * player.aim;
      applyRecoilKick(player.recoil, config.recoil, rng, strength);
    }
    applySpreadPerShot(weapon, config);
  } else if (!fireHeld || weapon.reloadTimer > 0 || !weapon.ammoInMag) {
    decaySpread(weapon, config, dt);
  }
  if (player) {
    const sustained = fireHeld && config.fireModes[weapon.currentFireModeIndex].kind === "auto" &&
      weapon.ammoInMag > 0 && weapon.reloadTimer <= 0;
    updateRecoilRecovery(player.recoil, config.recoil, dt, sustained || !!weapon.burstState || !!result.firedShots);
  }
}

import { BLOCKOUT_MAP_01 } from "../maps/blockoutMap01";
import type { MapDefinition } from "../maps/MapDefinition";
import { getManifestSession } from "../manifests/AssetManifest";
import type { SoloMatchRules } from "../../core/gamemode/SoloMatch";

export interface CharacterLoadoutDefinition {
  weaponConfigIds: string[];
}

export interface BotSessionDefinition extends CharacterLoadoutDefinition {
  id?: string;
}

export interface GameSessionDefinition {
  id: string;
  name: string;
  map: MapDefinition;
  player: CharacterLoadoutDefinition;
  bots: BotSessionDefinition[];
  soloRules?: SoloMatchRules;
}

export function createSoloSessionDefinition(map: MapDefinition, rules: SoloMatchRules): GameSessionDefinition {
  const available = map.spawnPoints.ai.length;
  const botCount = Math.min(available, Math.max(0, Math.floor(Number.isFinite(rules.botCount) ? rules.botCount : available)));
  const session = createDefaultSessionDefinition({ ...map, spawnPoints: { ...map.spawnPoints, ai: map.spawnPoints.ai.slice(0, botCount) } });
  // Empty arenas remain useful for exploring imported maps and practicing movement.
  if (botCount > 0) session.soloRules = { ...rules, botCount };
  return session;
}

export function createDefaultSessionDefinition(map: MapDefinition = BLOCKOUT_MAP_01): GameSessionDefinition {
  const session = getManifestSession("default-blockout");
  return {
    id: session.id,
    name: session.displayName,
    map,
    player: {
      weaponConfigIds: session.playerWeaponConfigIds,
    },
    bots: map.spawnPoints.ai.map((_, index) => ({
      id: `bot-${index}`,
      weaponConfigIds: session.botWeaponConfigIds,
    })),
  };
}

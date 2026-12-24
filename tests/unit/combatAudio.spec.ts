import { describe, expect, it } from "vitest";
import { flybyPoint, Footsteps } from "../../src/render/fx/MovementAudio";
import { ReloadCues } from "../../src/render/fx/WeaponSounds";
import { SOUND_LENGTHS, synthesize, type CombatSound } from "../../src/render/fx/CombatSounds";

const origin = { x: 0, y: 0, z: 0 };

describe("combat audio", () => {
  it("counts distance once across repeated frames and interpolated positions", () => {
    function count(hz: number, speed: number, sprint = 0, crouch = 0) {
      const steps = new Footsteps();
      let n = 0;
      for (let i = 0; i <= hz * 3; i++) {
        const x = speed * Math.floor(60 * i / hz) / 60;
        steps.sample("local", { ...origin, x }, 1/hz, true, false, sprint, crouch, () => n++);
        steps.endFrame();
      }
      return n;
    }
    expect(count(60, 0)).toBe(0);
    expect(count(240, 5)).toBe(count(30, 5));
    expect(count(144, 5)).toBe(count(60, 5));
    expect(count(60, 7.25, 1)).toBeGreaterThan(count(60, 5));
    expect(count(60, 2.15, 0, 1)).toBeLessThan(count(60, 5));
  });

  it("ignores airborne travel, teleports and death, then emits one landing", () => {
    const steps = new Footsteps();
    const events: boolean[] = [];
    const sample = (x: number, y: number, grounded: boolean, dead = false) => {
      steps.sample("bot", { x, y, z: 0 }, 1/60, grounded, dead, 0, 0,
        (_, __, ___, landing) => events.push(landing));
      steps.endFrame();
    };
    sample(0, 0, true);
    sample(1, 1, false);
    sample(2, .3, false);
    sample(2, 0, true);
    sample(20, 0, true);
    sample(21, 0, true, true);
    sample(22, 0, true);
    expect(events).toEqual([true]);
  });

  it("excludes rays stopped by cover, direct endpoints and distant shots", () => {
    const from = { x: -5, y: 0, z: .5 };
    expect(flybyPoint(from, { ...from, x: 4 }, origin)).toEqual({ ...origin, z: .5 });
    expect(flybyPoint(from, { ...from, x: -1 }, origin)).toBeNull();
    expect(flybyPoint(from, origin, origin)).toBeNull();
    expect(flybyPoint(from, { ...from, x: 3, z: 8 }, origin)).toBeNull();
  });

  it("uses animation time, cancels stale cues and racks only on empty", () => {
    const cues = new ReloadCues();
    const events: string[] = [];
    const play = (s: string) => events.push(s);
    cues.start(false, 1.93);
    cues.advance(.45, play);
    cues.advance(0, play);
    expect(events).toEqual([]);
    cues.advance(2, play);
    expect(events).toEqual(["clipOut", "clipIn"]);
    cues.start(true, 2.73);
    cues.clear();
    cues.advance(3, play);
    expect(events).toHaveLength(2);
    cues.start(true, 2.73);
    cues.advance(3, play);
    expect(events.slice(2)).toEqual(["clipOut", "clipIn", "slideBack"]);
  });

  it("skips past cues when resuming an online reload", () => {
    const cues = new ReloadCues();
    const events: string[] = [];
    cues.start(true, 2.73, 1.4);
    cues.advance(.7, sound => events.push(sound));
    expect(events).toEqual(["slideBack"]);
  });

  it("synthesizes distinct bounded samples without clipping", () => {
    const sounds = Object.keys(SOUND_LENGTHS) as CombatSound[];
    const energies = sounds.map(kind => {
      const samples = synthesize(kind);
      expect(samples.every(value => Math.abs(value) <= 1)).toBe(true);
      return samples.reduce((sum, v) => sum + v*v, 0);
    });
    expect(energies.every(value => value > 0)).toBe(true);
    expect(new Set(energies).size).toBe(sounds.length);
  });
});

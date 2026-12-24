export const RIFLE_CLIPS = {
  shoot: "Shoot.wav",
  clipOut: "clipout.wav",
  clipIn: "clipin.wav",
  slideBack: "slideback.wav",
} as const;

// Track animation time rather than scheduling wall-clock timers through pause and respawn.
export class ReloadCues {
  private elapsed = 0;
  private cues: { time: number; sound: keyof typeof RIFLE_CLIPS }[] = [];

  start(empty: boolean, duration: number, elapsed = 0): void {
    this.elapsed = elapsed;
    this.cues = [
      { time: .5, sound: "clipOut" },
      { time: duration * (empty ? .4 : .55), sound: "clipIn" },
    ];
    if (empty) this.cues.push({ time: duration * .85 - .35, sound: "slideBack" });
    this.cues = this.cues.filter(cue => cue.time > elapsed);
  }

  advance(dt: number, play: (sound: keyof typeof RIFLE_CLIPS) => void): void {
    this.elapsed += dt;
    while (this.cues.length && this.cues[0].time <= this.elapsed) play(this.cues.shift()!.sound);
  }

  clear(): void { this.cues.length = 0; }
}

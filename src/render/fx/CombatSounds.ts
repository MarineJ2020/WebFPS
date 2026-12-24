// Original mono PCM. Each layer is synthesized once, then shared by all voices.
export const SAMPLE_RATE = 24000;
export const SOUND_LENGTHS = {
  concrete: .25, metal: .43, character: .18, step: .26, tread: .32,
  gear: .23, crack: .14, open: .75, room: .48, wind: 6,
};
export type CombatSound = keyof typeof SOUND_LENGTHS;

export function synthesize(kind: CombatSound): Float32Array<ArrayBuffer> {
  const samples = new Float32Array(Math.ceil(SAMPLE_RATE * SOUND_LENGTHS[kind]));
  let seed = 901;
  const noise = () => (seed = seed * 16807 % 2147483647) / 1073741824 - 1;
  // Exponential envelopes over a band of noise, or a pitched resonant partial.
  function layer(start: number, gain: number, decay: number, hz: number, highPass = 0, attack = .001) {
    let low = 0, high = 0;
    const rate = 2 * Math.PI / SAMPLE_RATE;
    const a = 1 - Math.exp(-rate * Math.abs(hz)), b = 1 - Math.exp(-rate * highPass);
    const offset = Math.floor(start * SAMPLE_RATE);
    const length = Math.min(samples.length - offset, decay * SAMPLE_RATE * 8);
    for (let i = 0; i < length; i++) {
      const t = i / SAMPLE_RATE;
      low += (noise() - low) * a;
      high += (low - high) * b;
      const wave = hz < 0 ? Math.sin(i * rate * -hz) : low - high;
      samples[i + offset] += gain * wave * Math.exp(-t / decay) * Math.min(t / attack, 1);
    }
  }

  switch (kind) {
    case "concrete":
      layer(0, 1, .011, 8500, 1500);
      layer(.002, 1.6, .036, 1200, 220);
      for (let i = 1; i < 11; i++) layer(i * .014 + noise() * .006, .44 / Math.sqrt(i), .006, 5500, 1900);
      break;
    case "metal":
      layer(0, 1.2, .012, 9200, 820);
      for (const f of [682, 1251, 2280, 3724]) layer(.002, .22, 65 / f, -f);
      layer(.014, .48, .044, 3100, 340);
      break;
    case "character":
      layer(0, 1, .014, 3300, 750);
      layer(.002, 2.5, .029, 480, 80);
      layer(.001, .52, .021, -111);
      layer(.024, .45, .028, 1800, 630);
      break;
    case "step":
    case "tread":
      // Heel, sole roll, grit, and the plate flex on steel.
      layer(0, 2.6, .052, 260, 48, .006);
      layer(.003, .37, .045, -84, 0, .005);
      layer(.008, .26, .029, 1950, 540);
      layer(.062, .84, .047, 940, 170, .008);
      layer(.085, .12, .04, 4400, 1800, .009);
      if (kind === "tread") {
        layer(.002, .22, .064, -293);
        layer(.004, .11, .044, -920);
        layer(.067, .45, .016, 7200, 600);
      }
      break;
    case "gear":
      layer(0, .6, .06, 5200, 1600, .038);
      layer(.055, .44, .023, 1900, 350);
      layer(.082, .8, .009, 7400, 2300);
      layer(.099, .15, .012, -2140);
      break;
    case "crack":
      layer(0, 1, .004, 9600, 1800, .00015);
      layer(.006, .7, .012, 4200, 850);
      layer(.008, .8, .035, 1600, 180, .012);
      break;
    case "open":
    case "room": {
      const room = kind === "room";
      layer(0, 1.6, .065, 320, 40);
      layer(.004, .28, .036, -76);
      for (const delay of room ? [.012, .026, .048, .081] : [.075, .15, .23]) {
        layer(delay, .6 * Math.exp(-delay * 5), room ? .034 : .06, room ? 4900 : 1500, 230);
      }
      layer(.02, .92, room ? .081 : .16, room ? 1800 : 770, 110, .02);
      break;
    }
    case "wind": {
      let air = 0, rumble = 0;
      for (let i = 0; i < samples.length; i++) {
        const phase = 2 * Math.PI * i / samples.length;
        air += .095 * (noise() - air);
        rumble += .03 * (air - rumble);
        samples[i] = (.72 + .2 * Math.sin(phase) + .08 * Math.sin(phase * 3)) *
          (rumble + air * .12) + .025 * Math.sin(phase * 360);
      }
    }
  }
  let peak = .001;
  for (const value of samples) peak = Math.max(peak, Math.abs(value));
  for (let i = 0; i < samples.length; i++) {
    samples[i] *= .92 / peak * Math.min(1, (samples.length - i - 1) / 192);
    if (kind === "wind") samples[i] *= Math.min(1, i / 192);
  }
  return samples;
}

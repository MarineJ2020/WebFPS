export interface SoloMatchRules {
  botCount: number;
  scoreLimit: number;
  timeLimitSeconds: number;
}

export const DEFAULT_SOLO_RULES: SoloMatchRules = { botCount: 3, scoreLimit: 15, timeLimitSeconds: 300 };

/** Local match clock advances only with gameplay, so pausing never spends match time. */
export class SoloMatch {
  elapsed = 0;
  kills = 0;
  deaths = 0;
  shots = 0;
  hits = 0;
  finished = false;
  won = false;

  readonly rules: SoloMatchRules;

  constructor(rules: SoloMatchRules) { this.rules = { ...rules }; }

  get remaining(): number { return Math.max(0, this.rules.timeLimitSeconds - this.elapsed); }
  get accuracy(): number { return this.shots ? Math.min(100, Math.round(this.hits / this.shots * 100)) : 0; }

  update(dt: number): void {
    if (this.finished) return;
    this.elapsed = Math.min(this.rules.timeLimitSeconds, this.elapsed + Math.max(0, dt));
    if (this.remaining === 0) this.finished = true;
  }

  recordKill(): void {
    if (this.finished) return;
    this.kills++;
    if (this.kills >= this.rules.scoreLimit) { this.finished = true; this.won = true; }
  }
}

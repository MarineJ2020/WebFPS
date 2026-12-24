const CROSSHAIR_LINE_LENGTH = 7;
const CROSSHAIR_LINE_THICKNESS = 2;
const CROSSHAIR_MIN_GAP = 4;
const CROSSHAIR_MAX_GAP = 16;

export class HUD {
  private readonly crosshair = document.createElement("div");
  private readonly hitMarker = document.createElement("div");
  private readonly hitCaption = document.createElement("div");
  private readonly damageOverlay = document.createElement("div");
  private readonly feed = document.createElement("div");
  private readonly matchStatus = document.createElement("div");
  private hitUntil = 0;
  private damageUntil = 0;
  private lastMaxHealth = 0;
  private lastHealth: number | null = null;
  private feedEntries: { element: HTMLDivElement; until: number }[] = [];
  private readonly root: HTMLDivElement;
  private readonly fireModeText: HTMLDivElement;
  private lastAmmo = "";
  private readonly ammoValue: HTMLDivElement;
  private readonly ammoState: HTMLDivElement;
  private readonly healthValue: HTMLDivElement;
  private readonly healthBarFill: HTMLDivElement;
  private readonly crosshairLines: { top: HTMLDivElement; bottom: HTMLDivElement; left: HTMLDivElement; right: HTMLDivElement };

  constructor(container: HTMLElement) {
    this.root = document.createElement("div");
    this.root.className = "hud-root";
    container.appendChild(this.root);
    this.hitMarker.className = "combat-hit-marker";
    this.hitMarker.textContent = "×";
    this.damageOverlay.className = "combat-damage";
    this.feed.className = "combat-feed";
    this.matchStatus.className = "solo-match-status";
    this.hitCaption.className = "combat-hit-caption";
    this.root.append(this.damageOverlay, this.hitMarker, this.hitCaption, this.feed, this.matchStatus);

    // Bottom-left: health.
    const healthCorner = document.createElement("div");
    healthCorner.className = "hud-corner hud-corner-left";
    this.root.appendChild(healthCorner);

    const healthLabel = document.createElement("div");
    healthLabel.className = "hud-label";
    healthLabel.textContent = "Health";
    healthCorner.appendChild(healthLabel);

    this.healthValue = document.createElement("div");
    this.healthValue.className = "hud-value";
    healthCorner.appendChild(this.healthValue);

    const healthBarTrack = document.createElement("div");
    healthBarTrack.className = "hud-health-track";
    healthCorner.appendChild(healthBarTrack);

    this.healthBarFill = document.createElement("div");
    this.healthBarFill.className = "hud-health-fill";
    healthBarTrack.appendChild(this.healthBarFill);

    // Bottom-right: ammo.
    const ammoCorner = document.createElement("div");
    ammoCorner.className = "hud-corner hud-corner-right";
    this.root.appendChild(ammoCorner);

    this.fireModeText = document.createElement("div");
    this.fireModeText.className = "hud-label";
    ammoCorner.appendChild(this.fireModeText);

    this.ammoValue = document.createElement("div");
    this.ammoValue.className = "hud-value";
    ammoCorner.appendChild(this.ammoValue);

    this.ammoState = document.createElement("div");
    this.ammoState.className = "hud-ammo-state";
    ammoCorner.appendChild(this.ammoState);

    const crosshairRoot = this.crosshair;
    Object.assign(crosshairRoot.style, {
      position: "absolute",
      left: "50%",
      top: "50%",
      width: "0",
      height: "0",
    } satisfies Partial<CSSStyleDeclaration>);
    this.root.appendChild(crosshairRoot);

    const makeCrosshairLine = (): HTMLDivElement => {
      const line = document.createElement("div");
      Object.assign(line.style, {
        position: "absolute",
        background: "#ffffff",
        boxShadow: "0 0 2px rgba(0, 0, 0, 0.8)",
      } satisfies Partial<CSSStyleDeclaration>);
      crosshairRoot.appendChild(line);
      return line;
    };

    const top = makeCrosshairLine();
    const bottom = makeCrosshairLine();
    const left = makeCrosshairLine();
    const right = makeCrosshairLine();
    this.crosshairLines = { top, bottom, left, right };

    Object.assign(top.style, {
      width: `${CROSSHAIR_LINE_THICKNESS}px`,
      height: `${CROSSHAIR_LINE_LENGTH}px`,
      left: `${-CROSSHAIR_LINE_THICKNESS / 2}px`,
    } satisfies Partial<CSSStyleDeclaration>);
    Object.assign(bottom.style, {
      width: `${CROSSHAIR_LINE_THICKNESS}px`,
      height: `${CROSSHAIR_LINE_LENGTH}px`,
      left: `${-CROSSHAIR_LINE_THICKNESS / 2}px`,
    } satisfies Partial<CSSStyleDeclaration>);
    Object.assign(left.style, {
      height: `${CROSSHAIR_LINE_THICKNESS}px`,
      width: `${CROSSHAIR_LINE_LENGTH}px`,
      top: `${-CROSSHAIR_LINE_THICKNESS / 2}px`,
    } satisfies Partial<CSSStyleDeclaration>);
    Object.assign(right.style, {
      height: `${CROSSHAIR_LINE_THICKNESS}px`,
      width: `${CROSSHAIR_LINE_LENGTH}px`,
      top: `${-CROSSHAIR_LINE_THICKNESS / 2}px`,
    } satisfies Partial<CSSStyleDeclaration>);

    this.setCrosshairSpread(0);
  }

  setVisible(visible: boolean): void {
    this.root.style.display = visible ? "block" : "none";
  }

  setAmmoStatus(fireModeKind: string, ammoInMag: number, ammoReserve: number, reloading: boolean): void {
    const state = fireModeKind + "/" + ammoInMag + "/" + ammoReserve + "/" + reloading;
    if (state === this.lastAmmo) return;
    this.lastAmmo = state;
    this.fireModeText.textContent = fireModeKind;
    this.ammoValue.innerHTML = `${ammoInMag} <small>/ ${ammoReserve}</small>`;
    this.ammoState.textContent = reloading ? "Reloading…" : ammoInMag === 0 ? "Magazine empty" : ammoInMag <= 5 ? "Low ammunition" : "";
    this.ammoValue.classList.toggle("ammo-low", ammoInMag <= 5);
  }

  setHealth(current: number, max: number): void {
    if (current === this.lastHealth && max === this.lastMaxHealth) return;
    this.lastMaxHealth = max;
    if (this.lastHealth !== null && current < this.lastHealth) this.damageUntil = performance.now() + 350;
    this.lastHealth = current;
    const fraction = max > 0 ? Math.max(0, Math.min(1, current / max)) : 0;
    this.healthValue.textContent = String(Math.ceil(current));
    this.healthBarFill.style.width = `${fraction * 100}%`;
    this.healthBarFill.style.backgroundColor =
      fraction > 0.5 ? "var(--ui-ok)" : fraction > 0.25 ? "var(--ui-warn)" : "var(--ui-danger)";
  }

  resetCombat(): void {
    this.lastHealth = null;
    this.hitUntil = 0;
    this.damageUntil = 0;
    this.feedEntries = [];
    this.feed.replaceChildren();
    this.matchStatus.textContent = "";
    this.updateFeedback();
  }

  showHit(elimination = false, headshot = false): void {
    // A fatal hit also emits weaponHit after characterKilled; preserve the kill marker.
    if (!elimination && this.hitMarker.classList.contains("is-elimination") && performance.now() < this.hitUntil) return;
    this.hitMarker.classList.toggle("is-elimination", elimination);
    this.hitMarker.classList.toggle("is-headshot", headshot);
    this.hitCaption.textContent = headshot ? "HEADSHOT" : "";
    this.hitUntil = performance.now() + (elimination ? 550 : 180);
  }

  addElimination(killer: string, victim: string, localKill: boolean): void {
    const entry = document.createElement("div");
    entry.className = localKill ? "feed-local" : "";
    entry.textContent = `${killer}  ›  ${victim}`;
    this.feed.append(entry);
    this.feedEntries.push({ element: entry, until: performance.now() + 4500 });
    if (this.feedEntries.length > 4) this.feedEntries.shift()?.element.remove();
  }

  setMatchStatus(kills: number, target: number, remaining: number): void {
    const seconds = Math.ceil(remaining);
    const text = `SOLO SKIRMISH  /  ${kills} : ${target}   ·   ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
    if (this.matchStatus.textContent !== text) this.matchStatus.textContent = text;
    this.matchStatus.classList.toggle("time-low", seconds <= 30);
  }

  updateFeedback(): void {
    const now = performance.now();
    this.hitMarker.style.opacity = now < this.hitUntil ? "1" : "0";
    this.hitCaption.style.opacity = now < this.hitUntil ? "1" : "0";
    this.damageOverlay.style.opacity = now < this.damageUntil ? "1" : "0";
    this.feedEntries = this.feedEntries.filter(entry => {
      if (entry.until > now) return true;
      entry.element.remove();
      return false;
    });
  }

  /** `spreadFraction` is 0 (resting/base spread) to 1 (max bloom); widens the crosshair gap to match. */
  setCrosshairSpread(spreadFraction: number, aim = 0, sprint = 0, reloading = false): void {
    this.crosshair.style.opacity = reloading ? "0" : String(Math.max(0, 1 - aim * 1.25 - sprint * 1.6));
    const clamped = Math.max(0, Math.min(1, spreadFraction));
    const gap = CROSSHAIR_MIN_GAP + clamped * (CROSSHAIR_MAX_GAP - CROSSHAIR_MIN_GAP);
    this.crosshairLines.top.style.top = `${-gap - CROSSHAIR_LINE_LENGTH}px`;
    this.crosshairLines.bottom.style.top = `${gap}px`;
    this.crosshairLines.left.style.left = `${-gap - CROSSHAIR_LINE_LENGTH}px`;
    this.crosshairLines.right.style.left = `${gap}px`;
  }
}

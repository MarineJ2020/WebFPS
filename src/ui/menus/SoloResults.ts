import type { SoloMatch } from "../../core/gamemode/SoloMatch";
import { createButton, createPanel } from "../components/NativeControls";

export class SoloResults {
  private readonly root = document.createElement("div");
  private readonly title = document.createElement("h1");
  private readonly stats = document.createElement("div");
  onReplay: (() => void) | null = null;
  onMenu: (() => void) | null = null;

  constructor(container: HTMLElement) {
    this.root.className = "menu-overlay solo-results";
    const panel = createPanel("results-panel");
    const kicker = document.createElement("div");
    kicker.className = "menu-eyebrow";
    kicker.textContent = "SOLO OPERATIONS / AFTER ACTION REPORT";
    this.stats.className = "results-stats";
    const actions = document.createElement("div");
    actions.className = "editor-button-row";
    actions.append(createButton("Deploy again ↗", () => this.onReplay?.(), "primary"), createButton("Operations", () => this.onMenu?.()));
    panel.append(kicker, this.title, this.stats, actions);
    this.root.append(panel);
    container.append(this.root);
    this.hide();
  }

  show(match: SoloMatch): void {
    this.title.textContent = match.won ? "Target secured." : "Time’s up.";
    this.stats.replaceChildren();
    const elapsed = Math.floor(match.elapsed);
    for (const [label, value] of [["Eliminations", `${match.kills} / ${match.rules.scoreLimit}`], ["Deaths", match.deaths], ["Accuracy", `${match.accuracy}%`], ["Time in arena", `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, "0")}`]]) {
      const stat = document.createElement("div");
      const number = document.createElement("strong");
      number.textContent = String(value);
      const caption = document.createElement("span");
      caption.textContent = String(label);
      stat.append(number, caption);
      this.stats.append(stat);
    }
    this.root.style.display = "flex";
    this.root.querySelector("button")?.focus();
  }

  hide(): void { this.root.style.display = "none"; }
}

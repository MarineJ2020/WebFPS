import { createButton, createPanel } from "../components/NativeControls";

export interface PauseMenuActions {
  onResume: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onMainMenu: () => void;
}

export class PauseMenu {
  private readonly root: HTMLDivElement;
  private readonly restart: HTMLButtonElement;
  private readonly title: HTMLHeadingElement;
  private actions: PauseMenuActions | null = null;

  constructor(container: HTMLElement) {
    this.root = document.createElement("div");
    this.root.className = "menu-overlay pause-menu";
    this.root.style.display = "none";

    const panel = createPanel("pause-menu-panel");
    this.root.appendChild(panel);

    this.title = document.createElement("h2");
    panel.appendChild(this.title);

    const actions = document.createElement("div");
    actions.className = "menu-actions";
    actions.appendChild(createButton("Resume", () => this.actions?.onResume(), "primary"));
    this.restart = createButton("Restart", () => this.actions?.onRestart());
    actions.appendChild(this.restart);
    actions.appendChild(createButton("Settings", () => this.actions?.onOpenSettings()));
    actions.appendChild(createButton("Main Menu", () => this.actions?.onMainMenu()));
    panel.appendChild(actions);

    container.appendChild(this.root);
  }

  setActions(actions: PauseMenuActions): void {
    this.actions = actions;
  }

  show(online = false): void {
    this.title.textContent = online ? "Match in progress" : "Paused";
    this.restart.style.display = online ? "none" : "";
    this.root.style.display = "flex";
  }

  hide(): void {
    this.root.style.display = "none";
  }
}

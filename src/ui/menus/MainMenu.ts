import { createButton, createPanel } from "../components/NativeControls";
import type { MapDefinition } from "../../data/maps/MapDefinition";
import { DEFAULT_SOLO_RULES, type SoloMatchRules } from "../../core/gamemode/SoloMatch";
import { createMapBriefing } from "../components/MapBriefing";

export interface MenuLevelOption {
  id: string;
  name: string;
  source: "built-in" | "folder" | "import";
  map: MapDefinition;
}

export interface MenuProfileView {
  displayName: string;
  avatarUrl: string | null;
  avatarDataUrl: string | null;
  accentColor: string;
  isGuest: boolean;
  firebaseConfigured: boolean;
  kills: number;
  deaths: number;
  assists: number;
  matchesPlayed: number;
  wins: number;
  kda: number;
}

export interface MainMenuActions {
  onStartGame: (rules: SoloMatchRules) => void;
  onSelectLevel: (levelId: string) => void;
  onImportLevel: (json: string, fileName: string) => void;
  onSignInGoogle: () => void;
  onContinueGuest: () => void;
  onSignOut: () => void;
  onUploadAvatar: (file: File) => void;
  onJoinOnline: () => void;
  onOpenEditor: () => void;
  onOpenSettings: () => void;
}

export class MainMenu {
  private readonly root: HTMLDivElement;
  private readonly status: HTMLDivElement;
  private readonly onlineStatus: HTMLDivElement;
  private readonly levelInput: HTMLInputElement;
  private readonly levelSelect: HTMLSelectElement;
  private readonly avatarInput: HTMLInputElement;
  private readonly avatar: HTMLDivElement;
  private readonly profileName: HTMLDivElement;
  private readonly profileMeta: HTMLDivElement;
  private readonly profileStats: HTMLDivElement;
  private readonly signInButton: HTMLButtonElement;
  private readonly guestButton: HTMLButtonElement;
  private readonly signOutButton: HTMLButtonElement;
  private readonly uploadAvatarButton: HTMLButtonElement;
  private actions: MainMenuActions | null = null;
  private readonly preview = document.createElement("div");
  private readonly mapName = document.createElement("h2");
  private readonly mapMeta = document.createElement("div");
  private readonly botSelect = document.createElement("select");
  private readonly scoreSelect = document.createElement("select");
  private readonly timeSelect = document.createElement("select");
  private readonly deployButton: HTMLButtonElement;
  private levels: readonly MenuLevelOption[] = [];

  constructor(container: HTMLElement) {
    this.root = document.createElement("div");
    this.root.className = "menu-overlay main-menu";

    const panel = createPanel("main-menu-panel");
    this.root.appendChild(panel);

    const eyebrow = document.createElement("div");
    eyebrow.className = "menu-eyebrow";
    eyebrow.textContent = "WEBFPS / OPERATIONS";

    const title = document.createElement("h1");
    title.textContent = "Make every shot count.";

    const copy = document.createElement("p");
    copy.textContent = "Read the arena. Find your angle. Take the fight.";

    this.deployButton = createButton("Deploy to arena ↗", () => this.actions?.onStartGame({
      botCount: Number(this.botSelect.value),
      scoreLimit: Number(this.scoreSelect.value),
      timeLimitSeconds: Number(this.timeSelect.value),
    }), "primary");

    const profileBox = document.createElement("div");
    profileBox.className = "profile-box menu-option-box";
    const profileTitle = document.createElement("div");
    profileTitle.className = "menu-eyebrow";
    profileTitle.textContent = "Profile";
    profileBox.appendChild(profileTitle);

    const profileRow = document.createElement("div");
    profileRow.className = "profile-summary-row";
    this.avatar = document.createElement("div");
    this.avatar.className = "profile-avatar";
    this.avatar.textContent = "P";
    profileRow.appendChild(this.avatar);

    const profileText = document.createElement("div");
    profileText.className = "profile-copy";
    this.profileName = document.createElement("div");
    this.profileName.className = "profile-name";
    this.profileName.textContent = "Guest";
    this.profileMeta = document.createElement("div");
    this.profileMeta.className = "profile-meta";
    this.profileMeta.textContent = "Ephemeral guest profile";
    profileText.appendChild(this.profileName);
    profileText.appendChild(this.profileMeta);
    profileRow.appendChild(profileText);
    profileBox.appendChild(profileRow);

    this.profileStats = document.createElement("div");
    this.profileStats.className = "profile-stats";
    profileBox.appendChild(this.profileStats);

    this.avatarInput = document.createElement("input");
    this.avatarInput.type = "file";
    this.avatarInput.accept = "image/*";
    this.avatarInput.style.display = "none";
    this.avatarInput.addEventListener("change", () => this.importAvatarFile());
    profileBox.appendChild(this.avatarInput);

    const profileActions = document.createElement("div");
    profileActions.className = "editor-button-row";
    this.signInButton = createButton("Sign In Google", () => this.actions?.onSignInGoogle(), "primary");
    this.guestButton = createButton("Use Guest", () => this.actions?.onContinueGuest());
    this.uploadAvatarButton = createButton("Upload Avatar", () => this.avatarInput.click());
    this.signOutButton = createButton("Sign Out", () => this.actions?.onSignOut());
    profileActions.append(this.signInButton, this.guestButton, this.uploadAvatarButton, this.signOutButton);
    profileBox.appendChild(profileActions);

    const levelBox = document.createElement("div");
    levelBox.className = "menu-option-box";
    const levelTitle = document.createElement("div");
    levelTitle.className = "menu-eyebrow";
    levelTitle.textContent = "01 / Select arena";
    levelBox.appendChild(levelTitle);

    this.levelSelect = document.createElement("select");
    this.levelSelect.className = "menu-level-select";
    this.levelSelect.setAttribute("aria-label", "Arena");
    this.levelSelect.addEventListener("change", () => {
      this.updateBriefing();
      this.actions?.onSelectLevel(this.levelSelect.value);
    });
    levelBox.appendChild(this.levelSelect);

    this.levelInput = document.createElement("input");
    this.levelInput.type = "file";
    this.levelInput.accept = "application/json,.json";
    this.levelInput.style.display = "none";
    this.levelInput.addEventListener("change", () => this.importLevelFile());
    levelBox.appendChild(this.levelInput);

    const levelActions = document.createElement("div");
    levelActions.className = "editor-button-row";
    levelActions.appendChild(createButton("Import Level", () => this.levelInput.click()));
    levelBox.appendChild(levelActions);

    const onlineBox = document.createElement("div");
    onlineBox.className = "online-multiplayer-box menu-option-box";
    const onlineTitle = document.createElement("div");
    onlineTitle.className = "menu-eyebrow";
    onlineTitle.textContent = "02 / Multiplayer";
    onlineBox.appendChild(onlineTitle);
    this.onlineStatus = document.createElement("div");
    this.onlineStatus.className = "menu-option-label";
    this.onlineStatus.textContent = "Find a room or bring your squad.";
    onlineBox.appendChild(this.onlineStatus);
    onlineBox.appendChild(createButton("Browse rooms ↗", () => this.actions?.onJoinOnline()));

    const header = document.createElement("header");
    header.className = "operations-header";
    header.append(eyebrow, createButton("Settings", () => this.actions?.onOpenSettings()));
    panel.prepend(header);
    const layout = document.createElement("div");
    layout.className = "operations-layout";
    const briefing = document.createElement("section");
    briefing.className = "arena-briefing";
    const kicker = document.createElement("div");
    kicker.className = "menu-eyebrow";
    kicker.textContent = "SOLO OPERATIONS / FIELD BRIEFING";
    briefing.append(kicker, title, copy);
    this.preview.className = "arena-preview";
    briefing.append(this.preview);
    const caption = document.createElement("div");
    caption.className = "arena-caption";
    this.mapMeta.className = "arena-meta";
    caption.append(this.mapName, this.mapMeta);
    briefing.append(caption);
    const legend = document.createElement("div");
    legend.className = "arena-legend";
    legend.innerHTML = '<span><i></i> YOUR INSERTION</span><span><i></i> HOSTILE SPAWNS</span><span>ISOMETRIC RECON</span>';
    briefing.append(legend);
    const setup = document.createElement("aside");
    setup.className = "deployment-panel";
    const setupTitle = document.createElement("h2");
    setupTitle.textContent = "Prepare to deploy";
    const setupCopy = document.createElement("p");
    setupCopy.textContent = "Solo skirmish · You against the arena";
    const settings = document.createElement("div");
    settings.className = "skirmish-settings";
    const addSelect = (label: string, select: HTMLSelectElement, options: [number, string][], value: number) => {
      const row = document.createElement("label");
      row.textContent = label;
      for (const [id, name] of options) select.add(new Option(name, String(id)));
      select.value = String(value);
      row.append(select);
      settings.append(row);
    };
    addSelect("Opponents", this.botSelect, [[0, "Exploration / no bots"]], 0);
    addSelect("Elimination target", this.scoreSelect, [[5, "5 eliminations"], [15, "15 eliminations"], [30, "30 eliminations"]], DEFAULT_SOLO_RULES.scoreLimit);
    addSelect("Time limit", this.timeSelect, [[180, "3 minutes"], [300, "5 minutes"], [600, "10 minutes"]], DEFAULT_SOLO_RULES.timeLimitSeconds);
    this.botSelect.addEventListener("change", () => this.updatePracticeState());
    const deployNote = document.createElement("div");
    deployNote.className = "deploy-note";
    deployNote.textContent = "Instant start. No account needed.";
    setup.append(setupTitle, setupCopy, levelBox, settings, this.deployButton, deployNote, profileBox);
    layout.append(briefing, setup);
    panel.append(layout);
    const footer = document.createElement("div");
    footer.className = "operations-footer";
    const editor = document.createElement("div");
    editor.className = "menu-option-box";
    editor.innerHTML = '<div class="menu-eyebrow">03 / Workshop</div><h3>Build your battleground.</h3><p>Shape an arena, place cover, then play it.</p>';
    editor.append(createButton("Open level editor ↗", () => this.actions?.onOpenEditor()));
    const controls = document.createElement("div");
    controls.className = "menu-option-box field-guide";
    controls.innerHTML = '<div class="menu-eyebrow">FIELD MANUAL</div><h3>Stay moving. Fire in bursts.</h3><p>Hold right mouse to aim. Left mouse fires. Shift sprints forward. Hold C to crouch. R reloads. Tab shows scores. Esc pauses.</p>';
    controls.append(createButton("Controls & sensitivity", () => this.actions?.onOpenSettings()));
    footer.append(onlineBox, editor, controls);
    panel.append(footer);

    this.status = document.createElement("div");
    this.status.className = "menu-status";
    this.status.setAttribute("role", "status");
    panel.appendChild(this.status);

    container.appendChild(this.root);
    this.setProfile(defaultProfileView());
  }

  setActions(actions: MainMenuActions): void {
    this.actions = actions;
  }

  setStatus(message: string): void {
    this.status.textContent = message;
  }

  setOnlineStatus(message: string, connected: boolean): void {
    this.onlineStatus.textContent = message;
    this.onlineStatus.classList.toggle("lan-status-online", connected);
  }

  setLevels(levels: readonly MenuLevelOption[], selectedId: string): void {
    this.levels = levels;
    this.levelSelect.replaceChildren();
    for (const level of levels) {
      const option = document.createElement("option");
      option.value = level.id;
      option.textContent = `${level.name} (${levelSourceLabel(level.source)})`;
      this.levelSelect.appendChild(option);
    }
    this.levelSelect.value = selectedId;
    this.updateBriefing();
  }

  setProfile(profile: MenuProfileView): void {
    this.profileName.textContent = profile.displayName;
    this.profileMeta.textContent = profile.isGuest
      ? "Guest session - stats are not saved"
      : profile.firebaseConfigured
        ? "Google profile - online stats can be saved"
        : "Online profile unavailable";
    this.profileStats.replaceChildren();
    for (const [label, value] of [["KDA", profile.kda.toFixed(2)], ["MATCHES", profile.matchesPlayed], ["WINS", profile.wins]]) {
      const stat = document.createElement("div");
      const number = document.createElement("strong");
      number.textContent = String(value);
      const caption = document.createElement("span");
      caption.textContent = String(label);
      stat.append(number, caption);
      this.profileStats.append(stat);
    }
    this.avatar.textContent = profile.displayName.slice(0, 1).toUpperCase() || "P";
    this.avatar.style.backgroundColor = profile.accentColor;
    const avatarImage = profile.avatarDataUrl ?? profile.avatarUrl;
    this.avatar.style.backgroundImage = avatarImage ? `url("${avatarImage}")` : "";
    this.avatar.classList.toggle("profile-avatar-image", Boolean(avatarImage));
    this.signOutButton.hidden = profile.isGuest;
    this.signInButton.hidden = !profile.isGuest;
    this.signInButton.disabled = !profile.firebaseConfigured;
    this.signInButton.title = profile.firebaseConfigured ? "Save your online profile with Google" : "Sign-in is unavailable in this build";
    this.guestButton.hidden = profile.isGuest;
  }

  show(): void {
    this.root.style.display = "flex";
  }

  hide(): void {
    this.root.style.display = "none";
    this.setStatus("");
  }

  private updateBriefing(): void {
    const level = this.levels.find(item => item.id === this.levelSelect.value);
    if (!level) return;
    this.preview.replaceChildren(createMapBriefing(level.map));
    this.mapName.textContent = level.name;
    this.mapMeta.textContent = `${level.map.volumes.length} structures / ${level.map.spawnPoints.ai.length} hostile spawns`;
    const previous = this.botSelect.options.length > 1 ? Number(this.botSelect.value) : DEFAULT_SOLO_RULES.botCount;
    this.botSelect.replaceChildren(new Option("Exploration / no bots", "0"));
    for (let count = 1; count <= level.map.spawnPoints.ai.length; count++) {
      this.botSelect.add(new Option(`${count} ${count === 1 ? "opponent" : "opponents"}`, String(count)));
    }
    this.botSelect.value = String(Math.min(previous, level.map.spawnPoints.ai.length));
    this.updatePracticeState();
  }

  private updatePracticeState(): void {
    const practice = Number(this.botSelect.value) === 0;
    this.scoreSelect.disabled = practice;
    this.timeSelect.disabled = practice;
    this.deployButton.textContent = practice ? "Explore arena ↗" : "Deploy to arena ↗";
  }

  private importLevelFile(): void {
    const file = this.levelInput.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.addEventListener("load", () => {
      this.actions?.onImportLevel(String(reader.result), file.name);
      this.levelInput.value = "";
    });
    reader.addEventListener("error", () => { this.setStatus("Could not read this level. Please try another JSON file."); this.levelInput.value = ""; });
    reader.readAsText(file);
  }

  private importAvatarFile(): void {
    const file = this.avatarInput.files?.[0];
    if (!file) return;
    this.actions?.onUploadAvatar(file);
    this.avatarInput.value = "";
  }
}

function defaultProfileView(): MenuProfileView {
  return {
    displayName: "Guest",
    avatarUrl: null,
    avatarDataUrl: null,
    accentColor: "#6bb8ff",
    isGuest: true,
    firebaseConfigured: false,
    kills: 0,
    deaths: 0,
    assists: 0,
    matchesPlayed: 0,
    wins: 0,
    kda: 0,
  };
}

function levelSourceLabel(source: MenuLevelOption["source"]): string {
  switch (source) {
    case "built-in":
      return "built-in";
    case "folder":
      return "folder";
    case "import":
      return "imported";
  }
}

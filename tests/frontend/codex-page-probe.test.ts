import { readFileSync } from "node:fs";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const source = readFileSync("src-tauri/src/cdp.rs", "utf8");
const script = source.match(/const PROBE_SCRIPT: &str = r#"([\s\S]*?)"#;/)?.[1];
if (!script) throw new Error("Missing Codex page probe");
const probe = new Function("document", "location", `return ${script}`) as
  (page: Document, location: URL) => { codex: boolean };
const verification = source.match(/const VERIFY_SCRIPT: &str = r#"([\s\S]*?)"#;/)?.[1];
if (!verification) throw new Error("Missing Codex page verifier");

beforeEach(() => {
  // JSDOM has no layout. Model the zero bounds of cached routes under display:none.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    return this.closest('[hidden], [style*="display: none"]')
      ? new DOMRect()
      : new DOMRect(0, 0, 240, 120);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

it("clears shared wallpaper state from retained frames if the renderer cleanup is unavailable", () => {
  const removal = source.match(/const REMOVE_SCRIPT: &str = r#"([\s\S]*?)"#;/)?.[1];
  if (!removal) throw new Error("Missing theme cleanup");
  const page = document.implementation.createHTMLDocument();
  const root = page.documentElement;
  root.setAttribute("data-dream-page", "home");
  root.setAttribute("data-dream-window-wallpaper", "home");
  root.setAttribute("data-dream-shared-window", "");
  page.body.innerHTML = "<div data-app-shell-frame data-dream-home-scrim></div><div hidden data-dream-home-scrim></div>";
  expect(new Function("document", "window", `return ${removal}`)(page, {})).toBe(true);
  expect(page.querySelector("[data-dream-page], [data-dream-window-wallpaper], [data-dream-shared-window], [data-dream-home-scrim]")).toBeNull();
  expect(page.querySelector("[data-app-shell-frame]")).not.toBeNull();
});

it("recognizes the current Codex composer only in the primary shell", () => {
  const page = document.implementation.createHTMLDocument();
  const host = new URL("app://-/index.html");
  const composer = "<div data-composer-surface-variant><div data-codex-composer></div></div>";
  page.body.innerHTML = `
    <div style="display: none"><main data-app-shell-main-surface>${composer}</main></div>
    <aside class="app-shell-left-panel" data-app-shell-left-panel-appearance></aside>
    <main id="active" data-app-shell-main-surface></main>`;
  expect(probe(page, host).codex).toBe(false);
  page.getElementById("active")!.innerHTML = composer;
  expect(probe(page, host).codex).toBe(true);
  expect(probe(page, new URL("https://example.org/index.html")).codex).toBe(false);
});

it("keeps the visible default pane as the probe and verification target while a second pane is open", () => {
  const { page, surface, check } = mountSharedWindow("home", "dream");
  const auxiliary = page.createElement("main");
  auxiliary.dataset.appShellMainSurface = "secondary";
  auxiliary.innerHTML = '<div class="thread-scroll-container"></div>';
  surface.before(auxiliary);
  expect(probe(page, new URL("app://-/index.html")).codex).toBe(true);
  expect(check()).toMatchObject({ actualPage: "home", sharedWindow: true, pass: true });
});

function mountPage(route: "home" | "thread", engine: "miku" | "dream" | "standard" = "miku") {
  const page = document.implementation.createHTMLDocument();
  const dream = engine === "dream";
  const prefix = dream ? "codex-dream-skin" : "codex-nn-theme";
  page.documentElement.className = prefix;
  page.documentElement.dataset.nnThemePage = route;
  page.documentElement.setAttribute(dream ? "data-dream-art-wide" : "data-nn-art-wide", "true");
  page.documentElement.setAttribute(dream ? "data-dream-task-mode" : "data-nn-task-mode", "ambient");
  const artUrl = `blob:app://-/${engine}-art`;
  page.body.innerHTML = `
    <style id="${prefix}-style"></style>
    <div id="${prefix}-chrome" style="pointer-events:none"></div>
    <aside class="app-shell-left-panel" data-app-shell-left-panel-appearance></aside>
    <div style="display: none"><main data-app-shell-main-surface>
      <div class="thread-scroll-container"></div><div class="nn-theme-home"></div>
    </main></div>
    <main id="active" data-app-shell-main-surface>
      ${route === "home" ? '<div data-home-feed-composer style="display:contents">' : '<div class="thread-scroll-container">'}
        <div data-composer-surface-variant><div data-codex-composer></div></div>
      </div>
    </main>`;
  page.body.style.backgroundImage = `url("${artUrl}")`;
  const surface = page.getElementById("active")!;
  if (dream && route === "home") surface.classList.add("dream-skin-home-shell");
  const verify = new Function("document", "window", "getComputedStyle", `return ${verification}`);
  const layout = dream ? "dream-skin" : engine === "miku" ? "miku-future" : "standard";
  const state = { __CODEX_NN_THEME_STATE__: { engine: dream ? "dream-skin" : "codex-nn", layout, artUrl } };
  // Detached JSDOM documents have no computed pseudo-element styles.
  const before = page.createElement("div").style;
  before.content = "none";
  const after = page.createElement("div").style;
  after.boxShadow = "none";
  const check = () => verify(page, state, (element: HTMLElement, pseudo?: string) => {
    if (pseudo === "::before") return before;
    if (pseudo === "::after") return after;
    return element.style;
  });
  return { page, surface, artUrl, check, before, after };
}

function mountSharedWindow(route: "home" | "thread", engine: "miku" | "dream") {
  const mounted = mountPage(route, engine);
  const { page, surface } = mounted;
  const frame = page.createElement("div");
  frame.dataset.appShellFrame = "true";
  const backing = page.createElement("div");
  backing.dataset.appShellSurfaceBacking = "true";
  surface.dataset.appShellMainSurface = "default";
  surface.replaceWith(frame);
  frame.append(backing, surface);
  page.documentElement.dataset.codexOs = "win32";
  const marker = engine === "dream" ? "data-dream-window-wallpaper" : "data-nn-window-wallpaper";
  page.documentElement.setAttribute(marker, engine === "dream" ? route : "");
  for (const layer of [frame, backing, surface]) {
    layer.style.backgroundColor = "rgba(0, 0, 0, 0)";
    layer.style.backgroundImage = "none";
  }
  if (engine === "dream" || route === "thread") {
    frame.style.backgroundImage = "linear-gradient(90deg, rgba(0, 0, 0, .6), rgba(0, 0, 0, .4))";
  }
  surface.style.setProperty("--app-shell-content-fade", "none");
  return { ...mounted, frame, backing, marker };
}

it("checks the active Miku new-chat surface for its own wallpaper", () => {
  const { surface, artUrl, check } = mountPage("home");
  const wrapper = surface.querySelector("[data-home-feed-composer]")!;
  Object.defineProperty(wrapper, "getBoundingClientRect", { value: () => new DOMRect(0, 0, 0, 0) });

  expect(check()).toMatchObject({ actualPage: "home", nativeHome: true, composer: true, immersiveHome: false, pass: false });
  surface.style.backgroundImage = 'url("blob:app://-/another-theme")';
  expect(check().pass).toBe(false);
  surface.style.backgroundImage = `linear-gradient(transparent, transparent), url("${artUrl}")`;
  expect(check()).toMatchObject({ immersiveHome: true, pass: true });
});

it.each(["ambient", "banner"])("checks the current art on the visible modern Miku %s conversation", mode => {
  const { page, surface, artUrl, check } = mountPage("thread");
  page.documentElement.dataset.nnTaskMode = mode;
  page.querySelector<HTMLElement>("main")!.style.backgroundImage = `url("${artUrl}")`;
  expect(check()).toMatchObject({ actualPage: "thread", composer: true, immersiveTask: false, pass: false });

  surface.style.backgroundImage = `url("${artUrl}-previous")`;
  expect(check()).toMatchObject({ immersiveTask: false, pass: false });
  page.body.style.backgroundImage = "none";
  surface.style.backgroundImage = `linear-gradient(transparent, transparent), url("${artUrl}")`;
  expect(check()).toMatchObject({ immersiveTask: true, pass: true });
});

it("allows Miku conversation wallpaper to be off and keeps the legacy body wallpaper check", () => {
  const { page, surface, artUrl, check } = mountPage("thread");
  page.documentElement.dataset.nnTaskMode = "off";
  page.body.style.backgroundImage = "none";
  expect(check().pass).toBe(true);

  surface.removeAttribute("data-app-shell-main-surface");
  surface.classList.add("main-surface");
  page.documentElement.dataset.nnTaskMode = "ambient";
  expect(check().pass).toBe(false);
  page.body.style.backgroundImage = `url("${artUrl}")`;
  expect(check().pass).toBe(true);
});

it.each(["home", "thread"] as const)("requires the active body art to show through a Windows %s, for Dream and Miku", route => {
  for (const engine of ["dream", "miku"] as const) {
    const { page, frame, surface, backing, marker, after, artUrl, check } = mountSharedWindow(route, engine);
    expect(check()).toMatchObject({ actualPage: route, sharedWindow: true, wallpaperOwner: "body", pass: true });
    page.documentElement.removeAttribute(marker);
    expect(check()).toMatchObject({ windowMarked: false, pass: false });
    if (engine === "dream") {
      page.documentElement.setAttribute(marker, route === "thread" ? "home" : "thread");
      expect(check().pass).toBe(false);
    }
    page.documentElement.setAttribute(marker, engine === "dream" ? route : "");
    page.body.style.backgroundImage = `url("${artUrl}-old")`;
    expect(check()).toMatchObject({ currentWallpaper: false, pass: false });
    page.body.style.backgroundImage = `url("${artUrl}")`;

    for (const [layer, name] of [[frame, "frame"], [backing, "backing"], [surface, "main"]] as const) {
      layer.style.backgroundColor = "rgb(37, 37, 37)";
      expect(check()).toMatchObject({ currentWallpaper: true, blockedLayer: name, pass: false });
      layer.style.backgroundColor = "rgba(0, 0, 0, 0)";
    }
    const image = frame.style.backgroundImage;
    frame.style.backgroundImage = "linear-gradient(90deg, rgb(0, 0, 0), rgb(0, 0, 0))";
    expect(check().pass).toBe(false);
    if (engine === "dream") {
      frame.style.backgroundImage = "none";
      expect(check()).toMatchObject({ blockedLayer: "frame", pass: false });
    }
    frame.style.backgroundImage = image;
    surface.style.backgroundImage = "linear-gradient(90deg, rgba(0, 0, 0, .6), rgba(0, 0, 0, .4))";
    expect(check()).toMatchObject({ blockedLayer: "main", pass: false });
    surface.style.backgroundImage = "none";
    after.boxShadow = "inset 0 0 10px black";
    expect(check()).toMatchObject({ blockedLayer: "backing", pass: false });
    after.boxShadow = "none";
    surface.style.setProperty("--app-shell-content-fade", "linear-gradient(white, transparent)");
    expect(check()).toMatchObject({ blockedLayer: "content-fade", pass: false });
  }
});

it("recognizes the Dream native new-chat page without the legacy homepage wrapper", () => {
  const { page, surface, check } = mountPage("home", "dream");
  const wrapper = surface.querySelector("[data-home-feed-composer]")!;
  Object.defineProperty(wrapper, "getBoundingClientRect", { value: () => new DOMRect() });
  expect(check()).toMatchObject({ actualPage: "home", nativeHome: true, wallpaperOwner: "body", pass: true });
  surface.classList.remove("dream-skin-home-shell");
  expect(check().pass).toBe(false);
  surface.classList.add("dream-skin-home-shell");
  page.documentElement.dataset.codexOs = "darwin";
  surface.innerHTML = '<section class="dream-skin-home"><span data-testid="home-icon"></span><div class="composer-surface-chrome"></div></section>';
  expect(check()).toMatchObject({ actualPage: "home", sharedWindow: false, pass: true });
});

it.each(["dream", "standard", "miku"] as const)("uses the pane pseudo-element for narrow %s art", engine => {
  const { page, artUrl, before, check } = mountPage("thread", engine);
  page.documentElement.setAttribute(engine === "dream" ? "data-dream-art-wide" : "data-nn-art-wide", "false");
  expect(check()).toMatchObject({ wallpaperOwner: "main::before", pass: false });
  before.backgroundImage = `url("${artUrl}")`;
  expect(check().pass).toBe(false);
  before.content = '""';
  expect(check().pass).toBe(true);
});

it("allows Dream chat artwork to be turned off without treating the native homepage as off", () => {
  const { page, marker, check } = mountSharedWindow("thread", "dream");
  page.documentElement.dataset.dreamTaskMode = "off";
  page.documentElement.removeAttribute(marker);
  page.body.style.backgroundImage = "none";
  expect(check()).toMatchObject({ sharedWindow: false, wallpaperOwner: null, pass: true });
  page.documentElement.setAttribute(marker, "");
  expect(check().pass).toBe(false);
  const home = mountSharedWindow("home", "dream");
  home.page.documentElement.dataset.dreamTaskMode = "off";
  home.page.body.style.backgroundImage = "none";
  expect(home.check()).toMatchObject({ actualPage: "home", sharedWindow: true, immersiveHome: false, pass: false });
});

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { expectScopedComposerStyle, mountAttributeShell } from "./theme-surfaces.fixture";

type DreamSkinState = {
  cleanup: () => boolean;
  ensure: (options?: { root?: boolean; route?: boolean; layout?: boolean }) => void;
  rootObserver: MutationObserver;
  metrics: {routePasses: number; layoutReads: number};
  themeId: string;
  revision: string;
};

declare global {
  interface Window {
    __CODEX_DREAM_SKIN_STATE__?: DreamSkinState;
  }
}

const renderer = readFileSync(
  resolve("src-tauri/resources/theme-engine/dream-skin-renderer-inject.js"),
  "utf-8"
);
const css = readFileSync(
  resolve("src-tauri/resources/theme-engine/dream-skin.css"),
  "utf-8"
);
const nativeImage = window.Image;

function theme(taskMode?: "auto" | "ambient" | "banner" | "off") {
  return {
    schemaVersion: 1,
    id: `dream-${taskMode ?? "default"}`,
    name: "Dream Skin 兼容测试",
    brandSubtitle: "CODEX DREAM SKIN",
    tagline: "A native renderer contract test.",
    projectPrefix: "选择项目 · ",
    projectLabel: "◉  选择项目",
    statusText: "DREAM SKIN ONLINE",
    quote: "MAKE SOMETHING WONDERFUL",
    image: "background.png",
    appearance: "dark",
    art: {
      focusX: 0.76,
      focusY: 0.45,
      safeArea: "left",
      ...(taskMode ? { taskMode } : {}),
    },
    artMetadata: {
      width: 1600,
      height: 900,
      ratio: 1600 / 900,
      wide: true,
      aspect: "wide",
      taskMode: "ambient",
    },
    artKey: "dream-skin-test-art",
    explicitColorKeys: [
      "background", "panel", "panelAlt", "accent", "accentAlt",
      "secondary", "highlight", "text", "muted", "line",
    ],
    colors: {
      background: "#0d0d0e",
      panel: "#171513",
      panelAlt: "#211d18",
      accent: "#c8a55a",
      accentAlt: "#e3c27a",
      secondary: "#74352e",
      highlight: "#8a2f27",
      text: "#f3ead7",
      muted: "#b5a386",
      line: "rgba(200, 165, 90, .28)",
    },
  };
}

function payload(config = theme()): string {
  return renderer
    .replace("__DREAM_SKIN_CSS_JSON__", JSON.stringify(css))
    .replace("__DREAM_SKIN_ART_JSON__", JSON.stringify("data:image/png;base64,aW1hZ2U="))
    .replace("__DREAM_SKIN_THEME_JSON__", JSON.stringify(config))
    .replace("__DREAM_SKIN_VERSION_JSON__", JSON.stringify("1.2.0"))
    .replace("__DREAM_SKIN_STYLE_REVISION_JSON__", JSON.stringify("test-style"))
    .replace("__DREAM_SKIN_PAYLOAD_REVISION_JSON__", JSON.stringify(`revision-${config.id}`));
}

function install(config = theme()): Record<string, unknown> {
  return window.eval(payload(config)) as Record<string, unknown>;
}

beforeEach(() => {
  document.documentElement.className = "dark";
  document.documentElement.removeAttribute("style");
  document.body.innerHTML = `
    <aside class="app-shell-left-panel"></aside>
    <main class="main-surface">
      <section role="main">
        <span data-testid="home-icon"></span>
        <div data-feature="game-source"></div>
        <div class="group/home-suggestions"><button>一</button><button>二</button></div>
        <div class="fixture_homeUtilityBar_test"></div>
        <div class="composer-surface-chrome"></div>
      </section>
    </main>
  `;
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: vi.fn(() => "blob:dream-skin-art"),
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: vi.fn(),
  });
  Object.defineProperty(window, "Image", { configurable: true, value: undefined });
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn(() => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
});

afterEach(() => {
  window.__CODEX_DREAM_SKIN_STATE__?.cleanup();
  delete window.__CODEX_DREAM_SKIN_STATE__;
  Object.defineProperty(window, "Image", { configurable: true, value: nativeImage });
  document.documentElement.className = "";
  delete document.documentElement.dataset.codexOs;
  document.documentElement.removeAttribute("style");
  document.body.replaceChildren();
});

describe("Dream Skin 1.2 原生兼容引擎", () => {
  it("稳定的主题刷新不向自身的根观察器发出变更，并能恢复被移除的主题类", () => {
    install();
    const state = window.__CODEX_DREAM_SKIN_STATE__!;
    const root = document.documentElement;
    state.rootObserver.takeRecords();
    state.ensure();
    expect(state.rootObserver.takeRecords().map(record => record.attributeName)).toEqual([]);

    root.classList.remove("codex-dream-skin");
    expect(state.rootObserver.takeRecords()).toHaveLength(1);
    state.ensure();
    expect(root.classList.contains("codex-dream-skin")).toBe(true);
    expect(state.rootObserver.takeRecords().map(record => record.attributeName)).toEqual(["class"]);
    state.ensure();
    expect(state.rootObserver.takeRecords()).toHaveLength(0);
  });

  it("流式消息、侧栏内容更新和调整侧栏宽度不触发路线扫描；原生面板替换时壁纸连续", async () => {
    vi.useFakeTimers();
    try {
      const root = document.documentElement;
      root.dataset.codexOs = "win32";
      document.body.innerHTML = `<div data-app-shell-frame="true"><aside class="app-shell-left-panel"><span>project</span></aside>
        <div data-app-shell-surface-backing="true"></div><main data-app-shell-main-surface="default">
        <div class="thread-scroll-container"><div data-turn-key><p>reply</p></div></div></main></div>`;
      install(theme("ambient"));
      const state = window.__CODEX_DREAM_SKIN_STATE__!;
      const flush = async () => { await Promise.resolve(); vi.advanceTimersByTime(150); };
      const passes = state.metrics.routePasses;
      const reads = state.metrics.layoutReads;
      document.querySelector("aside span")!.textContent = "updated";
      document.querySelector("main p")!.textContent = "stream";
      window.dispatchEvent(new Event("resize"));
      await flush();
      expect(state.metrics.routePasses).toBe(passes);
      expect(state.metrics.layoutReads).toBe(reads);

      const frame = document.querySelector("[data-app-shell-frame]")!;
      document.querySelector("main")!.remove();
      await flush();
      expect(root.dataset.dreamWindowWallpaper).toBe("thread");
      expect(root.dataset.dreamPage).toBe("thread");
      const gateChanges = new MutationObserver(() => {});
      gateChanges.observe(root, { attributes: true, attributeFilter: ["data-dream-shared-window"] });
      const replacement = document.createElement("main");
      replacement.setAttribute("data-app-shell-main-surface", "default");
      const backing = document.createElement("div");
      backing.setAttribute("data-app-shell-surface-backing", "true");
      frame.replaceChildren(backing, replacement);
      // React has committed but the observer/rAF has not assigned any skin classes.
      expect(replacement.className).toBe("");
      expect(getComputedStyle(backing).backgroundColor).toBe("rgba(0, 0, 0, 0)");
      expect(getComputedStyle(replacement).backgroundColor).toBe("rgba(0, 0, 0, 0)");
      await flush();
      expect(root.dataset.dreamWindowWallpaper).toBe("thread");
      replacement.innerHTML = '<div data-home-feed-composer><div data-codex-composer>Edit</div></div>';
      await flush();
      expect(root.dataset.dreamWindowWallpaper).toBe("home");
      expect(root.hasAttribute("data-dream-shared-window")).toBe(true);
      expect(frame.hasAttribute("data-dream-home-scrim")).toBe(true);
      // This diagnostic contains a page name. Selecting on it even by presence
      // invalidates descendant styles in Chromium on every home/thread switch.
      expect(css).not.toContain("[data-dream-window-wallpaper");
      expect(gateChanges.takeRecords()).toHaveLength(0);
      replacement.replaceChildren();
      await flush();
      expect(root.dataset.dreamWindowWallpaper).toBe("home");
      replacement.innerHTML = '<div data-home-feed-composer><form data-chatgpt-composer><div contenteditable="true"></div></form></div>';
      await flush();
      expect(root.hasAttribute("data-dream-window-wallpaper")).toBe(false);
      expect(root.hasAttribute("data-dream-shared-window")).toBe(false);
      expect(frame.hasAttribute("data-dream-home-scrim")).toBe(false);
      gateChanges.disconnect();
      replacement.innerHTML = '<div class="thread-scroll-container">chat</div>';
      await flush();
      expect(root.dataset.dreamWindowWallpaper).toBe("thread");
      replacement.setAttribute("data-app-shell-main-surface", "other");
      await flush();
      expect(root.hasAttribute("data-dream-window-wallpaper")).toBe(false);
      state.cleanup();
      expect(root.hasAttribute("data-dream-page")).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("在不同 frame 间切换时只给活动首页的窗体设置浅渐变，卸载后恢复", () => {
    document.documentElement.dataset.codexOs = "win32";
    const homeFrame = () => {
      const frame = document.createElement("div");
      frame.dataset.appShellFrame = "true";
      frame.innerHTML = '<main data-app-shell-main-surface="default"><div data-home-feed-composer><div data-codex-composer>Edit</div></div></main>';
      return frame;
    };
    const first = homeFrame();
    const second = homeFrame();
    second.hidden = true;
    document.body.replaceChildren(first, second);
    install();
    const state = window.__CODEX_DREAM_SKIN_STATE__!;
    expect(first.hasAttribute("data-dream-home-scrim")).toBe(true);
    expect(second.hasAttribute("data-dream-home-scrim")).toBe(false);

    first.hidden = true;
    second.hidden = false;
    state.ensure();
    expect(first.hasAttribute("data-dream-home-scrim")).toBe(false);
    expect(second.hasAttribute("data-dream-home-scrim")).toBe(true);
    expect(document.documentElement.dataset.dreamWindowWallpaper).toBe("home");
    state.cleanup();
    expect(document.querySelector("[data-dream-home-scrim], [data-dream-shared-window]")).toBeNull();
  });

  it("原生浅色 Windows 聊天显示同一幅暗主题壁纸，保留消息颜色和输入区", () => {
    const root = document.documentElement;
    root.className = "light";
    root.dataset.codexOs = "win32";
    document.body.innerHTML = `
      <style>
        [data-app-shell-frame] {background: linear-gradient(white, #eee)}
        [data-app-shell-surface-backing] {background: #fdfbfb}
        [data-app-shell-surface-backing]::after {box-shadow: 0 1px 2px black}
        main {--app-shell-content-fade: linear-gradient(white, transparent)}
        .text-primary {color:var(--color-text-primary)}
        .text-user-message {color:var(--color-text-user-message)}
        .bg-user-message {background-color:var(--color-background-user-message)}
        .MarkdownRoot {color:var(--color-text)}
        [data-composer-body] {background-color: #fdfbfb}
      </style>
      <div data-app-shell-frame="true">
        <div data-app-shell-surface-backing="true"></div>
        <div data-app-shell-header-toolbar><div class="text-default" data-control-group><button>工具</button></div></div>
        <div data-app-shell-focus-area><div class="text-default" data-control-group><button data-app-shell-workspace-layout-toggle>布局</button></div></div>
        <main data-app-shell-main-surface="default">
          <header><button class="text-primary">标题</button></header>
          <section class="thread-scroll-container"><div data-turn-key="turn">
            <div class="bg-user-message text-user-message"><p class="rich-text-user-turn">问题</p></div>
            <div data-response-update-turn><div data-markdown-text-style="assistant-message" class="MarkdownRoot"><p>回复</p></div></div>
            <article class="tool-preview"><div data-markdown-text-style="default" class="native-card-text">工具输出</div></article>
          </div></section>
          <div data-composer-surface-variant><div data-codex-composer class="ProseMirror"><p data-placeholder="发消息"></p></div></div>
        </main>
      </div>`;
    install();
    const main = document.querySelector("main")!;
    const frame = main.parentElement!;
    const backing = frame.firstElementChild!;
    const fixtureStyle = document.querySelector<HTMLStyleElement>("#codex-dream-skin-style")!;
    const rules = Array.from(fixtureStyle.sheet!.cssRules).filter((r): r is CSSStyleRule => "selectorText" in r);
    expect(root.dataset.dreamWindowWallpaper).toBe("thread");
    expect(root.dataset.dreamShell).toBe("dark");
    expect(root.classList.contains("light")).toBe(true);
    expect(rules.some(r => r.selectorText.endsWith(" body") && document.body.matches(r.selectorText) &&
      r.style.backgroundImage.includes("var(--dream-skin-art)"))).toBe(true);
    const frameScrims = rules.filter(r => r.selectorText.includes("[data-app-shell-frame") && frame.matches(r.selectorText)
      && (r.style.background || r.style.backgroundImage).includes("gradient("));
    expect(frameScrims.some(r => r.style.background.includes("--ds-task-immersive-edge"))).toBe(true);
    expect(getComputedStyle(main).getPropertyValue("--ds-window-pane-fill")).toBe("transparent");
    expect(getComputedStyle(backing).backgroundColor).toBe("rgba(0, 0, 0, 0)");
    expect(rules.some(r => r.selectorText.includes("::after") &&
      r.style.boxShadow === "none" && backing.matches(r.selectorText.replace("::after", "")))).toBe(true);
    expect(getComputedStyle(main).getPropertyValue("--app-shell-content-fade").trim()).toBe("none");
    expect(getComputedStyle(main).backgroundImage).not.toContain("url(");
    for (const [selector, token, expected] of [
      ["header", "--color-text-primary", "--ds-text"],
      ["[data-app-shell-header-toolbar]", "--color-text", "--ds-text"],
      ["[data-app-shell-workspace-layout-toggle]", "--color-icon-primary", "--ds-text"],
      [".bg-user-message", "--color-text-user-message", "--ds-text"],
      [".bg-user-message", "--color-background-user-message", "--ds-panel"],
      [".MarkdownRoot", "--color-text", "--ds-text"],
    ]) {
      expect(getComputedStyle(frame.querySelector(selector)!).getPropertyValue(token)).toContain(expected);
    }
    expect(getComputedStyle(main.querySelector(".native-card-text")!).getPropertyValue("--color-text")).not.toContain("--ds-text");
    const paintedPlaceholder = rules.find(r => r.selectorText.endsWith("[data-placeholder]::before") &&
      main.querySelector("[data-placeholder]")!.matches(r.selectorText.replace("::before", "")) &&
      r.style.color.includes("--ds-muted") && r.style.opacity === "1");
    expect(paintedPlaceholder).toBeDefined();
    const state = window.__CODEX_DREAM_SKIN_STATE__!;
    main.querySelector<HTMLElement>(".thread-scroll-container")!.hidden = true;
    state.ensure();
    expect(root.dataset.dreamWindowWallpaper).toBe("thread");
    main.hidden = true;
    frame.insertAdjacentHTML("beforeend", `<main data-app-shell-main-surface="default">
      <div data-home-feed-composer style="display:contents"><div data-composer-surface-variant="default">
        <div data-composer-body><div data-codex-composer class="ProseMirror"><p data-placeholder="随心输入"></p></div></div>
      </div></div></main>`);
    // The desktop caches the previous thread earlier in this same document.
    main.querySelector<HTMLElement>(".thread-scroll-container")!.hidden = false;
    const newHome = frame.lastElementChild!;
    state.ensure();
    expect(root.dataset.dreamWindowWallpaper).toBe("home");
    expect(newHome.classList.contains("dream-skin-home-shell")).toBe(true);
    expect(main.classList.contains("dream-skin-window-surface")).toBe(false);
    expect(newHome.querySelector(".dream-skin-home")).toBeNull();
    expect(rules.some(r => frame.matches(r.selectorText) && r.style.backgroundImage.includes("--ds-immersive-edge"))).toBe(true);
    const composerBody = newHome.querySelector("[data-composer-body]")!;
    expect(getComputedStyle(composerBody).getPropertyValue("--composer-editor-placeholder-opacity")).toBe("1");
    expect(rules.some(r => composerBody.matches(r.selectorText) && r.style.backgroundColor.includes("--ds-immersive-composer-solid"))).toBe(true);
    expect(newHome.querySelector("[data-placeholder]")!.matches(paintedPlaceholder!.selectorText.replace("::before", ""))).toBe(true);
    state.cleanup();
    expect(root.hasAttribute("data-dream-window-wallpaper")).toBe(false);
    expect(root.hasAttribute("data-dream-shared-window")).toBe(false);
    expect(frame.hasAttribute("data-dream-home-scrim")).toBe(false);
    expect(getComputedStyle(backing).backgroundColor).toBe("rgb(253, 251, 251)");
  });

  it.each([
    ["win32", "default", true, "banner", true],
    ["win32", "default", true, "off", false],
    ["win32", "default", false, "ambient", false],
    ["win32", "other", true, "ambient", false],
    ["darwin", "default", true, "ambient", false],
  ] as const)("壁纸适配范围 %s/%s/宽图 %s/%s", (os, surface, wide, mode, enabled) => {
    document.documentElement.dataset.codexOs = os;
    document.body.innerHTML = `<div data-app-shell-frame="true"><main data-app-shell-main-surface="${surface}"><div class="thread-scroll-container"></div></main></div>`;
    const config = theme(mode);
    config.artMetadata.wide = wide;
    install(config);
    expect(document.documentElement.hasAttribute("data-dream-window-wallpaper")).toBe(enabled);
  });

  it("让原生项目、聊天和顶栏导航使用主题文字色，同时保留禁用和弹层状态", () => {
    document.documentElement.dataset.codexOs = "win32";
    document.documentElement.className = "light";
    document.body.innerHTML = `
      <style>
        .text-default {color:rgba(26,28,31,.8)}
        button[data-color=secondary] {color:rgba(26,28,31,.49)}
        button:disabled {opacity:.4}
        [role=tooltip], [role=menu] {background:white;color:#1a1c1f}
      </style>
      <div data-app-shell-frame="true" data-app-shell-application-menu-bar="true">
        <div class="h-toolbar-sm"><div>
          <div data-control-group><button data-app-shell-sidebar-trigger="true" data-color="secondary"><svg id="toggle"></svg></button></div>
          <div data-control-group><button data-color="secondary"><svg id="back"></svg></button>
            <button id="forward" data-color="secondary" disabled><svg></svg></button></div>
        </div><div role="menubar"><button id="file-menu" role="menuitem">文件</button></div></div>
        <aside class="app-shell-left-panel" data-sidebar-navigation-root>
          <div data-app-action-sidebar-project-id="example" class="sidebar-item text-default"><span id="project" data-marquee-content><span>项目</span></span></div>
          <div data-app-action-sidebar-thread-row><button data-interactive-row-button><span id="chat" data-marquee-content><span>聊天</span></span></button></div>
        </aside>
        <main data-app-shell-main-surface="default"><div class="thread-scroll-container"></div></main>
      </div>
      <div role="tooltip">显示或隐藏侧边栏</div><div role="menu"><button role="menuitem">关闭</button></div>`;
    const config = theme();
    config.colors.text = "#ffffff";
    install(config);
    const style = document.querySelector<HTMLStyleElement>("#codex-dream-skin-style")!;
    const rules = Array.from(style.sheet!.cssRules).filter((r): r is CSSStyleRule =>
      "selectorText" in r && (r as CSSStyleRule).selectorText.includes("data-dream-shared-window"));
    const themedInk = (el: Element) => rules.some(rule =>
      el.matches(rule.selectorText) && rule.style.color === "var(--ds-text)");
    for (const id of ["toggle", "back", "file-menu", "project", "chat"]) {
      expect(themedInk(document.getElementById(id)!), id).toBe(true);
    }
    expect(getComputedStyle(document.getElementById("forward")!).opacity).toBe("0.4");
    const tooltip = document.querySelector("[role=tooltip]")!;
    expect(themedInk(tooltip)).toBe(false);
    expect(getComputedStyle(tooltip).color).toBe("rgb(26, 28, 31)");
    expect(themedInk(document.querySelector('[role="menu"] [role="menuitem"]')!)).toBe(false);
  });

  it("输入区按钮后代按确切的类名匹配，避免无关 class 变化使整棵子树重新计算样式", () => {
    install();
    const composer = document.querySelector(".composer-surface-chrome")!;
    composer.innerHTML = `<button class="control bg-token-foreground active"><span>发送</span></button>
      <button class="bg-token-foreground-muted"><span>模型</span></button><button><span>添加</span></button>`;
    const style = document.querySelector<HTMLStyleElement>("#codex-dream-skin-style")!;
    const rules = Array.from(style.sheet!.cssRules).filter((r): r is CSSStyleRule => "selectorText" in r);
    const controls = rules.find(r => r.selectorText.includes(".composer-surface-chrome") &&
      r.selectorText.endsWith(" *") && r.style.color.toLowerCase() === "currentcolor");
    expect(controls).toBeDefined();
    expect(Array.from(composer.querySelectorAll("button > span"), span => span.matches(controls!.selectorText)))
      .toEqual([false, true, true]);
    // An attribute selector on the button here invalidates descendants on any ancestor class change in Blink.
    expect(controls!.selectorText).toContain("button:not(.bg-token-foreground) *");
  });

  it("聊天和首页工具区继承输入框表面，聊天底部只清除原生壁纸遮罩", () => {
    document.documentElement.dataset.codexOs = "win32";
    const editor = `<div class="ComposerLayoutRoot" data-composer-surface-variant="default">
      <div data-composer-body><div data-codex-composer></div>
        <div data-composer-trailing-controls="true"><button class="stop">停止</button></div>
      </div></div>`;
    document.body.innerHTML = `
      <style>
        .ComposerLayoutRoot[data-composer-surface-variant="default"] {--composer-layout-surface-background:#fdfbfb}
        [data-composer-trailing-controls] {background-color:var(--composer-layout-surface-background)}
        .stop {background-color: #a02030}
      </style>
      <div data-app-shell-frame="true"><main data-app-shell-main-surface="default">
        <div class="thread-scroll-container"><div class="footer pointer-events-none">
          <div data-thread-scroll-footer="true"><div data-thread-composer-backdrop="true">
            <div data-codex-composer-root data-composer-placement="thread">${editor}</div>
          </div></div>
        </div><div class="other-footer"></div></div>
      </main></div>`;
    install();
    const main = document.querySelector("main")!;
    const surfaceVariable = "--composer-layout-surface-background";
    const composer = main.querySelector<HTMLElement>(".ComposerLayoutRoot")!;
    expect(getComputedStyle(composer).getPropertyValue(surfaceVariable)).toContain("--ds-immersive-composer-solid");
    const style = document.querySelector<HTMLStyleElement>("#codex-dream-skin-style")!;
    const rules = Array.from(style.sheet!.cssRules).filter((r): r is CSSStyleRule => "selectorText" in r);
    const footer = main.querySelector(".footer")!;
    const other = main.querySelector(".other-footer")!;
    for (const pseudo of ["::before", "::after"]) {
      expect(rules.some(r => r.style.background === "none" && r.selectorText.split(",").some(selector =>
        selector.trim().endsWith(pseudo) && footer.matches(selector.trim().slice(0, -pseudo.length)) &&
        !other.matches(selector.trim().slice(0, -pseudo.length))))).toBe(true);
    }
    expect(getComputedStyle(composer.querySelector(".stop")!).backgroundColor).toBe("rgb(160, 32, 48)");
    composer.dataset.composerDragActive = "";
    expect(getComputedStyle(composer).getPropertyValue(surfaceVariable)).not.toContain("--ds-immersive-composer-solid");
    main.innerHTML = `<div data-home-feed-composer>${editor}</div>`;
    window.__CODEX_DREAM_SKIN_STATE__!.ensure();
    expect(getComputedStyle(main.querySelector(".ComposerLayoutRoot")!).getPropertyValue(surfaceVariable)).toContain("--ds-immersive-composer-solid");
  });

  it("忽略隐藏主区域并保持新版任务页、首页和清理行为", () => {
    const { shell, overlay, route } = mountAttributeShell();
    const layout = vi.spyOn(shell, "getBoundingClientRect");
    install();
    expect(layout).toHaveBeenCalled();
    expect(document.querySelector(".dream-skin-home")).toBeNull();
    route.setAttribute("role", "main");
    route.querySelector(".thread-scroll-container")!.outerHTML = '<span data-testid="home-icon"></span>';
    window.__CODEX_DREAM_SKIN_STATE__!.ensure({ route: true });
    expect(route.classList.contains("dream-skin-home")).toBe(true);
    expect(shell.classList.contains("dream-skin-home-shell")).toBe(true);
    expect(overlay.querySelector(".dream-skin-home")).toBeNull();
    const style = document.querySelector<HTMLStyleElement>("#codex-dream-skin-style")!;
    expectScopedComposerStyle(style, shell, overlay);
    window.__CODEX_DREAM_SKIN_STATE__!.cleanup();
    expect(shell.className).toBe("");
    expect(shell.hasAttribute("data-app-shell-main-surface")).toBe(true);
    expect(shell.querySelector("[data-composer-surface-variant] > [data-codex-composer]")).not.toBeNull();
  });

  it("安装首页、整窗宽图状态和新版 utility bar", () => {
    document.querySelector('[role="main"]')!.insertAdjacentHTML("beforeend",
      '<div id="project-row"><div class="horizontal-scroll-fade-mask"><div class="group/project-selector"></div></div></div>');
    const result = install();

    expect(result).toMatchObject({
      installed: true,
      version: "1.2.0",
      themeId: "dream-default",
    });
    expect(document.documentElement.classList.contains("codex-dream-skin")).toBe(true);
    expect(document.documentElement.dataset.dreamShell).toBe("dark");
    expect(document.documentElement.dataset.dreamArtWide).toBe("true");
    expect(document.documentElement.dataset.dreamTaskMode).toBe("ambient");
    expect(document.documentElement.style.getPropertyValue("--dream-art-position")).toBe("76.00% 45.00%");
    expect(document.querySelector('[role="main"]')?.classList.contains("dream-skin-home")).toBe(true);
    expect(document.querySelector("main")?.classList.contains("dream-skin-home-shell")).toBe(true);
    expect(document.querySelector(".fixture_homeUtilityBar_test")?.classList.contains("dream-skin-home-utility")).toBe(true);
    expect(document.getElementById("project-row")?.classList.contains("dream-skin-project-row")).toBe(true);
    expect(document.getElementById("codex-dream-skin-style")?.textContent).toBe(css);
    expect(document.getElementById("codex-dream-skin-chrome")).not.toBeNull();
  });

  it("taskMode 缺省与 auto 自动选型，显式 off 才关闭", () => {
    document.querySelector('[role="main"]')!.innerHTML = `
      <div class="thread-scroll-container"></div>
      <div class="composer-surface-chrome"></div>
    `;

    install(theme());
    expect(document.documentElement.dataset.dreamTaskMode).toBe("ambient");
    expect(document.querySelector("main")?.classList.contains("dream-skin-home-shell")).toBe(false);

    install(theme("auto"));
    expect(document.documentElement.dataset.dreamTaskMode).toBe("ambient");

    install(theme("off"));
    expect(document.documentElement.dataset.dreamTaskMode).toBe("off");
  });

  it("完整清理原生状态、装饰节点和图片 URL", () => {
    install();
    const state = window.__CODEX_DREAM_SKIN_STATE__;

    expect(state?.cleanup()).toBe(true);
    expect(document.documentElement.classList.contains("codex-dream-skin")).toBe(false);
    expect(document.documentElement.hasAttribute("data-dream-art-wide")).toBe(false);
    expect(document.documentElement.style.getPropertyValue("--dream-skin-art")).toBe("");
    expect(document.querySelector(".dream-skin-home")).toBeNull();
    expect(document.querySelector(".dream-skin-home-utility")).toBeNull();
    expect(document.getElementById("codex-dream-skin-style")).toBeNull();
    expect(document.getElementById("codex-dream-skin-chrome")).toBeNull();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:dream-skin-art");
  });

  it("CSS 覆盖整窗首页、工具路由和输入区连续表面", () => {
    expect(css).toContain('[data-dream-art-wide="true"][data-dream-page="home"] body');
    expect(css).toContain("background-image: var(--dream-skin-art) !important");
    expect(css).toContain(".dream-skin-home-utility");
    expect(css).toContain(".composer-surface-chrome");
    expect(css).toContain('div.sticky:has(input[type="text"])');
    expect(css).toContain("main:is(.main-surface, [data-app-shell-main-surface]):not(.dream-skin-home-shell) [role=\"main\"]");
  });
});

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { expectScopedComposerStyle, mountAttributeShell } from "./theme-surfaces.fixture";

type ThemeEngineState = {
  ensure: () => void;
  cleanup: () => boolean;
  observer: MutationObserver;
  themeId: string;
  revision: string;
  layout: string;
  detectShellMode: () => string;
};

declare global {
  interface Window {
    __CODEX_NN_THEME_STATE__?: ThemeEngineState;
  }
}

const template = readFileSync(
  resolve("src-tauri/resources/theme-engine/renderer-inject.js"),
  "utf-8"
);
const engineCss = readFileSync(
  resolve("src-tauri/resources/theme-engine/nn-theme.css"),
  "utf-8"
);
const themeCss = engineCss;
const cdpSource = readFileSync(resolve("src-tauri/src/cdp.rs"), "utf-8");
const verifyScriptMatch = cdpSource.match(/const VERIFY_SCRIPT: &str = r#"([\s\S]*?)"#;/);
if (!verifyScriptMatch) throw new Error("无法读取 VERIFY_SCRIPT");
const verifyScript = verifyScriptMatch[1];

function manifest(layoutPreset = "standard", id = "engine-test") {
  return {
    schemaVersion: 1,
    id,
    name: "引擎测试主题",
    layoutPreset,
    brandSubtitle: "ENGINE TEST",
    tagline: "主题引擎测试",
    projectPrefix: "项目 · ",
    projectLabel: "选择项目",
    statusText: "ONLINE",
    quote: "TEST THE ENGINE",
    image: "background.png",
    appearance: ["azureNeon", "portalDimension"].includes(layoutPreset) ? "dark" :
      ["strawberryStarlight", "mikuFuture", "adventureAtlas"].includes(layoutPreset) ? "light" : "auto",
    art: {
      focusX: 0.74,
      focusY: 0.48,
      safeArea: "left",
      taskMode: "ambient"
    },
    artMetadata: {
      width: 1600,
      height: 900,
      ratio: 1600 / 900,
      wide: true,
      aspect: "wide",
      taskMode: "ambient"
    },
    colors: {
      background: "#071116",
      panel: "#0b1a20",
      panelAlt: "#10272c",
      accent: "#e25563",
      accentAlt: "#f07a86",
      secondary: "#f3a8af",
      highlight: "#c93d4c",
      text: "#f2fff7",
      muted: "#a7c2ba",
      line: "rgba(226, 85, 99, 0.32)"
    }
  };
}

function renderScript(
  layoutPreset = "standard",
  id = "engine-test",
  theme = manifest(layoutPreset, id),
  artDataUrl = "data:image/png;base64,aW1hZ2U="
): string {
  return template
    .replace("__CODEX_NN_THEME_CSS_JSON__", JSON.stringify(".codex-nn-theme { color: red; }"))
    .replace("__CODEX_NN_THEME_ART_JSON__", JSON.stringify(artDataUrl))
    .replace("__CODEX_NN_THEME_CONFIG_JSON__", JSON.stringify(theme))
    .replace("__CODEX_NN_THEME_VERSION_JSON__", JSON.stringify("test-version"))
    .replace("__CODEX_NN_THEME_REVISION_JSON__", JSON.stringify(`revision-${id}`));
}

function install(layoutPreset = "standard", id = "engine-test"): Record<string, unknown> {
  return window.eval(renderScript(layoutPreset, id)) as Record<string, unknown>;
}

function attachWallpaperCss(nativeCss = ""): HTMLStyleElement {
  const style = document.createElement("style");
  style.dataset.testThemeCss = "";
  // jsdom does not resolve custom properties inside layered background shorthands.
  style.textContent = nativeCss + engineCss
    .replaceAll("var(--nn-theme-art)", 'url("fixture-wallpaper.webp")')
    .replaceAll("var(--nn-art-position)", "50% 0%");
  document.head.append(style);
  return style;
}

async function flushEngineMutations(): Promise<void> {
  await Promise.resolve();
  await new Promise((resolve) => window.setTimeout(resolve, 0));
  await Promise.resolve();
}

beforeEach(() => {
  document.documentElement.className = "light";
  document.body.innerHTML = `
    <aside class="app-shell-left-panel"></aside>
    <main class="main-surface">
      <section role="main">
        <span data-testid="home-icon"></span>
        <div data-feature="game-source"></div>
        <div class="group/home-suggestions"><button>一</button><button>二</button></div>
        <div class="composer-surface-chrome"></div>
      </section>
    </main>
  `;
  let artSequence = 0;
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: vi.fn(() => `blob:theme-art-${++artSequence}`)
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: vi.fn()
  });
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    }))
  });
  Object.defineProperty(window, "requestAnimationFrame", {
    configurable: true,
    value: (callback: FrameRequestCallback) =>
      window.setTimeout(() => callback(performance.now()), 0)
  });
  Object.defineProperty(window, "cancelAnimationFrame", {
    configurable: true,
    value: (handle: number) => window.clearTimeout(handle)
  });
});

afterEach(() => {
  window.__CODEX_NN_THEME_STATE__?.cleanup();
  document.querySelectorAll("[data-test-theme-css]").forEach((node) => node.remove());
  document.documentElement.className = "";
  document.documentElement.removeAttribute("style");
  document.documentElement.removeAttribute("data-codex-os");
});

describe("主题注入引擎", () => {
  it("随缓存页面切换更新初音首页和侧栏，同时保留新版首页的原生布局", async () => {
    document.body.innerHTML = `
      <div id="cached" style="display:none">
        <aside class="app-shell-left-panel" data-app-shell-left-panel-appearance><button>New task</button></aside>
        <main data-app-shell-main-surface class="nn-theme-home-shell">
          <section class="nn-theme-home"><div class="thread-scroll-container"></div></section>
        </main>
      </div>
      <div id="current">
        <aside class="app-shell-left-panel" data-app-shell-left-panel-appearance><button>New task</button></aside>
        <main data-app-shell-main-surface>
          <section role="main">
            <span data-testid="home-icon"></span><div data-feature="game-source"></div>
            <div data-home-feed-composer style="display:contents"><div data-composer-surface-variant><div data-codex-composer></div></div></div>
          </section>
        </main>
      </div>`;
    const cached = document.getElementById("cached")!;
    const current = document.getElementById("current")!;
    const page = document.documentElement.dataset;
    const cachedButton = cached.querySelector("button")!;
    const currentButton = current.querySelector("button")!;

    Object.defineProperty(current.querySelector("[data-home-feed-composer]")!, "checkVisibility", { value: () => false });
    install("mikuFuture");
    expect(page.nnThemePage).toBe("home");
    expect(document.querySelector(".nn-theme-home, .nn-theme-home-shell")).toBeNull();
    expect(currentButton.dataset.nnSidebarItem).toBe("new-task");
    expect(cachedButton.dataset.nnSidebarItem).toBeUndefined();

    cached.style.display = "";
    current.hidden = true;
    await vi.waitFor(() => expect(page.nnThemePage).toBe("thread"));
    expect(cachedButton.dataset.nnSidebarItem).toBe("new-task");
    expect(currentButton.dataset.nnSidebarItem).toBeUndefined();

    cached.hidden = true;
    current.hidden = false;
    await vi.waitFor(() => expect(page.nnThemePage).toBe("home"));
    expect(document.querySelector(".nn-theme-home, .nn-theme-home-shell")).toBeNull();
    expect(current.querySelector("[data-home-feed-composer] [data-codex-composer]")).not.toBeNull();
    expect(currentButton.dataset.nnSidebarItem).toBe("new-task");
    expect(cachedButton.dataset.nnSidebarItem).toBeUndefined();
    window.__CODEX_NN_THEME_STATE__!.cleanup();
    expect(page.nnThemePage).toBeUndefined();
    expect(currentButton.dataset.nnSidebarItem).toBeUndefined();
  });

  it("将新版主题布局和输入区限制在应用主区域内", () => {
    const { shell, overlay, route } = mountAttributeShell();
    const layout = vi.spyOn(shell, "getBoundingClientRect");
    install();
    expect(layout).toHaveBeenCalled();
    expect(document.documentElement.dataset.nnThemePage).toBe("thread");
    route.querySelector(".thread-scroll-container")!.outerHTML = '<div data-feature="game-source"></div>';
    window.__CODEX_NN_THEME_STATE__!.ensure();
    expect(route.classList.contains("nn-theme-home")).toBe(true);
    expect(shell.classList.contains("nn-theme-home-shell")).toBe(true);
    expect(overlay.querySelector(".nn-theme-home")).toBeNull();
    const style = document.createElement("style");
    style.dataset.testThemeCss = "";
    style.textContent = engineCss;
    document.head.append(style);
    expectScopedComposerStyle(style, shell, overlay);
    window.__CODEX_NN_THEME_STATE__!.cleanup();
    expect(shell.className).toBe("");
    expect(shell.hasAttribute("data-app-shell-main-surface")).toBe(true);
    expect(shell.querySelector("[data-composer-surface-variant] > [data-codex-composer]")).not.toBeNull();
  });

  it("初音宽图聊天页在主区域绘制壁纸，局部底色只覆盖回复和工具项", () => {
    const { shell } = mountAttributeShell();
    const scroller = shell.querySelector(".thread-scroll-container")!;
    scroller.innerHTML = `
      <div data-local-conversation-item-target-ids><div data-response-update-turn></div></div>
      <div data-local-conversation-item-target-ids></div>`;
    const [replyWrapper, tool] = scroller.children;
    const reply = replyWrapper.firstElementChild!;
    const otherPane = document.createElement("main");
    otherPane.setAttribute("data-app-shell-main-surface", "");
    document.body.append(otherPane);
    install("mikuFuture");

    attachWallpaperCss();
    const page = document.documentElement.dataset;
    const clear = "rgba(0, 0, 0, 0)";
    for (const mode of ["ambient", "banner"]) {
      page.nnTaskMode = mode;
      expect(getComputedStyle(shell).backgroundImage).toContain("fixture-wallpaper.webp");
      expect(getComputedStyle(otherPane).backgroundImage).not.toContain("fixture-wallpaper.webp");
      expect(getComputedStyle(scroller).backgroundColor).toBe(clear);
      expect(getComputedStyle(replyWrapper).backgroundColor).toBe(clear);
      expect(getComputedStyle(reply).backgroundColor).toMatch(/^rgba\(250, 254, 255, 0\.\d+\)$/);
      expect(getComputedStyle(tool).backgroundColor).toBe(getComputedStyle(reply).backgroundColor);
    }
    for (const [mode, route, layout, wide] of [
      ["off", "thread", "miku-future", "true"],
      ["ambient", "home", "miku-future", "true"],
      ["ambient", "thread", "standard", "true"],
      ["ambient", "thread", "miku-future", "false"],
    ]) {
      Object.assign(page, { nnTaskMode: mode, nnThemePage: route, nnThemeLayout: layout, nnArtWide: wide });
      expect(getComputedStyle(shell).backgroundImage).not.toContain("fixture-wallpaper.webp");
      expect(getComputedStyle(reply).backgroundColor).toBe(clear);
      expect(getComputedStyle(tool).backgroundColor).toBe(clear);
    }
  });

  it("Windows 初音新版聊天和新建页共享窗口壁纸，离开受支持的页面时恢复", () => {
    const root = document.documentElement;
    root.dataset.codexOs = "win32";
    const flag = "data-nn-window-wallpaper";
    document.body.innerHTML = `
      <div data-app-shell-frame="true">
        <header><button>菜单</button></header>
        <div aria-hidden="true" data-app-shell-surface-backing="true"></div>
        <main data-app-shell-main-surface="default">
          <div class="thread-scroll-container"><div data-response-update-turn></div></div>
        </main>
      </div>`;
    const main = document.querySelector("main")!;
    const frame = main.parentElement!;
    const backing = frame.querySelector("[data-app-shell-surface-backing]")!;
    const thread = main.querySelector<HTMLElement>(".thread-scroll-container")!;
    const button = frame.querySelector("button")!;
    const style = attachWallpaperCss(`
      [data-app-shell-surface-backing] { background: white; }
      [data-app-shell-surface-backing]::after { box-shadow: 0 0 5px black; }
      main { --app-shell-content-fade: linear-gradient(white, transparent); }
    `);
    install("mikuFuture");
    const state = window.__CODEX_NN_THEME_STATE__!;
    expect(root.hasAttribute(flag)).toBe(true);
    const cssRules = Array.from(style.sheet!.cssRules).filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule);
    // jsdom gives the later Miku background shorthand precedence over the more specific body longhand.
    expect(cssRules.some(rule => rule.selectorText.endsWith(" body") &&
      rule.style.backgroundImage.includes("fixture-wallpaper.webp") && document.body.matches(rule.selectorText))).toBe(true);
    expect(["none", ""]).toContain(getComputedStyle(main).backgroundImage);
    expect(getComputedStyle(main).backgroundColor).toBe("rgba(0, 0, 0, 0)");
    expect(getComputedStyle(main).getPropertyValue("--app-shell-content-fade").trim()).toBe("none");
    expect(getComputedStyle(backing).backgroundColor).toBe("rgba(0, 0, 0, 0)");
    const shadowSuppressed = cssRules.some(rule =>
      rule.selectorText.includes("[data-app-shell-surface-backing") &&
      rule.selectorText.includes("::after") && backing.matches(rule.selectorText.replaceAll("::after", "")) &&
      (rule.style.boxShadow === "none" || rule.style.content === "none")
    );
    expect(shadowSuppressed).toBe(true);
    expect(getComputedStyle(thread.firstElementChild!).backgroundColor).toMatch(/^rgba\(250, 254, 255, 0\.\d+\)$/);
    expect(getComputedStyle(button).pointerEvents).not.toBe("none");

    thread.hidden = true;
    state.ensure();
    expect(root.hasAttribute(flag)).toBe(false);
    main.insertAdjacentHTML("beforeend", '<div data-home-feed-composer><div data-codex-composer></div></div>');
    state.ensure();
    expect(root.hasAttribute(flag)).toBe(true);
    frame.removeAttribute("data-app-shell-frame");
    state.ensure();
    expect(root.hasAttribute(flag)).toBe(false);
    expect(getComputedStyle(main).backgroundImage).toContain("fixture-wallpaper.webp");
    frame.dataset.appShellFrame = "true";
    state.ensure();
    expect(root.hasAttribute(flag)).toBe(true);
    expect(state.cleanup()).toBe(true);
    expect(root.hasAttribute(flag)).toBe(false);
  });

  it.each([
    ["win32", "mikuFuture", "default", true, "banner", true],
    ["darwin", "mikuFuture", "default", true, "ambient", false],
    ["win32", "azureNeon", "default", true, "ambient", false],
    ["win32", "mikuFuture", "other", true, "ambient", false],
    ["win32", "mikuFuture", "default", false, "ambient", false],
    ["win32", "mikuFuture", "default", true, "off", false],
  ] as const)("按平台 %s、布局 %s、主区 %s、宽图 %s 和会话模式 %s 选择壁纸层", (os, preset, surface, wide, mode, enabled) => {
    document.documentElement.dataset.codexOs = os;
    document.body.innerHTML = `<div data-app-shell-frame="true"><main data-app-shell-main-surface="${surface}"><div class="thread-scroll-container"></div></main></div>`;
    const config = manifest(preset);
    config.art.taskMode = mode;
    config.artMetadata.wide = wide;
    window.eval(renderScript(preset, "window-wallpaper-test", config));
    expect(document.documentElement.hasAttribute("data-nn-window-wallpaper")).toBe(enabled);
  });

  it("旧首页的输入组和工具栏样式不使用全局关系选择器", () => {
    expect(engineCss).not.toMatch(/div:has\(\s*>\s*div\s*>\s*:is\(\s*\.composer-surface-chrome\b/);
    expect(engineCss).not.toMatch(/div:has\(\s*>\s*\[data-composer-utility-bar-scroll-area\]\s*\)/);
  });

  it("为宽屏聊天页提供整窗背景和分层可读性表面", () => {
    expect(engineCss).toContain('[data-nn-art-wide="true"]');
    expect(engineCss).toContain("background-image: var(--nn-theme-art) !important");
    expect(engineCss).toContain("--nn-task-sidebar");
    expect(engineCss).toContain("--nn-immersive-composer");
    expect(engineCss).toContain(":has(main:is(.main-surface, [data-app-shell-main-surface]):not(.nn-theme-home-shell)) :is(.composer-surface-chrome, :where(main[data-app-shell-main-surface]) [data-composer-surface-variant])");
    expect(engineCss).toContain('[data-nn-theme-layout="strawberry-starlight"][data-nn-art-wide="true"]');
    expect(engineCss).toContain('[data-nn-theme-layout="azure-neon"] main:is(.main-surface, [data-app-shell-main-surface])');
    expect(engineCss).toContain('[data-nn-theme-layout="portal-dimension"] main:is(.main-surface, [data-app-shell-main-surface])');
    expect(engineCss).toContain(".nn-theme-portal-universes");
    expect(engineCss).toContain('button[class~="bg-token-bg-fog"]');
    expect(engineCss).toContain(':not([data-nn-theme-layout="dream-skin"])[data-nn-art-wide="true"]');
    expect(engineCss).toContain('.thread-scroll-container .bg-gradient-to-t.from-token-main-surface-primary');
    expect(engineCss).toContain('[class~="group/application-menu-top-bar"]');
    expect(engineCss).toContain('> :not(header.app-header-tint)');
    expect(engineCss).toContain('[data-nn-art-wide="true"][data-nn-theme-page="home"] body');
    expect(engineCss).toContain(".nn-theme-home-utility");
    expect(engineCss).toContain("background-image: none !important");
    expect(engineCss).toContain('data-nn-theme-layout="strawberry-starlight"][data-nn-art-wide="true"]');
    expect(engineCss).toContain("rgba(255, 245, 250, .88)");
  });

  it.each([
    ["standard", "standard", "light"],
    ["dreamSkin", "dream-skin", "light"],
    ["strawberryStarlight", "strawberry-starlight", "light"],
    ["azureNeon", "azure-neon", "dark"],
    ["mikuFuture", "miku-future", "light"],
    ["adventureAtlas", "adventure-atlas", "light"],
    ["portalDimension", "portal-dimension", "dark"]
  ])("映射 %s 布局并选择正确 Shell", (preset, layout, shell) => {
    const result = install(preset, `layout-${preset}`);

    expect(result).toMatchObject({ layout, shell });
    expect(document.documentElement.dataset.nnThemeLayout).toBe(layout);
    expect(document.documentElement.dataset.nnThemeShell).toBe(shell);
    expect(document.documentElement.dataset.nnThemePage).toBe("home");
  });

  it.each([
    ["dreamSkin", false],
    ["strawberryStarlight", true],
    ["azureNeon", true],
    ["mikuFuture", true],
    ["adventureAtlas", true],
    ["portalDimension", true]
  ])("%s 在新版首页 Portal 中保留行动卡", (preset, composedHome) => {
    document.body.innerHTML = `
      <aside class="app-shell-left-panel"></aside>
      <main class="main-surface">
        <section role="main">
          <div class="min-h-full">
            <div class="hero-row">
              <div id="hero-shell">
                <div><div><div data-feature="game-source"></div></div></div>
                <div id="suggestions-slot">
                  <section class="group/home-suggestions">
                    <div><button><span><span><svg></svg></span></span><span>行动一</span></button></div>
                  </section>
                </div>
              </div>
            </div>
            <div><div class="composer-surface-chrome"></div></div>
          </div>
        </section>
      </main>
    `;
    const style = document.createElement("style");
    style.dataset.testThemeCss = "true";
    style.textContent = themeCss;
    document.head.appendChild(style);

    install(preset, `portal-${preset}`);

    const route = document.querySelector('[role="main"]')!;
    const suggestions = document.querySelector(".group\\/home-suggestions")!;
    const slot = document.getElementById("suggestions-slot")!;
    expect(suggestions.classList.contains("nn-theme-suggestions")).toBe(true);
    expect(slot.classList.contains("nn-theme-suggestions-slot")).toBe(true);
    expect(route.classList.contains("nn-theme-home")).toBe(composedHome);
    expect(getComputedStyle(suggestions).zIndex).toBe("3");
    if (composedHome) {
      const heroStyle = getComputedStyle(document.getElementById("hero-shell")!);
      expect(heroStyle.zIndex).toBe("2");
      expect(heroStyle.overflow).toBe("visible");
      expect(getComputedStyle(slot).zIndex).toBe("3");

      const followUpArea = document.createElement("div");
      const followUpSlot = document.createElement("div");
      followUpArea.appendChild(followUpSlot);
      route.appendChild(followUpArea);
      followUpSlot.appendChild(suggestions);
      window.__CODEX_NN_THEME_STATE__?.ensure();
      expect(slot.classList.contains("nn-theme-suggestions-slot")).toBe(false);
      expect(followUpSlot.classList.contains("nn-theme-suggestions-slot")).toBe(false);
      expect(suggestions.classList.contains("nn-theme-suggestions")).toBe(true);
    } else {
      expect(getComputedStyle(suggestions.querySelector("button")!).borderRadius).toBe("18px");
    }
  });

  it.each([
    ["azureNeon", "rgb(105, 246, 229)"],
    ["portalDimension", "rgb(158, 255, 55)"]
  ])("%s 仅在旧首页标记输入组和对应工具栏并保留它们的样式", (preset, headingColor) => {
    const main = document.querySelector("main")!;
    main.setAttribute("data-app-shell-main-surface", "");
    const route = main.querySelector('[role="main"]')!;
    route.querySelector(".composer-surface-chrome")!.remove();
    for (const composer of ['class="composer-surface-chrome"', "data-composer-surface-variant"]) {
      route.insertAdjacentHTML("beforeend", `
        <div class="fixture-group">
          <section><i>当前项目</i></section>
          <div><div ${composer}><div data-codex-composer></div></div></div>
        </div>`);
    }
    route.insertAdjacentHTML("beforeend", `
      <div id="utility"><div data-composer-utility-bar-scroll-area><i>工具</i></div></div>
      <div id="unrelated"><section><div class="composer-surface-chrome"></div></section></div>
      <section id="other-utility"><div data-composer-utility-bar-scroll-area></div></section>`);
    const style = document.createElement("style");
    style.dataset.testThemeCss = "true";
    style.textContent = themeCss;
    document.head.appendChild(style);
    const composerGroup = ".nn-theme-home-composer-group";
    const utilityGroup = ".nn-theme-home-utility-group";
    const anyGroup = `${composerGroup}, ${utilityGroup}`;
    const groups = Array.from(route.querySelectorAll(".fixture-group"));
    const utility = document.getElementById("utility")!;

    install(preset);
    expect(Array.from(document.querySelectorAll(composerGroup))).toEqual(groups);
    for (const group of groups) {
      const header = group.firstElementChild!;
      expect(getComputedStyle(header).backgroundImage).toContain("linear-gradient(");
      expect(getComputedStyle(header).color).toBe(headingColor);
      expect(getComputedStyle(header.querySelector("i")!).color).toBe(headingColor);
    }
    expect(Array.from(document.querySelectorAll(utilityGroup))).toEqual(preset === "portalDimension" ? [utility] : []);
    if (preset === "portalDimension") {
      expect(getComputedStyle(utility).backgroundImage).toContain("linear-gradient(");
      expect(getComputedStyle(utility.querySelector("i")!).color).toBe("rgb(223, 249, 232)");
    }

    main.removeAttribute("data-app-shell-main-surface");
    window.__CODEX_NN_THEME_STATE__!.ensure();
    expect(Array.from(document.querySelectorAll(composerGroup))).toEqual([groups[0]]);
    main.setAttribute("data-app-shell-main-surface", "");
    const thread = route.appendChild(document.createElement("div"));
    thread.className = "thread-scroll-container";
    window.__CODEX_NN_THEME_STATE__!.ensure();
    expect(document.querySelector(anyGroup)).toBeNull();
    thread.remove();
    window.__CODEX_NN_THEME_STATE__!.ensure();
    expect(Array.from(document.querySelectorAll(composerGroup))).toEqual(groups);
    if (preset === "portalDimension") expect(utility.matches(utilityGroup)).toBe(true);
    expect(window.__CODEX_NN_THEME_STATE__!.cleanup()).toBe(true);
    expect(document.querySelector(anyGroup)).toBeNull();
    install("mikuFuture");
    expect(document.querySelector(anyGroup)).toBeNull();
  });

  it("Miku 预设标记侧栏入口并以几何中心定位行动卡图标", () => {
    document.body.innerHTML = `
      <aside class="app-shell-left-panel">
        <button>新建任务</button>
        <button>拉取请求</button>
        <button data-app-action-sidebar-section-toggle>项目</button>
        <div data-app-action-sidebar-thread-row>
          <span data-thread-title>验证主题任务</span>
        </div>
      </aside>
      <main class="main-surface">
        <section role="main">
          <span data-testid="home-icon"></span>
          <div data-feature="game-source"></div>
          <section class="group/home-suggestions">
            <button><span><span id="miku-action-icon"><svg></svg></span></span><span>行动</span></button>
          </section>
          <div class="composer-surface-chrome"></div>
        </section>
      </main>
    `;
    const style = document.createElement("style");
    style.dataset.testThemeCss = "true";
    style.textContent = themeCss;
    document.head.appendChild(style);

    install("mikuFuture", "miku-layout-test");

    expect(document.querySelector("button")?.dataset.nnSidebarItem).toBe("new-task");
    expect(document.querySelectorAll("button")[1]?.dataset.nnSidebarItem).toBe("pull-requests");
    expect(document.querySelectorAll("button")[2]?.dataset.nnSidebarSection).toBe("projects");
    expect(document.querySelector(".nn-miku-header-decor")).not.toBeNull();
    const threadRow = document.querySelector<HTMLElement>("[data-app-action-sidebar-thread-row]")!;
    expect(getComputedStyle(threadRow).paddingLeft).toBe("29px");
    const markerRule = [...style.sheet!.cssRules].find((rule) =>
      (rule as CSSStyleRule).selectorText?.endsWith("[data-app-action-sidebar-thread-row]::before")
    ) as CSSStyleRule;
    expect(markerRule.style.position).toBe("absolute");
    expect(markerRule.style.top).toBe("50%");
    expect(markerRule.style.transform).toBe("translateY(-50%)");
    const icon = document.querySelector<SVGElement>("#miku-action-icon > svg")!;
    expect(getComputedStyle(icon).position).toBe("absolute");
    expect(getComputedStyle(icon).left).toBe("50%");
    expect(getComputedStyle(icon).top).toBe("50%");
    expect(getComputedStyle(icon).transform).toContain("-50%");

    expect(window.__CODEX_NN_THEME_STATE__?.cleanup()).toBe(true);
    expect(document.querySelector("[data-nn-sidebar-item]")).toBeNull();
    expect(document.querySelector("[data-nn-sidebar-section]")).toBeNull();
  });

  it.each([
    ["strawberryStarlight", "strawberry-starlight", "light"],
    ["azureNeon", "azure-neon", "dark"],
    ["mikuFuture", "miku-future", "light"],
    ["adventureAtlas", "adventure-atlas", "light"],
    ["portalDimension", "portal-dimension", "dark"]
  ])("%s 从首页切到聊天页后保留原布局和装饰层", (preset, layout, shell) => {
    install(preset, `built-in-${preset}`);
    const route = document.querySelector('[role="main"]')!;

    expect(route.classList.contains("nn-theme-home")).toBe(true);
    expect(document.querySelector("main")?.classList.contains("nn-theme-home-shell")).toBe(true);
    expect(document.getElementById("codex-nn-theme-chrome")).not.toBeNull();
    expect(document.querySelector('[class^="nn-dream-"]')).toBeNull();

    route.innerHTML = `
      <div class="thread-scroll-container"></div>
      <div class="composer-surface-chrome"></div>
    `;
    window.__CODEX_NN_THEME_STATE__?.ensure();

    expect(document.documentElement.dataset.nnThemeLayout).toBe(layout);
    expect(document.documentElement.dataset.nnThemeShell).toBe(shell);
    expect(document.documentElement.dataset.nnThemePage).toBe("thread");
    expect(document.documentElement.dataset.nnTaskMode).toBe("ambient");
    expect(route.classList.contains("nn-theme-home")).toBe(false);
    expect(document.querySelector("main")?.classList.contains("nn-theme-home-shell")).toBe(false);
    expect(document.getElementById("codex-nn-theme-chrome")).not.toBeNull();
    expect(document.getElementById("codex-nn-theme-chrome")?.classList.contains("nn-theme-home-shell")).toBe(false);
    expect(document.querySelector('[class^="nn-dream-"]')).toBeNull();
  });

  it("冒险图鉴标记侧栏导航和对话，并在清理时完整撤销", () => {
    document.querySelector("aside")!.innerHTML = `
      <button aria-label="切换模式，当前模式：Codex"><span>Codex</span></button>
      <button><div><span><svg></svg></span><span class="text-fade-truncate">新建任务</span></div></button>
      <div data-app-action-sidebar-scroll>
        <section><div role="listitem"><div class="group" role="button">远行手记</div></div></section>
      </div>
    `;

    install("adventureAtlas", "adventure-sidebar-test");

    const sidebar = document.querySelector("aside")!;
    expect(sidebar.classList.contains("nn-adventure-sidebar")).toBe(true);
    expect(sidebar.querySelector('[data-nn-adventure-brand="true"]')).not.toBeNull();
    expect(sidebar.querySelector('[data-nn-adventure-icon="＋"]')).not.toBeNull();
    expect(sidebar.querySelector('[data-nn-adventure-thread="true"]')).not.toBeNull();
    expect(sidebar.querySelector('[data-nn-adventure-section="0"]')).not.toBeNull();
    expect(document.querySelectorAll(".nn-adventure-frame")).toHaveLength(1);
    expect(document.querySelectorAll(".nn-adventure-windrose")).toHaveLength(1);

    window.__CODEX_NN_THEME_STATE__?.ensure();
    expect(document.querySelectorAll(".nn-adventure-frame")).toHaveLength(1);
    window.__CODEX_NN_THEME_STATE__?.cleanup();
    expect(sidebar.classList.contains("nn-adventure-sidebar")).toBe(false);
    expect(sidebar.querySelector("[data-nn-adventure-brand]")).toBeNull();
    expect(sidebar.querySelector("[data-nn-adventure-nav]")).toBeNull();
    expect(sidebar.querySelector("[data-nn-adventure-thread]")).toBeNull();
    expect(sidebar.querySelector("[data-nn-adventure-section]")).toBeNull();
  });

  it("安装主题并通过重复 ensure 保持单一装饰层", () => {
    const result = install();
    const state = window.__CODEX_NN_THEME_STATE__;

    expect(result).toMatchObject({ installed: true, themeId: "engine-test", layout: "standard" });
    expect(result.revision).toBe("revision-engine-test");
    expect(document.documentElement.classList.contains("codex-nn-theme")).toBe(true);
    expect(document.documentElement.dataset.nnThemeShell).toBe("light");
    expect(document.documentElement.dataset.nnArtWide).toBe("true");
    expect(document.documentElement.dataset.nnArtSafeArea).toBe("left");
    expect(document.documentElement.dataset.nnTaskMode).toBe("ambient");
    expect(document.documentElement.style.getPropertyValue("--nn-art-position")).toBe("74.00% 48.00%");
    expect(document.getElementById("codex-nn-theme-style")?.textContent).toContain("color: red");
    expect(document.querySelector('[role="main"]')?.classList.contains("nn-theme-home")).toBe(true);
    expect(document.querySelector(".nn-theme-brand b")?.textContent).toBe("引擎测试主题");

    state?.ensure();
    state?.ensure();
    expect(document.querySelectorAll("#codex-nn-theme-chrome")).toHaveLength(1);
    expect(document.querySelectorAll("#codex-nn-theme-style")).toHaveLength(1);
  });

  it("taskMode 缺省与 auto 自动选型，只有 off 关闭聊天页主题图", () => {
    const theme = manifest("standard", "task-mode-default");
    delete (theme.art as { taskMode?: string }).taskMode;
    window.eval(renderScript("standard", "task-mode-default", theme));

    expect(document.documentElement.dataset.nnTaskMode).toBe("ambient");

    window.eval(renderScript("standard", "task-mode-auto", {
      ...theme,
      id: "task-mode-auto",
      art: { ...theme.art, taskMode: "auto" }
    }));
    expect(document.documentElement.dataset.nnTaskMode).toBe("ambient");

    window.eval(renderScript("standard", "task-mode-off", {
      ...theme,
      id: "task-mode-off",
      art: { ...theme.art, taskMode: "off" }
    }));
    expect(document.documentElement.dataset.nnTaskMode).toBe("off");
  });

  it("Dream Skin 自动跟随原生外观并完整清理", () => {
    document.documentElement.className = "dark";
    install("dreamSkin", "dream-test");
    const state = window.__CODEX_NN_THEME_STATE__;

    expect(state?.layout).toBe("dream-skin");
    expect(document.documentElement.dataset.nnThemeShell).toBe("dark");
    expect(document.documentElement.dataset.nnThemePage).toBe("home");
    expect(document.querySelector(".nn-theme-home")).toBeNull();
    expect(document.querySelector("main")?.classList.contains("nn-theme-home-shell")).toBe(false);
    expect(document.getElementById("codex-nn-theme-chrome")).toBeNull();
    expect(state?.cleanup()).toBe(true);
    expect(document.documentElement.classList.contains("codex-nn-theme")).toBe(false);
    expect(document.documentElement.hasAttribute("data-nn-theme-page")).toBe(false);
    expect(document.getElementById("codex-nn-theme-style")).toBeNull();
    expect(document.getElementById("codex-nn-theme-chrome")).toBeNull();
    expect(document.querySelector(".nn-theme-home")).toBeNull();
    expect(document.documentElement.hasAttribute("data-nn-art-wide")).toBe(false);
    expect(document.documentElement.style.getPropertyValue("--nn-art-position")).toBe("");
  });

  it("重新注入时断开旧观察器并撤销旧图片 URL", () => {
    install("standard", "first-theme");
    const previous = window.__CODEX_NN_THEME_STATE__;
    const disconnect = vi.spyOn(previous!.observer, "disconnect");

    install("standard", "second-theme");

    expect(disconnect).toHaveBeenCalledOnce();
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:theme-art-1");
    expect(window.__CODEX_NN_THEME_STATE__?.themeId).toBe("second-theme");
    expect(document.querySelectorAll("#codex-nn-theme-chrome")).toHaveLength(1);
    expect(previous?.cleanup()).toBe(false);
  });

  it("关键路由节点变化时不等待动画帧就更新布局", async () => {
    install("azureNeon", "route-test");
    await flushEngineMutations();
    const requestFrame = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation(() => 991);

    const route = document.querySelector('[role="main"]')!;
    route.innerHTML = '<div class="thread-scroll-container"></div>';
    await Promise.resolve();

    expect(route.classList.contains("nn-theme-home")).toBe(false);
    expect(document.querySelector("main")?.classList.contains("nn-theme-home-shell")).toBe(false);
    expect(document.documentElement.dataset.nnThemePage).toBe("thread");
    expect(requestFrame).not.toHaveBeenCalled();
  });

  it("新主题图片无效时保留当前主题", () => {
    install("standard", "active-theme");
    const previous = window.__CODEX_NN_THEME_STATE__;
    const style = document.getElementById("codex-nn-theme-style");

    expect(() => window.eval(renderScript(
      "dreamSkin",
      "invalid-theme",
      manifest("dreamSkin", "invalid-theme"),
      "not-a-data-url"
    ))).toThrow("Invalid theme art data URL");

    expect(window.__CODEX_NN_THEME_STATE__).toBe(previous);
    expect(document.getElementById("codex-nn-theme-style")).toBe(style);
    expect(document.documentElement.dataset.nnThemeLayout).toBe("standard");
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
  });

  it("Dream Skin 在新版首页缺少 role 和 home icon 时仍保留原生布局", () => {
    const route = document.querySelector("section")!;
    route.removeAttribute("role");
    route.querySelector('[data-testid="home-icon"]')?.remove();
    const originalClassName = route.className;
    const originalStyle = route.getAttribute("style");

    install("dreamSkin", "native-home-test");

    expect(document.documentElement.dataset.nnThemePage).toBe("home");
    expect(document.querySelector("main")?.classList.contains("nn-theme-home-shell")).toBe(false);
    expect(document.querySelector(".nn-theme-home")).toBeNull();
    expect(route.className).toBe(originalClassName);
    expect(route.getAttribute("style")).toBe(originalStyle);
  });

  it.each([
    "standard",
    "strawberryStarlight",
    "azureNeon",
    "mikuFuture",
    "adventureAtlas",
    "portalDimension"
  ])(
    "%s 在新版首页缺少 role 时仍完整应用 Hero 状态",
    (preset) => {
      const route = document.querySelector("section")!;
      route.removeAttribute("role");

      install(preset, `roleless-${preset}`);

      expect(document.documentElement.dataset.nnThemePage).toBe("home");
      expect(route.classList.contains("nn-theme-home")).toBe(true);
      expect(document.querySelector("main")?.classList.contains("nn-theme-home-shell")).toBe(true);
    }
  );

  it("Dream Skin 在首页没有建议卡时仍识别页面状态", () => {
    document.querySelector(".group\\/home-suggestions")?.remove();

    install("dreamSkin", "home-without-suggestions-test");

    expect(document.documentElement.dataset.nnThemePage).toBe("home");
    expect(document.querySelector("main")?.classList.contains("nn-theme-home-shell")).toBe(false);
    expect(document.querySelector(".nn-theme-home")).toBeNull();
  });

  it("切换到 Dream Skin 时清除旧版 Hero 状态", () => {
    install("standard", "legacy-hero-test");
    expect(document.querySelector(".nn-theme-home")).not.toBeNull();

    install("dreamSkin", "native-wallpaper-test");

    expect(document.querySelector(".nn-theme-home")).toBeNull();
    expect(document.querySelector("main")?.classList.contains("nn-theme-home-shell")).toBe(false);
    expect(document.documentElement.dataset.nnThemePage).toBe("home");
    expect(document.querySelectorAll("#codex-nn-theme-style")).toHaveLength(1);
    expect(document.querySelectorAll("#codex-nn-theme-chrome")).toHaveLength(0);
  });

  it("Dream Skin 在 composer 暂时卸载时不会误判为任务页", () => {
    document.querySelector(".composer-surface-chrome")?.remove();

    install("dreamSkin", "home-without-composer-test");

    expect(document.documentElement.dataset.nnThemePage).toBe("home");
    expect(document.querySelector(".nn-theme-home")).toBeNull();
    expect(document.querySelector("main")?.classList.contains("nn-theme-home-shell")).toBe(false);
  });

  it("Dream Skin CSS 不包含原生布局几何重排", () => {
    const start = themeCss.indexOf("/* Dream Skin keeps Codex geometry native");
    const end = themeCss.indexOf("/* 三个内置主题共享原生布局", start);
    const dreamSkinCss = themeCss.slice(start, end);

    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    expect(dreamSkinCss).toContain("var(--nn-theme-art)");
    expect(dreamSkinCss).toContain('data-nn-theme-page="thread"');
    expect(dreamSkinCss).not.toMatch(
      /^\s*(?:position|inset|top|right|bottom|left|width|height|min-width|max-width|min-height|max-height|margin|padding|overflow|display|flex|grid-template)\s*:/m
    );
  });

  it("旧 Dream Skin fallback 的聊天页缺省使用自动主题图", () => {
    const route = document.querySelector('[role="main"]')!;
    route.innerHTML = `
      <div class="thread-scroll-container"></div>
      <div class="composer-surface-chrome"></div>
    `;
    const theme = manifest("dreamSkin", "dream-task-off");
    delete (theme.art as { taskMode?: string }).taskMode;

    window.eval(renderScript("dreamSkin", "dream-task-off", theme));

    expect(document.documentElement.dataset.nnThemePage).toBe("thread");
    expect(document.documentElement.dataset.nnTaskMode).toBe("ambient");
    expect(document.querySelector(".nn-theme-home")).toBeNull();
    expect(document.getElementById("codex-nn-theme-chrome")).toBeNull();
    expect(themeCss).toContain('[data-nn-theme-page="thread"][data-nn-task-mode="ambient"]');
    expect(themeCss).toMatch(
      /\[data-nn-theme-layout="dream-skin"\] body::before \{\s*content: none !important;/
    );
  });

  it("Dream Skin ambient 聊天页使用原生整窗壁纸", () => {
    const route = document.querySelector('[role="main"]')!;
    route.innerHTML = `
      <div class="thread-scroll-container"></div>
      <div class="composer-surface-chrome"></div>
    `;

    install("dreamSkin", "dream-task-ambient");

    expect(document.documentElement.dataset.nnThemePage).toBe("thread");
    expect(document.documentElement.dataset.nnTaskMode).toBe("ambient");
    expect(document.querySelector("main")?.classList.contains("nn-theme-home-shell")).toBe(false);
    expect(document.getElementById("codex-nn-theme-chrome")).toBeNull();
    expect(themeCss).toContain('[data-nn-theme-page="thread"][data-nn-task-mode="ambient"]');
    expect(themeCss).toContain("background-position: center, var(--nn-art-position) !important");
  });

  it("Dream Skin 透明化全高分栏表面但不影响局部控件", () => {
    document.documentElement.className = "codex-nn-theme";
    document.documentElement.dataset.nnThemeLayout = "dream-skin";
    document.documentElement.dataset.nnThemePage = "home";
    const style = document.createElement("style");
    style.dataset.testThemeCss = "true";
    style.textContent = `
      .bg-token-main-surface-primary { background: rgb(250, 250, 250); }
      ${themeCss}
    `;
    document.head.appendChild(style);
    document.querySelector("main")!.innerHTML = `
      <div><aside><div><div id="absolute-pane" class="absolute bg-token-main-surface-primary"></div></div></aside></div>
      <div><div id="full-height-pane" class="isolate h-full bg-token-main-surface-primary"></div></div>
      <button id="local-control" class="bg-token-main-surface-primary">控件</button>
    `;

    expect(getComputedStyle(document.getElementById("absolute-pane")!).backgroundColor).toBe(
      "rgba(0, 0, 0, 0)"
    );
    expect(getComputedStyle(document.getElementById("full-height-pane")!).backgroundColor).toBe(
      "rgba(0, 0, 0, 0)"
    );
    expect(getComputedStyle(document.getElementById("local-control")!).backgroundColor).toBe(
      "rgb(250, 250, 250)"
    );
  });

  it("CDP 验证 Dream Skin 无装饰层，并拒绝页面状态不一致", () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
      x: 0,
      y: 0,
      top: 0,
      right: 100,
      bottom: 50,
      left: 0,
      width: 100,
      height: 50,
      toJSON: () => ({})
    } as DOMRect);
    install("dreamSkin", "verify-native-dream");

    const valid = window.eval(verifyScript) as { pass: boolean };
    expect(valid.pass).toBe(true);

    document.documentElement.dataset.nnThemePage = "thread";
    const stale = window.eval(verifyScript) as { pass: boolean };
    expect(stale.pass).toBe(false);
  });

  it("CDP 验证拒绝组合任务页残留的 Hero 状态", () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
      x: 0,
      y: 0,
      top: 0,
      right: 100,
      bottom: 50,
      left: 0,
      width: 100,
      height: 50,
      toJSON: () => ({})
    } as DOMRect);
    const route = document.querySelector('[role="main"]')!;
    route.innerHTML = `
      <div><div><div></div></div></div>
      <span data-testid="home-icon"></span>
      <div data-feature="game-source"></div>
      <div class="group/home-suggestions"><button>一</button><button>二</button></div>
      <div class="composer-surface-chrome"></div>
    `;
    install("standard", "verify-composed-layout");
    const chrome = document.getElementById("codex-nn-theme-chrome")!;
    chrome.style.pointerEvents = "none";
    expect((window.eval(verifyScript) as { pass: boolean }).pass).toBe(true);

    route.appendChild(Object.assign(document.createElement("div"), { className: "thread-scroll-container" }));
    document.documentElement.dataset.nnThemePage = "thread";
    expect((window.eval(verifyScript) as { pass: boolean }).pass).toBe(false);
  });

  it("CDP 验证允许非任务工具页没有输入框", () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
      x: 0,
      y: 0,
      top: 0,
      right: 100,
      bottom: 50,
      left: 0,
      width: 100,
      height: 50,
      toJSON: () => ({})
    } as DOMRect);
    document.querySelector('[role="main"]')!.innerHTML = "<div>工具页</div>";
    const config = manifest("standard", "verify-tool-route");
    config.art.taskMode = "off";
    window.eval(renderScript("standard", "verify-tool-route", config));
    document.getElementById("codex-nn-theme-chrome")!.style.pointerEvents = "none";

    const result = window.eval(verifyScript) as {
      pass: boolean;
      composer: boolean;
      composerRequired: boolean;
    };
    expect(result.composer).toBe(false);
    expect(result.composerRequired).toBe(false);
    expect(result.pass).toBe(true);
  });

  it("稳定 DOM 上重复 ensure 不会触发观察器回环", async () => {
    install("strawberryStarlight", "stable-test");
    await flushEngineMutations();
    const requestFrame = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation(() => 992);
    const rootClassWrites = new MutationObserver(() => {});
    rootClassWrites.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    window.__CODEX_NN_THEME_STATE__?.ensure();
    const writes = rootClassWrites.takeRecords();
    rootClassWrites.disconnect();
    expect(writes).toHaveLength(0);
    await Promise.resolve();

    expect(requestFrame).not.toHaveBeenCalled();
    expect(document.querySelectorAll("#codex-nn-theme-chrome")).toHaveLength(1);
  });

  it("多元宇宙预设标记原生侧栏并完整清理附加装饰", () => {
    document.body.innerHTML = `
      <aside class="app-shell-left-panel">
        <nav>
          <button>新建任务</button>
          <div data-app-action-sidebar-section-heading="Projects">
            <div class="group/nav-section-title">
              <button data-app-action-sidebar-section-toggle><span>项目</span></button>
            </div>
            <div><span>没有项目</span></div>
          </div>
          <section data-app-action-sidebar-section-heading="Tasks">
            <div class="group/nav-section-title">
              <button data-app-action-sidebar-section-toggle><span>任务</span></button>
            </div>
            <div role="button" class="group relative">测试任务</div>
          </section>
        </nav>
      </aside>
      <main class="main-surface">
        <section role="main">
          <span data-testid="home-icon"></span>
          <div data-feature="game-source"></div>
          <div class="group/home-suggestions"><button>行动</button></div>
          <div class="composer-surface-chrome"></div>
        </section>
      </main>
    `;

    install("portalDimension", "portal-sidebar-test");
    window.__CODEX_NN_THEME_STATE__?.ensure();

    expect(document.documentElement.dataset.nnThemeLayout).toBe("portal-dimension");
    expect(document.querySelector('[data-nn-portal-nav="new"]')).not.toBeNull();
    expect(document.querySelector('[data-nn-portal-section="universes"]')).not.toBeNull();
    expect(document.querySelector('[data-nn-portal-section="missions"]')).not.toBeNull();
    expect(document.querySelector('[data-nn-portal-item="mission"]')).not.toBeNull();
    expect(document.querySelectorAll(".nn-theme-portal-universes")).toHaveLength(1);
    expect(document.querySelector(".nn-theme-portal-mark")?.textContent).toBe("◉");

    expect(window.__CODEX_NN_THEME_STATE__?.cleanup()).toBe(true);
    expect(document.querySelector(".nn-theme-portal-universes")).toBeNull();
    expect(document.querySelector("[data-nn-portal-nav]")).toBeNull();
    expect(document.querySelector("[data-nn-portal-section]")).toBeNull();
    expect(document.querySelector("[data-nn-portal-item]")).toBeNull();
  });
});

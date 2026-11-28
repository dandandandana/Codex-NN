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

function mountMikuPage(route: "home" | "thread") {
  const page = document.implementation.createHTMLDocument();
  page.documentElement.className = "codex-nn-theme";
  page.documentElement.dataset.nnThemePage = route;
  page.documentElement.dataset.nnArtWide = "true";
  const artUrl = "blob:app://-/miku-art";
  page.body.innerHTML = `
    <style id="codex-nn-theme-style"></style>
    <div id="codex-nn-theme-chrome" style="pointer-events:none"></div>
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
  const verify = new Function("document", "window", "getComputedStyle", `return ${verification}`);
  const state = { __CODEX_NN_THEME_STATE__: { layout: "miku-future", artUrl } };
  const check = () => verify(page, state, (element: HTMLElement) => element.style);
  return { page, surface, artUrl, check };
}

it("checks the active Miku new-chat surface for its own wallpaper", () => {
  const { surface, artUrl, check } = mountMikuPage("home");
  const wrapper = surface.querySelector("[data-home-feed-composer]")!;
  Object.defineProperty(wrapper, "getBoundingClientRect", { value: () => new DOMRect(0, 0, 0, 0) });

  expect(check()).toMatchObject({ actualPage: "home", nativeHome: true, composer: true, immersiveHome: false, pass: false });
  surface.style.backgroundImage = 'url("blob:app://-/another-theme")';
  expect(check().pass).toBe(false);
  surface.style.backgroundImage = `linear-gradient(transparent, transparent), url("${artUrl}")`;
  expect(check()).toMatchObject({ immersiveHome: true, pass: true });
});

it.each(["ambient", "banner"])("checks the current art on the visible modern Miku %s conversation", mode => {
  const { page, surface, artUrl, check } = mountMikuPage("thread");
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
  const { page, surface, artUrl, check } = mountMikuPage("thread");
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

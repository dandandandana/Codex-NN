import { expect } from "vitest";

export function mountAttributeShell() {
  document.body.innerHTML = `
    <main hidden>
      <section role="main"><span data-testid="home-icon"></span></section>
      <div data-composer-surface-variant><div data-codex-composer></div></div>
    </main>
    <aside class="app-shell-left-panel" data-app-shell-left-panel-appearance></aside>
    <main data-app-shell-main-surface>
      <section>
        <div class="thread-scroll-container"></div>
        <div data-composer-surface-variant><div data-codex-composer></div></div>
      </section>
    </main>`;
  const shell = document.querySelector<HTMLElement>("main[data-app-shell-main-surface]")!;
  const overlay = document.querySelector<HTMLElement>("main[hidden]")!;
  return { shell, overlay, route: shell.querySelector("section")! };
}

export function expectScopedComposerStyle(style: HTMLStyleElement, shell: HTMLElement, overlay: HTMLElement) {
  const selector = "[data-composer-surface-variant]";
  const rules = Array.from(style.sheet!.cssRules).filter((rule): rule is CSSStyleRule =>
    "selectorText" in rule && String(rule.selectorText).includes(selector) &&
    !String(rule.selectorText).includes("::")
  );
  const composer = shell.querySelector(selector)!;
  const overlayComposer = overlay.querySelector(selector)!;
  expect(rules.some(rule => composer.matches(rule.selectorText))).toBe(true);
  expect(rules.some(rule => overlayComposer.matches(rule.selectorText))).toBe(false);
}

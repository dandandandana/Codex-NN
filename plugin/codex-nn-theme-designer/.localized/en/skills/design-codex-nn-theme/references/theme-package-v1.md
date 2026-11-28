# Codex NN schema v1

A theme ZIP root may contain only `theme.json` and one local image. Directories, CSS, JavaScript, remote assets, and encrypted files are forbidden. Fields shared with Dream Skin follow Dream Skin schema v1 semantics; `layoutPreset` is a Codex NN extension.

## Manifest

```json
{
  "schemaVersion": 1,
  "id": "example-theme",
  "name": "Example Theme",
  "layoutPreset": "standard",
  "brandSubtitle": "CODEX NN",
  "tagline": "Turn a favorite scene into an interactive Codex workspace.",
  "projectPrefix": "Choose project · ",
  "projectLabel": "◉  Choose a project",
  "statusText": "THEME ONLINE",
  "quote": "MAKE SOMETHING WONDERFUL",
  "image": "background.webp",
  "appearance": "auto",
  "art": {
    "focusX": 0.72,
    "focusY": 0.45,
    "safeArea": "left",
    "taskMode": "ambient"
  },
  "colors": {
    "background": "#071116",
    "panel": "#0b1a20",
    "panelAlt": "#10272c",
    "accent": "#e25563",
    "accentAlt": "#f07a86",
    "secondary": "#f3a8af",
    "highlight": "#c93d4c",
    "text": "#f2fff7",
    "muted": "#a7c2ba",
    "line": "rgba(226, 85, 99, 0.32)"
  }
}
```

## Field Limits

- `schemaVersion` must be the number `1`.
- `id` is at most 80 characters, starts with a lowercase letter, and contains only lowercase letters, digits, and hyphens.
- `name` is required and at most 80 characters. `tagline` is at most 160 characters. Other text fields are at most 80 characters.
- `appearance` accepts `auto | light | dark`. Prefer `auto` unless the layout requires a specific appearance.
- `art.focusX` and `art.focusY` use `0..1`; `safeArea` accepts `auto | left | right | center | none`; `taskMode` accepts `auto | ambient | banner | off`. Missing and `auto` select behavior from image proportions. Only explicit `off` disables the chat-page image.
- `colors` may be omitted or may override a subset. Remaining colors are derived locally from the background. Explicit colors accept only `#RRGGBB`, `rgb(...)`, or `rgba(...)`.
- Images may be PNG, JPEG, or WebP, at most 16 MB, no more than 16,384 pixels on either edge, and no more than 50 million total pixels.
- The complete ZIP is at most 20 MB and uses Stored or Deflate compression.

For a new design, prefer a clean 16:9 background. Put the subject on one side and reserve a low-detail area for text. Wide images render once across the new-conversation page and can extend below the sidebar and main content on chat pages, with translucent surfaces above them to preserve text contrast. Preserve artist credit when the user designates an existing artwork.

## Desktop verification

- Use `codex_nn_install_theme` for a new theme or `codex_nn_update_theme` for an existing theme with the same ID. Switch with `codex_nn_activate_theme` and reapply with `codex_nn_apply_theme` if needed. If a call times out, check installation, the current theme, and CDP session state with `codex_nn_list_themes` or `codex_nn_diagnose`. Use those results and the live window to decide which step needs a retry. If packaging times out, first inspect whether a complete ZIP already exists at the requested path.
- Inspect the actual Codex Desktop window managed by Codex NN. When using a live screenshot, include the native title bar, sidebar, and main content. Check that the wallpaper is visible in the intended regions, including behind the main content, and continues cleanly across the top and sidebar. Check the configured chat treatment, whether full-window, banner, or off. Verify that the composer toolbar and lower edge use the theme's surface color, with no stray white edge in dark themes. Check that message and composer text, sidebar project names, and the upper-left sidebar toggle, back, and forward icons are legible, with the native visual distinction between enabled and disabled controls.
- Start with the user's current appearance. Open an existing chat from the new-conversation page and return, preferring a long chat when available. Open and close the sidebar, then switch away from the window and back. Watch for an exposed backing or a delay before the destination appears. Preserve drafts and restore the original chat, scroll position, and sidebar state. When investigating occlusion or text contrast in a dark theme, also check it over the native light host.

### Navigation stalls or background flashes

- Record the layout preset, host appearance, and running theme-engine version. For a flash, inspect the actual transition frames, native main pane, and backing. The backing can briefly cover a wallpaper whose URL is still present. For faint text or icons, check contrast over the lightest and darkest parts of their actual surface, including placeholders and disabled controls.
- For visible stalls, repeat the comparison in the same window and long chat with the same starting sidebar state. Time each direction separately from click until the destination appears, including opening and closing the sidebar. Report medians when comparing a fix. Use a performance trace to distinguish image decoding, style recalculation, layout, and paint. Adjust the image for this issue only when decoding or resource loading accounts for most of the delay.
- If the trace points to the renderer or several themes reproduce the issue with the same preset, hand the reproduction, timings, and engine version to the preset renderer maintainer. In renderer work, keep the wallpaper layer stable while it is visible and apply page-specific gradients to the frame that paints them. For a rule with a universal descendant, match the exact class token, as in `button:not(.bg-token-foreground) *`. A class attribute selector here can invalidate a large subtree when unrelated controls change class. Recheck keyboard focus, disabled states, and accessibility. The theme ZIP still contains only its manifest and image.

## Layout Presets

- `standard`: General-purpose layout that follows Codex light or dark appearance.
- `dreamSkin`: Native renderer synchronized from Dream Skin 1.2.0. Shared fields and defaults follow Dream Skin schema v1.
- `strawberryStarlight`: Pearl glass, crystal hearts, and pink-purple starlight.
- `azureNeon`: Dark smoked glass, portal rings, and cyan-blue neon.
- `mikuFuture`: Light mint workspace, music decoration, and a large centered action card.
- `adventureAtlas`: Light parchment, compass, and watercolor-adventure styling for bright landscape images.
- `portalDimension`: Dark teal lab, fluorescent green portals, universe groups, and task coordinates.

Choose the preset whose components, typography, and decorative language best match the concept, not merely the closest background color.

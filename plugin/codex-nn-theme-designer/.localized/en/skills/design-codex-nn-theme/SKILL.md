---
name: design-codex-nn-theme
description: Create or revise Codex NN schema v1 themes from wallpaper artwork, a concept image, or a text description. Use to package a theme.json and one local PNG, JPEG, or WebP background or check the installed theme in Codex Desktop.
---

# Design a Codex NN Theme

The Codex NN `schemaVersion: 1` ZIP contains `theme.json` and one background image.

## Workflow

1. Read the [theme package specification](references/theme-package-v1.md) and follow the workflow that matches how the user wants to use their image.
   - If the user designates existing artwork as the wallpaper, use that artwork and preserve the composition and artist credit. Keep the original file when it meets the package and display requirements. Convert, compress, or resize proportionally as needed. If the user requests full-window wallpaper and the source ratio falls below the threshold for the wide-image layout, pad the image to fit while retaining the entire artwork and credit. Set positioning using the theme's focus and safe area, then proceed to packaging.
   - For a new theme design, inspect the [Codex interface reference](assets/codex-ui-concept-reference.png). Use the supplied concept or generate one from the description. Follow the actual interface structure and hierarchy. Use the reference for composition and detail density, with icons and copy tailored to the theme. Present the concept and a short summary, then wait for explicit approval before producing the final background or ZIP. Prefer a 16:9 background and keep generated UI controls, text, logos, and watermarks out of the image.
2. Choose an existing `layoutPreset` and set `appearance`, focus, safe area, chat-page mode, colors, and copy. Call `codex_nn_package_theme` with absolute paths to the two-file directory (`source_path`) and ZIP (`output_path`). Fix packaging errors reported by the app before retrying.
3. For a package-only request, deliver a clickable ZIP. When authorized to install, use the MCP to install or update the package, activate it, and reapply if needed. Follow [Desktop verification](references/theme-package-v1.md#desktop-verification) to check text, controls, and wallpaper during transitions. Prefer an existing long chat for navigation and sidebar checks. If the background flashes or navigation stalls, use the troubleshooting steps there. Report the observed result and any untested surfaces.

If the MCP cannot connect, confirm that Codex NN is running. If diagnostics report a disconnected CDP endpoint, an expired port, or an invalid session, ask the user to launch or restart Codex from Codex NN and retry.

## Principles

- Prefer the real Codex interface or user screenshots over the reference. Preserve functional elements without inheriting the reference's strong theme content.
- Use one visual motif across the wallpaper, sidebar, native cards, input, typography, and decoration while maintaining readable contrast.
- The final package contains only `theme.json` and one PNG, JPEG, or WebP. CSS, JavaScript, and remote assets are forbidden.
- Prefer a 16:9 image. No edge may exceed 16,384 pixels, total pixels may not exceed 50 million, and the image may not exceed 16 MB. Preserve `id` when revising an existing theme.
- Put the subject on one side and keep a low-information safe area on the other. Missing or `auto` `taskMode` chooses the chat-page treatment from image proportions; use `off` only when the chat background must be disabled.

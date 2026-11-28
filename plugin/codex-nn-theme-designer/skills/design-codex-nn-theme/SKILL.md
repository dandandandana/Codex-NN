---
name: design-codex-nn-theme
description: Create or revise Codex NN schema v1 themes from wallpaper artwork, a concept image, or a text description. Use to package a theme.json and one local PNG, JPEG, or WebP background or check the installed theme in Codex Desktop.
---

# 设计 Codex NN 主题

主题包使用 Codex NN `schemaVersion: 1`，ZIP 内包含 `theme.json` 和一张背景图。

## 工作流

1. 读取 [主题包规范](references/theme-package-v1.md)，按用户给出图片的用途选择流程。
   - 用户明确指定一张现有原画作为壁纸时，直接使用该图并保留画面和原画署名。原文件可直接满足打包和显示需求时沿用原文件。需要适配时可转换格式、压缩或等比缩放。若用户要求整窗壁纸而原图比例不足以触发宽图布局，可等比留边适配并保留完整画面和署名。通过主题的焦点和安全区配置画面位置，直接进入打包流程。
   - 需要设计新主题时，查看 [Codex 界面参考图](assets/codex-ui-concept-reference.png)，使用用户的概念稿或根据描述生成概念稿。按真实界面安排功能和层级，参考图用于构图和细节密度，主题图标和文案按本次主题设计。展示概念稿和简短摘要，等用户明确确认后再生成最终背景与 ZIP。新生成的背景优先用 16:9，避免把界面控件、文字、Logo 或水印画进背景。
2. 选择现有 `layoutPreset`，设置 `appearance`、焦点、安全区、聊天页模式、配色和文案。调用 Codex NN MCP 的 `codex_nn_package_theme`，以 `source_path` 和 `output_path` 传入双文件目录和 ZIP 的绝对路径。根据 App 返回的 schema、字段或图片错误修正后重试。
3. 仅要求打包时交付可点击的 ZIP。有安装授权时，通过 MCP 安装或更新并激活，必要时重新应用。按 [桌面实测](references/theme-package-v1.md#桌面实测) 检查实际窗口的文字、控件和壁纸过渡，优先用已有长会话试切页和侧栏开合。遇到闪底或卡顿时按同一节定位，交付时说明实际观察到的效果和未测范围。

MCP 连接失败时先确认 Codex NN 正在运行。诊断提示 CDP 未连接、端口失效或会话异常时，请用户从 Codex NN App 启动或重启 Codex，再重试操作。

## 原则

- 真实 Codex 界面或用户截图优先于参考图；忠实保留功能性元素，不继承参考图的强主题内容。
- 用单一视觉母题统一整窗壁纸、侧栏、原生卡片、输入框、字体和装饰，保证文字对比度。
- 最终包只含 `theme.json` 和一张 PNG、JPEG 或 WebP；禁止 CSS、JavaScript 和远程资源。
- 图片优先使用 16:9，任一边不超过 16384 像素、总像素不超过 5000 万、文件不超过 16 MB；修改已有主题时保留 `id`。
- 主体放在一侧，另一侧保留低信息安全区；`taskMode` 缺省或设为 `auto` 时按图片比例自动选择聊天页效果，只有需要关闭聊天页背景时才显式设置 `off`。

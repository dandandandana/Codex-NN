# Codex NN schema v1

主题 ZIP 根目录只能包含 `theme.json` 和一张本地图片。禁止目录、CSS、JavaScript、远程资源和加密文件。同名字段和缺省行为以 Dream Skin schema v1 为准，`layoutPreset` 是 Codex NN 扩展。

## 清单

```json
{
  "schemaVersion": 1,
  "id": "example-theme",
  "name": "示例主题",
  "layoutPreset": "standard",
  "brandSubtitle": "CODEX NN",
  "tagline": "把喜欢的画面变成可交互的 Codex 工作台。",
  "projectPrefix": "选择项目 · ",
  "projectLabel": "◉  选择项目",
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

## 字段限制

- `schemaVersion` 必须是数字 `1`。
- `id` 最长 80 字符，以小写字母开头，只能包含小写字母、数字和连字符。
- `name` 必填且最长 80 字符；`tagline` 最长 160 字符；其他文字字段最长 80 字符。
- `appearance` 使用 `auto | light | dark`；通常选 `auto`，只有布局明确限定明暗外观时才固定。
- `art.focusX` / `art.focusY` 使用 `0..1`；`safeArea` 使用 `auto | left | right | center | none`；`taskMode` 使用 `auto | ambient | banner | off`。缺省与 `auto` 都按图片比例自动选择，只有显式 `off` 才关闭聊天页主题图。
- `colors` 可以省略或只覆盖少量颜色，其余颜色由背景图在本地分析生成；显式颜色只使用 `#RRGGBB`、`rgb(...)` 或 `rgba(...)`。
- 图片仅支持 PNG、JPEG、WebP，最大 16 MB，任一边不得超过 16384 像素，总像素不得超过 5000 万。
- 完整 ZIP 最大 20 MB，使用 Stored 或 Deflate 压缩。

为新设计优先使用 16:9 纯背景，把主体放在一侧并为文字保留低信息安全区。宽图在新对话页使用一层整窗背景，聊天页可按比例延伸到侧栏和主内容下方，再叠加半透明表面以保留文字对比度。用户指定整张原画时保留图中的作者署名。

## 桌面实测

- 用 `codex_nn_install_theme` 安装新主题，或用 `codex_nn_update_theme` 更新已有的同 ID 主题。用 `codex_nn_activate_theme` 切换，必要时用 `codex_nn_apply_theme` 重新应用。调用超时后先用 `codex_nn_list_themes` 或 `codex_nn_diagnose` 核对安装、当前主题和 CDP 会话状态，结合实际窗口效果判断哪一步需要重试。打包超时先检查目标 ZIP 是否已完整生成。
- 查看由 Codex NN 管理的实际 Codex 桌面窗口。使用实时截图时，将原生顶栏、侧栏和主内容一并截入。检查壁纸在预期区域可见，包括正文背后，与顶部和侧栏自然衔接，并按会话页配置检查整窗、仅顶部或关闭时的效果。确认输入框工具条和下沿底色随主题变化，深色主题下没有残留白边。核对正文、输入框、侧栏项目名和左上角的侧栏切换、返回、前进图标均可辨识，控件的可用与禁用状态保留原生视觉区分。
- 先测用户当前外观。从新对话页进入已有会话再返回，优先选择长会话。分别展开和收起侧栏，切出窗口后再切回。留意切换途中是否露出纯色底板，以及目标内容是否及时出现。保留草稿，结束后恢复原会话、滚动位置和侧栏状态。排查深色主题的遮挡或文字对比度时，也检查原生浅色宿主下的效果。

### 切页卡顿或闪底

- 记录布局预设、宿主外观、运行中的主题引擎版本。壁纸闪底时检查切换中的实际画面、原生主面板和底板。同一张图的 URL 仍在，底板也可能暂时盖住它。文字或图标难辨时，检查它在实际表面最亮和最暗处的对比度，同时查看占位文字和禁用态。
- 有明显卡顿时，在同一窗口、同一长会话和侧栏状态下重复对照。分别记录进入和返回会话、展开和收起侧栏从点击到目标内容可见的时间。比较优化时报告中位数。用性能记录区分图片解码、样式重算、布局和绘制。只有解码或资源加载占主要耗时时，才为这次卡顿调整图片。
- 若记录指向渲染器，或同一预设的多个主题都能复现，记录复现步骤、耗时和引擎版本，交给预设渲染器排查。维护渲染器时，整窗壁纸可见期间保持同一背景层，只在绘制渐变的窗体更新页型样式。带后代通配符的规则用精确类名匹配，例如 `button:not(.bg-token-foreground) *`。宽泛的 class 属性匹配会让无关控件的变化也触发重算。复验键盘焦点、禁用状态和可访问性。主题 ZIP 仍只包含清单和图片。

## 布局预设

- `standard`：通用布局，跟随 Codex 明暗外观，适合大多数自定义主题。
- `dreamSkin`：直接使用同步自 Dream Skin 1.2.0 的原生渲染器；同名字段和缺省语义以 Dream Skin schema v1 为准，`layoutPreset` 是 Codex NN 扩展。
- `strawberryStarlight`：珍珠玻璃、水晶心和粉紫星光视觉。
- `azureNeon`：深色烟熏玻璃、传送门环和青蓝霓虹视觉。
- `mikuFuture`：浅色薄荷工作台、音乐装饰和居中的大尺寸行动卡。
- `adventureAtlas`：浅色羊皮纸、航海罗盘和水彩冒险视觉，适合明亮横向风景图。
- `portalDimension`：深青实验室、荧光绿传送门、宇宙分组与任务坐标视觉。

选择最接近概念稿的预设，不要因为背景颜色相近就忽略组件、字体和装饰语言。

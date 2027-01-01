[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
[![](https://img.shields.io/badge/License-MIT-4D6BFE?style=flat-square)](LICENSE)
[![](https://img.shields.io/badge/Play_Online-GitHub_Pages-3dff86?style=flat-square&logo=github&logoColor=white)](https://daicc-aurora.github.io/flight-sim-1982/)

# Flight Simulator 1.0 — 1982 复刻

对 1982 年 11 月由 Microsoft 发行、Bruce Artwick（subLOGIC）开发的初代
**Microsoft Flight Simulator 1.0**（IBM PC 版）的浏览器复刻：640×400 单色
线框世界、芝加哥地区三机场与完整地景、Cessna 182、八表盘座舱、键盘 / 触屏飞行。
零依赖，一个 Node 静态服务器 + 原生 ES Module + Canvas 2D。

## 运行

**在线试玩（GitHub Pages）**：<https://daicc-aurora.github.io/flight-sim-1982/>

本地运行：

```bash
cd flight-sim-1982
node server.mjs        # 或 npm start
# 打开 http://127.0.0.1:8182
```

测试（飞行模型 + 场景回归）：`npm test`

手机 / 平板：用浏览器直接打开即可。检测到触屏会自动显示左右两侧的触控
操纵面板（桌面浏览器可用 `?touch=1` 预览，`?touch=0` 强制关闭），推荐横屏。
页面是纯静态的，也可以直接部署到 GitHub Pages。

## 1982 原作对照

| 原作特征（1982） | 本复刻 |
| --- | --- |
| 单色（黑白）线框画面 | ✅ 默认 MONO 1982 皮肤，另附绿色 CRT / CGA 彩色皮肤 |
| "Real panel"：FAA 目视/仪表飞行所需 8 块仪表 | ✅ 空速、姿态、高度、转弯侧滑、航向、升降速度、转速、燃油 |
| 起始位置：芝加哥 Meigs Field | ✅ 36 号跑道南端，面向北 |
| Cessna 182，约 70 节抬轮 | ✅ 滑跑约 72–75 节拉杆离地 |
| 真实地景：芝加哥地区 | ✅ 三机场、芝加哥河、Navy Pier、Soldier Field、Wrigley、Comiskey、Adler、高速路网、西尔斯大厦等楼群 |
| 纯键盘飞行 | ✅ 见下表（原作参考卡风格） |

## 操作（键盘）

| 键 | 功能 | | 键 | 功能 |
| --- | --- | --- | --- | --- |
| ↑ / ↓ | 俯仰（↑ 推杆 ↓ 拉杆） | | P | 暂停 |
| ← / → | 副翼（压坡度） | | R | 重置到 36 号跑道 |
| A / D | 方向舵 | | M | 地图 |
| W / S | 油门增减 | | H / Esc | 帮助 |
| F | 襟翼 0→10→20→30° | | 1 / 2 / 3 | 皮肤：单色 / 绿 CRT / CGA |
| B | 机轮刹车（按住） | | N | 白天 → 黄昏 → 夜间 |
| 空格 | 停机刹车 | | T / G | 配平上 / 下 |
| X | 声音开关 | | | |

## 触屏操作（手机 / 平板）

触屏设备自动启用触控布局：中间是 CRT 画面，左右两侧是操纵面板
（横屏：左 | 画面 | 右；竖屏：画面在上，左右面板并排在下方）。
支持多点触控，可同时操纵摇杆、油门和刹车。

| 位置 | 控件 | 功能 |
| --- | --- | --- |
| 左侧 | 摇杆 | 左右 = 副翼 / 坡度，向上推杆、向下拉杆（与 ↑↓←→ 一致） |
| 左侧 | ◄ RUD / RUD ► | 方向舵（按住） |
| 左侧 | HELP / SOUND / MONO / DAY | 帮助、声音开关、皮肤循环、昼夜循环 |
| 右侧 | THR 滑杆 | 油门（垂直拖动，与 W/S 实时同步） |
| 右侧 | MAP / PAUSE / RESET | 地图、暂停 / 继续、重置到 36 号跑道 |
| 右侧 | PARK / TRIM ▲▼ | 停机刹车开关、配平（按住） |
| 右侧 | FLAPS / BRAKE | 襟翼循环、机轮刹车（按住） |

触屏模式下轻点画面或任意面板按钮即可开始；坠机后点 RESET 重新起飞。

## 声音

Web Audio API 实时合成，无任何音频文件（呼应原作由 PC 蜂鸣器发声）：

- **引擎**：四缸点火频率基波 + 谐波 + 机械颤动，音高、音量、亮度随转速连续变化
- **气流**：带通噪声随空速增强；**滑跑**：地面低速隆隆声
- **失速喇叭**：间歇鸣响；**落地**：重击声随接地垂直速度分级；**坠机**音效；襟翼咔哒声
- 启动画面按任意键进入后自动开启（浏览器音频手势要求），`X` 键随时开关，静音时面板显示 `SND OFF`

**起飞流程**：W 推满油门 → 约 72 节按住 ↓ 抬轮 → 离地后松开，微调配平爬升。
**降落**：对正跑道，↓ 减速压头，F 放襟翼，接地前轻拉，接地垂直速度
>900 fpm 或坡度 >20° 会坠机。

**跨城飞行**：HUD 右上角实时显示最近机场与距离，按 `M` 打开地图可看三机场
跑道与方位箭头——Midway 在西南约 6.7 海里，Palwaukee 在以北约 5.8 海里，
跑道灯齐全，夜航也可降。

## 场景（芝加哥，1982）

- **三个机场**，全部可起降（接地判定 "ON RUNWAY" 有效）：
  - Meigs Field（MGI）——起点，36 号跑道
  - Midway Intl（MDW）——西南约 6.7 nm，13/31 号斜向跑道
  - Palwaukee Muni（PWK）——以北约 5.8 nm，16/34 号跑道
- **水系**：芝加哥河三支流（落水坠机会注明 "the Chicago River"）、Burnham 港、
  Navy Pier 突码头、南北延伸约 28 km 的密歇根湖岸线
- **地标**：Soldier Field（椭圆）、Wrigley Field / Comiskey Park（内场菱形）、
  Adler 天文馆穹顶、Buckingham 喷泉、Loop 高架轨道
- **道路**：Lake Shore Drive、I-90/94、I-55 双线道路 + 虚线中线，跨河桥
- **导航**：视野内地标文字标注；楼群按距离分级渲染（LOD），保持流畅帧率

## 画面

| 启动 | 跑道待命 | 离场爬升 | 市中心（单色） |
| --- | --- | --- | --- |
| ![启动画面](screenshots/00-boot.png) | ![跑道](screenshots/01-runway.png) | ![爬升](screenshots/02-climb-mono.png) | ![市中心](screenshots/03-downtown-mono.png) |

| 绿色 CRT | CGA 彩色 | 黄昏 | 夜航 |
| --- | --- | --- | --- |
| ![绿](screenshots/04-downtown-green.png) | ![CGA](screenshots/05-downtown-cga.png) | ![黄昏](screenshots/06-dusk.png) | ![夜](screenshots/07-night.png) |

| 地图 | 控制参考卡 | 坠机 |
| --- | --- | --- |
| ![地图](screenshots/08-map.png) | ![帮助](screenshots/09-help.png) | ![坠机](screenshots/10-crash.png) |

| 湖滨与 Navy Pier | 芝加哥河与市区 | Midway 夜降 | 导航地图 |
| --- | --- | --- | --- |
| ![湖滨](screenshots/11-lakefront-pier.png) | ![河](screenshots/12-river-loop.png) | ![夜降](screenshots/13-midway-night.png) | ![地图](screenshots/14-map-nav.png) |

## 结构

```
flight-sim-1982/
├── index.html          640×400 CRT 舞台（扫描线 + 暗角）+ 触控面板 DOM
├── style.css           桌面居中布局 + 触屏左右分栏 / 竖屏上下布局
├── server.mjs          零依赖静态服务器（含 /save 截图端点）
├── src/
│   ├── world.js        芝加哥地景：三机场/任意朝向跑道标线/灯光/楼群/河流/道路/体育场/湖岸/星空
│   ├── physics.js      Cessna 182 飞行模型（升力/阻力/失速/地面滑跑/风）
│   ├── renderer.js     线框渲染器（近裁剪、地面半平面、画家排序）
│   ├── panel.js        八表盘矢量仪表 + 系统条
│   ├── input.js        键盘映射 + 触屏输入接口（摇杆 / 油门 / 按键）
│   ├── touch.js        触控面板：摇杆、油门滑杆、按钮绑定与状态同步
│   ├── audio.js        Web Audio 合成音效（引擎/风/滑跑/失速/落地/坠机）
│   ├── theme.js        三套 CRT 皮肤 × 昼/昏/夜
│   ├── ui.js           文本/线条工具
│   └── main.js         启动画面、120Hz 定步长主循环、HUD/地图/帮助
├── tests/physics.test.mjs   起飞/转弯/失速回归测试（node:test）
└── tests/scenery.test.mjs   机场/河流/跑道净空回归测试（node:test）
```

## 飞行模型要点

- 升力线性区 + 过失速衰减，襟翼改变 CLmax 与阻力；推力随速度衰减
- 升力垂直于相对风 → 坡度自动产生水平转弯分量（协调转弯）
- 120 Hz 定步长积分；控制面效率随空速变化（速度低则舵面软）
- 地面段：前轮转向、滚动阻力、刹车；抬轮门槛约 72 节
- 事件系统：离地 / 接地（记录 FPM）/ 失速 / 坠机
- 风与轻微湍流；坠机判定：砸地过重、翼尖擦地、撞楼、落水

## 说明

本作品是对历史作品的致敬性复刻，与 Microsoft 无关；
Flight Simulator 名称与商标归 Microsoft 所有。
参考：[MS FS 1 for PC — Flight Simulator History](https://fshistory.simflight.com/fsvault/msfs1-pc.htm)、
[Wikipedia: Microsoft Flight Simulator (1982)](https://en.wikipedia.org/wiki/Microsoft_Flight_Simulator_(1982_video_game))。

License: MIT（见 [LICENSE](LICENSE)）。

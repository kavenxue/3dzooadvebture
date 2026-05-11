# 🦁 3D 动物园大冒险

一个基于 Three.js 的 3D 动物园参观小游戏，以音乐喷泉为起点，参观6个动物场馆。

---

## ⚡ 5 秒上手（双击就玩）

| 系统 | 操作 |
|------|------|
| 🪟 **Windows** | **双击 `start-windows.bat`** |
| 🍎 **Mac / Linux** | **双击 `start-unix.sh`**（或终端执行 `bash start-unix.sh`）|

启动脚本会自动开启本地服务器并打开浏览器。**前提是电脑装了 Python 3 或 Node.js（任选其一，绝大多数系统都已自带）。**

> ⚠️ 因为项目使用了 ES Module，**不能直接双击 `index.html`**——浏览器安全策略禁止。请务必通过启动脚本运行。

---

## 🎮 游戏特色

- **3D 立体场景**：包含起伏地形、80棵树木、石头、栅栏、云朵
- **音乐喷泉广场**：作为起点的中央喷泉，带有动态粒子水柱
- **6大动物场馆**：狮子🦁、大象🐘、斑马🦓、熊猫🐼、企鹅🐧、猴子🐵
- **路径导航**：点击左侧场馆，地面显示闪烁的黄色路径引导
- **小地图**：右上角实时显示玩家位置、朝向和场馆
- **角色控制**：WASD移动、鼠标转视角、E键查看动物详情

## 🚀 快速开始

### 重要提示
因为项目使用了 ES Module，**不能直接双击打开** `index.html`，必须通过本地 HTTP 服务器运行。
以下提供多种启动方式，任选其一：

### 方式一：使用 Python（推荐，大多数系统已自带）

```bash
# Python 3
python -m http.server 8080

# 或 Python 2
python -m SimpleHTTPServer 8080
```

然后浏览器打开：http://localhost:8080

### 方式二：使用 Node.js

```bash
# 全局安装 serve（只需一次）
npm install -g serve

# 启动
serve -p 8080
```

或者使用 npx 免安装：
```bash
npx serve -p 8080
```

### 方式三：一键启动脚本

- **Windows 用户**：双击 `start-windows.bat`
- **Mac / Linux 用户**：终端运行 `bash start-unix.sh`

脚本会自动检测并使用系统中可用的 Python 或 Node.js。

### 方式四：VS Code

安装 `Live Server` 插件，右键 `index.html` → `Open with Live Server`

## 🎯 操作说明

| 按键 | 功能 |
|------|------|
| `W` `A` `S` `D` / 方向键 | 移动角色 |
| `Shift` | 奔跑加速 |
| `鼠标拖拽` | 旋转视角 |
| `鼠标滚轮` | 缩放视角距离 |
| `E` | 查看动物详情（靠近场馆时） |
| `Esc` | 关闭弹窗 |

## 📁 项目结构

```
3d-zoo/
├── index.html          # 主页面（UI 容器、加载页、弹窗、控制说明）
├── style.css           # 全局样式（喷泉雷达 / 小地图 / 拖拽面板等）
├── main.js             # 主入口（游戏循环、UI 绑定、自动游览、路径绘制）
├── world.js            # 3D 世界（地形、喷泉、6 大场馆、动物模型、道路网）
├── player.js           # 玩家角色 + 输入控制 + 第三人称相机
├── venues.js           # 6 个场馆与动物数据（位置、方位、距离、介绍）
├── minimap.js          # 2D 小地图绘制 + 玩家朝向 + 可放大
├── bearing.js          # 方位/角度/相对方向计算工具
├── fountainRadar.js    # 喷泉视角雷达面板（中心式方位导览）
├── pathfinder.js       # 沿公路自动寻路（严格走道路网）
├── draggable.js        # 通用面板拖拽模块（含位置记忆）
├── start-windows.bat   # Windows 一键启动（自动开服 + 打开浏览器）
├── start-unix.sh       # Mac/Linux 一键启动
├── download.html       # 浏览器端 ZIP 一键打包页（可选）
└── README.md           # 本文档
```

## 🌐 依赖说明

项目通过 CDN 引入以下库，**首次运行需要联网**：

- [Three.js 0.160.0](https://cdn.jsdelivr.net/npm/three@0.160.0/) - 3D 渲染引擎
- [Tailwind CSS](https://cdn.tailwindcss.com) - UI 样式
- [Remix Icon](https://remixicon.com/) - 图标

## 💡 游戏玩法

1. 启动后，你出生在 **音乐喷泉广场**
2. 点击左侧列表中的任一场馆，地面会出现 **黄色闪烁路径**
3. 使用 `WASD` 沿路径走到场馆门前
4. 看到提示后按 `E` 键查看动物详情
5. 参观完所有 6 个场馆即可通关 🎉

## 🔧 故障排查

**Q: 页面空白或加载卡住？**
A: 检查网络连接（CDN需要联网）。打开浏览器控制台（F12）查看报错。

**Q: 提示 CORS 错误？**
A: 必须用 HTTP 服务器访问，不能用 `file://` 协议。使用上述任一启动方式。

**Q: 端口 8080 被占用？**
A: 修改启动命令中的 8080 为其他端口，如 9000、3000。

**Q: 动画卡顿？**
A: 建议使用最新版 Chrome / Edge / Firefox，确保开启硬件加速。

## 📝 License

本项目仅供学习交流使用。

---

由 [With](https://with.woa.com/) 通过自然语言生成

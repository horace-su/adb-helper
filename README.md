# ADB助手 (ADB Helper)

Android 设备管理工具箱 — 把 ADB 命令变成可视化操作。

**PWA + Node.js 后端**，基于 [ya-webadb](https://github.com/yume-chan/ya-webadb) (Tango ADB) 实现 ADB 协议通信，无需依赖系统 adb 命令。

---

## 快速启动

```bash
# 安装依赖
npm install

# 启动服务
npm start

# 浏览器打开
open http://localhost:3000
```

## 功能模块

| 模块 | 路由 | 功能 |
|------|------|------|
| 🔗 连接 | `#connect` | USB ADB / 无线直连 / 无线配对 / 设备列表 |
| 📱 设备 | `#device` | 设备信息（型号、系统、CPU、电池、存储） |
| 📦 应用 | `#apps` | 应用列表（94个应用）、搜索、安装 APK、卸载 |
| 📁 文件 | `#files` | 目录浏览、上传下载、新建/删除 |
| 🖥️ 遥控 | `#control` | 屏幕镜像、码率/分辨率设置、息屏控制 |
| 🎮 面板 | `#panel` | Home/返回/电源/音量/截图/DPI/分辨率修改 |
| 💻 终端 | `#terminal` | Shell 命令、↑↓历史、15个预设命令 |

## 技术架构

```
┌──────────────┐    REST / WS     ┌───────────────┐     ADB Protocol    ┌──────────┐
│  浏览器 PWA  │ ◄─────────────►  │  Node.js 后端 │ ◄─────────────────► │ Android  │
│  (纯前端 SPA) │                  │  (ya-webadb)  │     (Server TCP)    │  设备    │
└──────────────┘                  └───────────────┘                     └──────────┘
```

### 核心依赖

| 包 | 版本 | 用途 |
|-----|-------|------|
| `@yume-chan/adb` | ^2.6.0 | ADB 协议核心实现（TypeScript） |
| `@yume-chan/adb-server-node-tcp` | ^2.5.2 | ADB Server TCP 传输层 |
| `@yume-chan/stream-extra` | ^2.6.1 | Web Streams 扩展工具 |

ya-webadb (Tango ADB) 通过 **Server Transport** 模式连接到系统 ADB Server (localhost:5037)，使用纯 TypeScript 实现 ADB 协议，无需 child_process 执行 adb 命令，更稳定、更可控。

### 两种连接模式

| 模式 | 传输 | 是否需要后端 | 适用 |
|------|------|--------------|------|
| **后端模式**（默认，`STATIC=false`） | 浏览器 → Node → ADB Server (TCP 5037) | 需要（后端须挨着设备） | USB / 无线 / 配对，功能完整，可远程 |
| **纯 WebUSB 静态模式**（`STATIC=true`） | 浏览器 → `@yume-chan/adb-daemon-webusb` → 设备 adbd | 不需要 | 纯静态页（GitHub Pages），单机 USB 直连全功能 |

运行模式由 `public/js/config.js` 的 `window.APP_CONFIG.STATIC` 决定：本地随 Node 后端启动时为 `false`（全功能）；GitHub Pages 部署时由 CI（`.github/workflows/deploy-pages.yml`）改写为 `true`。静态模式下不发起任何 `/api` 请求、不建立 WebSocket，页面只走 WebUSB，后端相关的连接卡片（局域网扫描 / 经后端 USB / 无线连接 / 配对）自动隐藏。

USB 直连基于 Tango 的 **WebUSB Backend**，前端运行时从 esm.sh 动态加载模块（见 `public/js/webadb.js`），浏览器直接和设备 adbd 用 USB 通信。连接成功后，`webadb.js` 会拦截 `API.*` 调用：当操作的是当前直连设备时就地用 WebUSB 实现，返回结构与后端一致，各功能页无需改动。

直连模式下已支持：设备信息、终端 shell、应用列表 / 卸载 / 安装 APK、文件浏览 / 新建 / 删除 / 上传、基础控制（按键 / 触控 / 输入文本）、截图。
暂不支持：实时投屏（需 WebSocket 后端）、无线连接 / 配对（浏览器无法开任意 TCP）。

约束：

- 仅 Chromium 系浏览器（Chrome / Edge）；须 HTTPS 或 localhost；
- USB 接口独占，若被本机 adb server 占用需先 `adb kill-server`；
- 仅 USB，不支持网络 ADB（浏览器无法开任意 TCP）；
- 首次需用户在浏览器 USB 选择框 + 设备上手动授权。

## API

| 端点 | 方法 | 说明 |
|------|------|------|
| `/api/devices/list` | GET | 设备列表 |
| `/api/devices/connect` | POST | 无线连接设备 |
| `/api/devices/disconnect` | POST | 断开设备 |
| `/api/devices/pair` | POST | 无线配对 |
| `/api/devices/info` | GET | 设备信息 |
| `/api/devices/version` | GET | ADB 版本 |
| `/api/apps/list` | GET | 应用列表 |
| `/api/apps/install` | POST | 安装 APK |
| `/api/apps/uninstall` | POST | 卸载应用 |
| `/api/apps/search` | GET | 搜索应用 |
| `/api/files/list` | GET | 文件列表 |
| `/api/files/upload` | POST | 上传文件 |
| `/api/files/mkdir` | POST | 新建文件夹 |
| `/api/files/touch` | POST | 新建文件 |
| `/api/files/remove` | POST | 删除文件 |
| `/api/control/control` | POST | 按键控制 |
| `/api/control/screensize` | GET | 屏幕尺寸 |
| `/api/control/screenshot` | GET | 截屏 |
| `/api/terminal/exec` | POST | 执行命令 |
| `/api/terminal/presets` | GET | 预设命令 |

## 项目结构

```
adb-helper/
├── server/
│   └── src/
│       ├── index.js          # Express 主入口 + WebSocket
│       ├── adb.js            # ADB 通信层 (ya-webadb)
│       ├── websocket.js      # WebSocket (Shell + 屏幕镜像)
│       └── routes/
│           ├── devices.js    # 设备连接 API
│           ├── apps.js       # 应用管理 API
│           ├── files.js      # 文件管理 API
│           ├── control.js    # 设备控制 API
│           ├── terminal.js   # 终端 API
│           └── device.js     # 设备信息 API
├── public/
│   ├── index.html            # SPA 主页面
│   ├── manifest.json         # PWA 配置
│   ├── sw.js                 # Service Worker
│   ├── css/app.css           # 紫色主题
│   └── js/
│       ├── api.js            # API 客户端 + WebSocket
│       ├── router.js         # SPA 哈希路由
│       └── pages/
│           ├── connect.js    # 连接页
│           ├── apps.js       # 应用管理页
│           ├── files.js      # 文件管理页
│           ├── control.js    # 遥控 + 控制面板页
│           ├── terminal.js   # 终端页
│           └── device.js     # 设备信息页
└── README.md
```

## 设计参考

UI 设计采用紫色主题、卡片式布局。

ADB 协议实现参考 [ya-webadb](https://github.com/yume-chan/ya-webadb) (Tango ADB) by yume-chan — 纯 TypeScript 的 ADB 客户端实现，支持 WebUSB、Node.js 和 Electron。

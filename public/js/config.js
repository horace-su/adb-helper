/**
 * 运行模式配置
 *
 * STATIC = false：随 Node 后端一起提供，全功能（WebUSB + 后端的无线/局域网 ADB）。
 * STATIC = true ：纯静态部署（GitHub Pages），只走 WebUSB，不打任何后端 API / WebSocket。
 *
 * 本文件默认 false；GitHub Pages 部署时由 CI（deploy-pages.yml）覆盖为 true。
 */
window.APP_CONFIG = { STATIC: false };

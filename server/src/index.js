/**
 * ADB助手 - 主入口
 * PWA + Node.js 后端
 */
const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const { WebSocketServer } = require('ws');
const { setupWebSocket } = require('./websocket');

// 路由
const devicesRouter = require('./routes/devices');
const appsRouter = require('./routes/apps');
const filesRouter = require('./routes/files');
const controlRouter = require('./routes/control');
const terminalRouter = require('./routes/terminal');
const deviceRouter = require('./routes/device');

const app = express();
const server = http.createServer(app);

// WebSocket
const wss = new WebSocketServer({ server });
setupWebSocket(wss);

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// CORS
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// 确保目录存在
['uploads', 'downloads'].forEach(dir => {
  const p = path.join(__dirname, '../..', dir);
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
});

// API 路由
app.use('/api/devices', devicesRouter);
app.use('/api/apps', appsRouter);
app.use('/api/files', filesRouter);
app.use('/api/control', controlRouter);
app.use('/api/terminal', terminalRouter);
app.use('/api/device', deviceRouter);

// 静态文件 (PWA 前端)
app.use(express.static(path.join(__dirname, '../../public')));

// SPA 回退: 所有非 API 路由返回 index.html
app.get(/^(?!\/api\/)/, (req, res) => {
  res.sendFile(path.join(__dirname, '../../public/index.html'));
});

// 错误处理
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({ success: false, error: err.message });
});

// 启动
const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`ADB助手 服务已启动: http://0.0.0.0:${PORT}`);
  console.log(`API: http://0.0.0.0:${PORT}/api/`);
  console.log(`WebSocket: ws://0.0.0.0:${PORT}`);
  console.log(`PWA 前端: http://0.0.0.0:${PORT}`);
});

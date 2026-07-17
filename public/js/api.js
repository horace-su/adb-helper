/**
 * API 客户端
 */
const API = {
  base: '/api',

  // 纯 WebUSB 静态模式：不打后端。WebUSB 设备的调用会被 webadb.js 的 patchAPI
  // 改道到 WebADB；其余（无线/局域网等需后端的）在此直接短路返回失败。
  get staticMode() { return !!(window.APP_CONFIG && window.APP_CONFIG.STATIC); },

  async request(method, path, body) {
    if (this.staticMode) {
      return { success: false, error: '纯 WebUSB 静态模式：该操作需要后端服务' };
    }
    const opts = {
      method,
      headers: { 'Content-Type': 'application/json' },
    };
    if (body && method !== 'GET') {
      opts.body = JSON.stringify(body);
    }
    try {
      const res = await fetch(this.base + path, opts);
      return await res.json();
    } catch (e) {
      return { success: false, error: e.message };
    }
  },

  async upload(path, formData) {
    if (this.staticMode) {
      return { success: false, error: '纯 WebUSB 静态模式：该操作需要后端服务' };
    }
    try {
      const res = await fetch(this.base + path, {
        method: 'POST',
        body: formData,
      });
      return await res.json();
    } catch (e) {
      return { success: false, error: e.message };
    }
  },

  // 设备
  listDevices() { return this.request('GET', '/devices/list'); },
  connectDevice(host, port) { return this.request('POST', '/devices/connect', { host, port }); },
  disconnectDevice(serial) { return this.request('POST', '/devices/disconnect', { serial }); },
  pairDevice(host, port, code) { return this.request('POST', '/devices/pair', { host, port, code }); },
  getDeviceInfo(serial) { return this.request('GET', `/devices/info?serial=${encodeURIComponent(serial)}`); },
  getVersion() { return this.request('GET', '/devices/version'); },
  refreshDevices() { return this.request('POST', '/devices/refresh'); },

  // 应用
  listApps(serial, type = 'all') { return this.request('GET', `/apps/list?serial=${encodeURIComponent(serial)}&type=${type}`); },
  searchApps(serial, query, type = 'all') { return this.request('GET', `/apps/search?serial=${encodeURIComponent(serial)}&query=${encodeURIComponent(query)}&type=${type}`); },
  getAppInfo(serial, pkg) { return this.request('GET', `/apps/info?serial=${encodeURIComponent(serial)}&packageName=${encodeURIComponent(pkg)}`); },
  installApk(formData) { return this.upload('/apps/install', formData); },
  uninstallApp(serial, pkg, keepData = false) { return this.request('POST', '/apps/uninstall', { serial, packageName: pkg, keepData }); },

  // 文件
  listFiles(serial, path = '/sdcard') { return this.request('GET', `/files/list?serial=${encodeURIComponent(serial)}&path=${encodeURIComponent(path)}`); },
  uploadFile(formData) { return this.upload('/files/upload', formData); },
  mkdir(serial, path) { return this.request('POST', '/files/mkdir', { serial, path }); },
  touchFile(serial, path) { return this.request('POST', '/files/touch', { serial, path }); },
  removeFile(serial, path, recursive = false) { return this.request('POST', '/files/remove', { serial, path, recursive }); },
  getDownloadUrl(serial, path) { return `${this.base}/files/download?serial=${encodeURIComponent(serial)}&remotePath=${encodeURIComponent(path)}`; },

  // 控制
  sendKey(serial, keycode) { return this.request('POST', '/control/keyevent', { serial, keycode }); },
  sendControl(serial, action) { return this.request('POST', '/control/control', { serial, action }); },
  tap(serial, x, y) { return this.request('POST', '/control/tap', { serial, x, y }); },
  swipe(serial, x1, y1, x2, y2, duration) { return this.request('POST', '/control/swipe', { serial, x1, y1, x2, y2, duration }); },
  inputText(serial, text) { return this.request('POST', '/control/input-text', { serial, text }); },
  getScreenSize(serial) { return this.request('GET', `/control/screensize?serial=${encodeURIComponent(serial)}`); },

  // 终端
  execCommand(serial, command) { return this.request('POST', '/terminal/exec', { serial, command }); },
  getPresets() { return this.request('GET', '/terminal/presets'); },
};

/* ===== WebSocket 客户端 ===== */
class WSClient {
  constructor() {
    this.ws = null;
    this.listeners = {};
    this.reconnectTimer = null;
    this.connected = false;
  }

  connect() {
    // 纯静态模式无后端，不建立 WebSocket（避免每 3 秒空重连）
    if (window.APP_CONFIG && window.APP_CONFIG.STATIC) return;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) return;

    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    this.ws = new WebSocket(`${protocol}//${location.host}`);

    this.ws.onopen = () => {
      this.connected = true;
      this.emit('connected');
    };

    this.ws.onclose = () => {
      this.connected = false;
      this.emit('disconnected');
      // Auto reconnect after 3s
      this.reconnectTimer = setTimeout(() => this.connect(), 3000);
    };

    this.ws.onerror = () => {
      this.connected = false;
    };

    this.ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        this.emit(msg.type, msg);
      } catch (e) {
        // Not JSON, raw data
        this.emit('raw', event.data);
      }
    };
  }

  disconnect() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.connected = false;
  }

  send(type, data = {}) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type, ...data }));
    }
  }

  on(type, handler) {
    if (!this.listeners[type]) this.listeners[type] = [];
    this.listeners[type].push(handler);
    return () => {
      this.listeners[type] = this.listeners[type].filter(h => h !== handler);
    };
  }

  emit(type, data) {
    (this.listeners[type] || []).forEach(h => h(data));
  }
}

const wsClient = new WSClient();
wsClient.connect();

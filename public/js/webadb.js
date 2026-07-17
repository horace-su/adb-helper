/**
 * WebUSB 直连模块 (ya-webadb / Tango)
 *
 * 纯前端方案：浏览器通过 WebUSB 直接和设备上的 adbd 守护进程通信，
 * 不需要 Node 后端，也不需要本机的 adb server。适合 GitHub Pages 这类
 * 纯静态托管做「本机单机版」演示。
 *
 * 约束：
 *   1. 仅 Chromium 系浏览器（Chrome / Edge）支持 WebUSB。
 *   2. 必须 HTTPS 或 localhost（安全上下文）。
 *   3. USB 接口独占：若本机 adb server 正占用设备，需先 `adb kill-server`。
 *   4. 仅 USB，无法做网络 ADB（浏览器不能开任意 TCP）。
 *   5. 首次需用户在浏览器 USB 选择框 + 设备上手动授权，不能静默扫描。
 *
 * 依赖通过 esm.sh 运行时 ESM 导入（本项目无打包器）。三个包统一 pin 到
 * 同一 @yume-chan/adb 版本，避免出现两份 adb 实例。
 *
 * 本文件同时把各功能页透明接入直连模式：见文件末尾 patchAPI()，
 * 当操作的 serial 是当前 WebUSB 设备时，API.* 调用改由 WebADB 就地实现，
 * 返回结构与 Node 后端保持一致；否则仍走后端。
 */
const WEBADB_ADB_VERSION = '2.6.0';
const WEBADB_CDN = {
  adb: `https://esm.sh/@yume-chan/adb@${WEBADB_ADB_VERSION}`,
  webusb: `https://esm.sh/@yume-chan/adb-daemon-webusb@2.3.2?deps=@yume-chan/adb@${WEBADB_ADB_VERSION}`,
  credential: `https://esm.sh/@yume-chan/adb-credential-web@2.1.0?deps=@yume-chan/adb@${WEBADB_ADB_VERSION}`,
};

// 快捷控制 action → keycode（与后端 control.js keyMap 保持一致）
const WEBADB_KEYMAP = {
  home: 3, back: 4, recent: 187, power: 26,
  volume_up: 24, volume_down: 25, menu: 82, camera: 27,
  screen_on: 224, screen_off: 223, rotate: 274,
  enter: 66, delete: 67, tab: 61, escape: 111,
};

const WebADB = {
  supported: typeof navigator !== 'undefined' && !!navigator.usb,

  _mods: null,
  adb: null,
  device: null,
  serial: null,
  info: null,

  async _load() {
    if (this._mods) return this._mods;
    const [adbMod, webusbMod, credMod] = await Promise.all([
      import(WEBADB_CDN.adb),
      import(WEBADB_CDN.webusb),
      import(WEBADB_CDN.credential),
    ]);
    this._mods = {
      Adb: adbMod.Adb,
      AdbDaemonTransport: adbMod.AdbDaemonTransport,
      Manager: webusbMod.AdbDaemonWebUsbDeviceManager,
      CredentialStore: credMod.default,
    };
    return this._mods;
  },

  async _manager() {
    const { Manager } = await this._load();
    const manager = Manager.BROWSER;
    if (!manager) throw new Error('WebUSB 不可用（非安全上下文？）');
    return manager;
  },

  // 弹出浏览器设备选择框，授权一个设备（仅授权，不建立连接）。
  // 对应 app.webadb.com 的「Add」：授权后设备进入「可用设备」列表。
  async requestDevice() {
    if (!this.supported) {
      throw new Error('当前浏览器不支持 WebUSB，请用 Chrome / Edge，并通过 HTTPS 或 localhost 访问');
    }
    const manager = await this._manager();
    const device = await manager.requestDevice();
    if (!device) throw new Error('已取消：未选择设备');
    return { serial: device.serial, name: device.name };
  },

  // 静默列出已授权设备（不弹框），用于进页面时恢复 / 展示「可用设备」。
  async listAuthorized() {
    if (!this.supported) return [];
    try {
      const manager = await this._manager();
      const devices = await manager.getDevices();
      return devices.map((d) => ({ serial: d.serial, name: d.name }));
    } catch {
      return [];
    }
  },

  // 建立 ADB 连接。传入 serial 时连接指定的已授权设备（对应「可用设备」里的
  // Connect）；不传则弹框让用户现场选择（兼容旧的一步式调用）。
  async connect(targetSerial) {
    if (!this.supported) {
      throw new Error('当前浏览器不支持 WebUSB，请用 Chrome / Edge，并通过 HTTPS 或 localhost 访问');
    }
    const { Adb, AdbDaemonTransport, CredentialStore } = await this._load();
    const manager = await this._manager();

    let device;
    if (targetSerial) {
      const devices = await manager.getDevices();
      device = devices.find((d) => d.serial === targetSerial);
      if (!device) throw new Error('设备未授权或已拔出，请重新「添加」');
    } else {
      device = await manager.requestDevice();
      if (!device) throw new Error('已取消：未选择设备');
    }

    let connection;
    try {
      connection = await device.connect();
    } catch (e) {
      throw new Error('无法打开 USB 接口，设备可能被本机 adb server 占用，请先执行 `adb kill-server`');
    }

    const credentialStore = new CredentialStore('adb-helper');
    const transport = await AdbDaemonTransport.authenticate({
      serial: device.serial,
      connection,
      credentialStore,
    });

    this.adb = new Adb(transport);
    this.device = device;
    this.serial = device.serial;
    this.info = await this._readBasicInfo();
    return { serial: this.serial, info: this.info };
  },

  // 是否是当前直连设备（供 patchAPI 判断走哪条路）
  owns(serial) {
    return !!(this.adb && serial && serial === this.serial);
  },

  // 执行一条 shell 命令，返回 stdout 文本
  async exec(command) {
    if (!this.adb) throw new Error('WebUSB 设备未连接');
    return await this.adb.subprocess.noneProtocol.spawnWaitText(command);
  },

  async _readBasicInfo() {
    try {
      const [model, brand, release, sdk] = await Promise.all([
        this.exec('getprop ro.product.model'),
        this.exec('getprop ro.product.brand'),
        this.exec('getprop ro.build.version.release'),
        this.exec('getprop ro.build.version.sdk'),
      ]);
      return { model: model.trim(), brand: brand.trim(), release: release.trim(), sdk: sdk.trim() };
    } catch {
      return null;
    }
  },

  async disconnect() {
    try { await this.adb?.close(); } catch { /* ignore */ }
    this.adb = null;
    this.device = null;
    this.serial = null;
    this.info = null;
  },

  asDeviceEntry() {
    if (!this.serial) return null;
    return {
      serial: this.serial,
      state: 'device',
      usb: 'usb',
      transport: 'webusb',
      model: this.info?.model || (this.device?.name ?? ''),
    };
  },

  /* ===== 与后端返回结构对齐的功能实现 ===== */

  async getDeviceInfo() {
    const info = {};
    const prop = async (name) => (await this.exec(`getprop ${name}`)).trim();
    try {
      info.model = await prop('ro.product.model');
      info.manufacturer = await prop('ro.product.manufacturer');
      info.release = await prop('ro.build.version.release');
      info.sdk = await prop('ro.build.version.sdk');
      info.abi = await prop('ro.product.cpu.abi');
      info.serialno = (await prop('ro.serialno')) || this.serial;
      info['display.id'] = await prop('ro.build.display.id');

      const bat = await this.exec('dumpsys battery');
      for (const line of bat.split('\n')) {
        const t = line.trim();
        if (t.startsWith('level:')) info.batteryLevel = t.split(':')[1].trim();
        if (t.startsWith('status:')) info.batteryStatus = t.split(':')[1].trim();
        if (t.startsWith('temperature:')) info.batteryTemp = Math.round(parseInt(t.split(':')[1].trim()) / 10);
      }

      const size = await this.exec('wm size');
      const sm = size.match(/(\d+x\d+)/);
      if (sm) info.displaySize = sm[1];

      const dens = await this.exec('wm density');
      const dm = dens.match(/(\d+)/);
      if (dm) info.displayDensity = dm[1];

      const ip = await this.exec('ip addr show wlan0');
      const im = ip.match(/inet\s+(\d+\.\d+\.\d+\.\d+)/);
      if (im) info.ipAddress = im[1];

      return { success: true, ...info };
    } catch (e) {
      return { success: false, error: e.message };
    }
  },

  async listApps(type = 'all') {
    let cmd = 'pm list packages -f';
    if (type === 'user') cmd += ' -3';
    else if (type === 'system') cmd += ' -s';
    try {
      const out = await this.exec(cmd);
      const packages = [];
      for (const line of out.split('\n')) {
        const m = line.trim().match(/^package:(.+)=(.+)$/);
        if (m) {
          const apkPath = m[1];
          const packageName = m[2];
          packages.push({
            packageName,
            apkPath,
            type: (apkPath.startsWith('/system/') || apkPath.startsWith('/vendor/')) ? 'system' : 'user',
          });
        }
      }
      return { success: true, packages, total: packages.length };
    } catch (e) {
      return { success: false, error: e.message };
    }
  },

  async uninstallApp(packageName, keepData = false) {
    // pm uninstall 在设备侧执行，无需 host 端 adb uninstall
    try {
      const out = await this.exec(`pm uninstall ${keepData ? '-k ' : ''}${packageName}`);
      const ok = /Success/i.test(out);
      return { success: ok, output: out.trim(), error: ok ? undefined : out.trim() };
    } catch (e) {
      return { success: false, error: e.message };
    }
  },

  async listFiles(remotePath = '/sdcard') {
    try {
      const out = await this.exec(`ls -la "${remotePath}"`);
      const items = [];
      for (const line of out.split('\n')) {
        if (!line.trim()) continue;
        const parts = line.split(/\s+/);
        if (parts.length < 8) continue;
        const name = parts.slice(7).join(' ');
        if (name === '.' || name === '..') continue;
        const isDir = parts[0].startsWith('d');
        items.push({
          name,
          isDir,
          size: isDir ? '-' : parts[4],
          date: `${parts[5]} ${parts[6]}`,
          permissions: parts[0],
          owner: parts[2],
          path: remotePath === '/' ? `/${name}` : `${remotePath}/${name}`,
        });
      }
      return { success: true, items, path: remotePath };
    } catch (e) {
      return { success: false, error: e.message };
    }
  },

  async simpleShell(command) {
    try {
      const out = await this.exec(command);
      return { success: true, output: out };
    } catch (e) {
      return { success: false, error: e.message };
    }
  },

  async control(action) {
    const keycode = WEBADB_KEYMAP[action];
    if (keycode === undefined) return { success: false, error: `未知操作: ${action}` };
    return this.simpleShell(`input keyevent ${keycode}`);
  },

  async getScreenSize() {
    try {
      const out = await this.exec('wm size');
      const m = out.match(/(\d+)x(\d+)/);
      if (m) return { success: true, width: parseInt(m[1]), height: parseInt(m[2]) };
      return { success: false, error: '无法解析屏幕尺寸' };
    } catch (e) {
      return { success: false, error: e.message };
    }
  },

  // 截屏：读取 screencap -p 的二进制 stdout，返回 PNG 的 object URL
  // 优先用 v2 shell 协议（stdout/stderr 分离，二进制不会被换行转换破坏），
  // 老设备无 v2 时回退 none 协议。
  async screenshot() {
    if (!this.adb) return { success: false, error: 'WebUSB 设备未连接' };
    try {
      const sub = this.adb.subprocess;
      const proc = sub.shellProtocol
        ? await sub.shellProtocol.spawn('screencap -p')
        : await sub.noneProtocol.spawn('screencap -p');
      const reader = proc.stdout.getReader();
      const chunks = [];
      let total = 0;
      // eslint-disable-next-line no-constant-condition
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) { chunks.push(value); total += value.length; }
      }
      const bytes = new Uint8Array(total);
      let off = 0;
      for (const c of chunks) { bytes.set(c, off); off += c.length; }
      const blob = new Blob([bytes], { type: 'image/png' });
      return { success: true, url: URL.createObjectURL(blob), blob };
    } catch (e) {
      return { success: false, error: e.message };
    }
  },

  // 上传本地文件到设备目录（sync push）
  async pushFile(file, remoteDir) {
    if (!this.adb) return { success: false, error: 'WebUSB 设备未连接' };
    const remotePath = `${remoteDir}/${file.name}`.replace(/\/{2,}/g, '/');
    let sync;
    try {
      sync = await this.adb.sync();
      await sync.write({ filename: remotePath, file: file.stream() });
      return { success: true, output: `pushed to ${remotePath}` };
    } catch (e) {
      return { success: false, error: e.message };
    } finally {
      try { await sync?.dispose(); } catch { /* ignore */ }
    }
  },

  // 安装 APK：先 push 到 /data/local/tmp，再 pm install，最后清理
  async installApk(file) {
    if (!this.adb) return { success: false, error: 'WebUSB 设备未连接' };
    const tmp = `/data/local/tmp/${Date.now()}_${file.name}`.replace(/\s+/g, '_');
    let sync;
    try {
      sync = await this.adb.sync();
      await sync.write({ filename: tmp, file: file.stream() });
      await sync.dispose();
      sync = null;
      const out = await this.exec(`pm install -r "${tmp}"`);
      await this.exec(`rm -f "${tmp}"`).catch(() => {});
      const ok = /Success/i.test(out);
      return { success: ok, output: out.trim(), error: ok ? undefined : out.trim() };
    } catch (e) {
      return { success: false, error: e.message };
    } finally {
      try { await sync?.dispose(); } catch { /* ignore */ }
    }
  },

  getPresets() {
    return {
      success: true,
      commands: [
        { cmd: 'pwd', desc: '当前目录' },
        { cmd: 'ls -la', desc: '列出文件（详细）' },
        { cmd: 'df -h', desc: '磁盘使用情况' },
        { cmd: 'free -h', desc: '内存使用情况' },
        { cmd: 'wm size', desc: '屏幕分辨率' },
        { cmd: 'wm density', desc: '屏幕密度' },
        { cmd: 'getprop ro.product.model', desc: '设备型号' },
        { cmd: 'top -n 1', desc: '进程列表' },
        { cmd: 'ps -A', desc: '进程列表（全部）' },
        { cmd: 'dumpsys battery', desc: '电池信息' },
        { cmd: 'logcat -d -t 100', desc: 'Logcat 最近100条' },
        { cmd: 'pm list packages -3', desc: '用户应用列表' },
      ],
    };
  },
};

window.WebADB = WebADB;

/* ===== 让各功能页在直连模式下透明工作：拦截 API.* ===== */
(function patchAPI() {
  if (typeof API === 'undefined') return;

  const call = (fn, ...a) => fn.apply(API, a);
  const wrap = (name, impl) => {
    const orig = API[name] ? API[name].bind(API) : null;
    API[name] = (...args) => impl(orig, ...args);
  };
  const owns = (serial) => WebADB.owns(serial);

  // 设备信息
  wrap('getDeviceInfo', (orig, serial) =>
    owns(serial) ? WebADB.getDeviceInfo() : call(orig, serial));

  // 终端 / 通用 shell
  wrap('execCommand', (orig, serial, command) =>
    owns(serial) ? WebADB.simpleShell(command) : call(orig, serial, command));

  wrap('getPresets', (orig) =>
    (WebADB.adb ? Promise.resolve(WebADB.getPresets()) : call(orig)));

  // 应用
  wrap('listApps', (orig, serial, type) =>
    owns(serial) ? WebADB.listApps(type) : call(orig, serial, type));
  wrap('uninstallApp', (orig, serial, pkg, keepData) =>
    owns(serial) ? WebADB.uninstallApp(pkg, keepData) : call(orig, serial, pkg, keepData));
  wrap('installApk', (orig, formData) => {
    const serial = formData.get && formData.get('serial');
    if (owns(serial)) {
      const f = formData.get('apk');
      return WebADB.installApk(f);
    }
    return call(orig, formData);
  });

  // 文件
  wrap('listFiles', (orig, serial, path) =>
    owns(serial) ? WebADB.listFiles(path) : call(orig, serial, path));
  wrap('mkdir', (orig, serial, path) =>
    owns(serial) ? WebADB.simpleShell(`mkdir -p "${path}"`) : call(orig, serial, path));
  wrap('touchFile', (orig, serial, path) =>
    owns(serial) ? WebADB.simpleShell(`touch "${path}"`) : call(orig, serial, path));
  wrap('removeFile', (orig, serial, path, recursive) =>
    owns(serial) ? WebADB.simpleShell(`${recursive ? 'rm -rf' : 'rm'} "${path}"`) : call(orig, serial, path, recursive));
  wrap('uploadFile', (orig, formData) => {
    const serial = formData.get && formData.get('serial');
    if (owns(serial)) {
      const f = formData.get('file');
      const remotePath = formData.get('remotePath') || '/sdcard';
      return WebADB.pushFile(f, remotePath);
    }
    return call(orig, formData);
  });

  // 控制
  wrap('sendKey', (orig, serial, keycode) =>
    owns(serial) ? WebADB.simpleShell(`input keyevent ${keycode}`) : call(orig, serial, keycode));
  wrap('sendControl', (orig, serial, action) =>
    owns(serial) ? WebADB.control(action) : call(orig, serial, action));
  wrap('tap', (orig, serial, x, y) =>
    owns(serial) ? WebADB.simpleShell(`input tap ${x} ${y}`) : call(orig, serial, x, y));
  wrap('swipe', (orig, serial, x1, y1, x2, y2, duration) =>
    owns(serial) ? WebADB.simpleShell(`input swipe ${x1} ${y1} ${x2} ${y2} ${duration || 300}`) : call(orig, serial, x1, y1, x2, y2, duration));
  wrap('inputText', (orig, serial, text) =>
    owns(serial) ? WebADB.simpleShell(`input text "${String(text).replace(/"/g, '\\"')}"`) : call(orig, serial, text));
  wrap('getScreenSize', (orig, serial) =>
    owns(serial) ? WebADB.getScreenSize() : call(orig, serial));
})();

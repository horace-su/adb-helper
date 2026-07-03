/**
 * ADB 通信层 - 基于 ya-webadb (@yume-chan/adb) 实现
 * 使用 ADB Server Transport 连接系统 ADB Server (localhost:5037)
 * 无需 child_process 执行 adb 命令
 */
const path = require('path');
const fs = require('fs');

class ADBClient {
  constructor() {
    this.serverClient = null;
    this.connector = null;
    this.connected = false;
    this._adbModule = null;
    this._serverModule = null;
    this._initPromise = null;
  }

  /**
   * 延迟初始化 ya-webadb 模块（ESM 动态 import）
   */
  async _init() {
    if (this._adbModule) return;
    if (this._initPromise) return this._initPromise;

    this._initPromise = (async () => {
      const [adbMod, serverMod] = await Promise.all([
        import('@yume-chan/adb'),
        import('@yume-chan/adb-server-node-tcp'),
      ]);
      this._adbModule = adbMod;
      this._serverModule = serverMod;
    })();

    await this._initPromise;
  }

  /**
   * 连接到系统 ADB Server
   */
  async _ensureConnected() {
    await this._init();
    if (this.connected && this.serverClient) return;

    try {
      const { AdbServerNodeTcpConnector } = this._serverModule;
      this.connector = new AdbServerNodeTcpConnector();
      this.serverClient = await this.connector.connect({ host: '127.0.0.1', port: 5037 });
      this.connected = true;
    } catch (e) {
      throw new Error(`ADB Server 连接失败: ${e.message}`);
    }
  }

  /**
   * 对指定设备创建 Adb 实例
   */
  async _createAdb(serial) {
    await this._ensureConnected();
    const { Adb } = this._adbModule;
    const transport = await this.serverClient.createTransport({ serial });
    return new Adb(transport);
  }

  /**
   * 列出所有设备
   */
  async listDevices() {
    try {
      await this._ensureConnected();
      const devices = await this.serverClient.getDevices();
      const result = devices.map(d => ({
        serial: d.serial,
        state: d.authenticating ? 'authenticating' : 'device',
        transportId: d.transportId?.toString() || null,
        product: d.product || null,
        model: d.model || null,
        device: d.device || null,
        usb: null,
      }));
      return { success: true, devices: result };
    } catch (e) {
      // Try fallback to child_process
      return this._fallbackListDevices();
    }
  }

  /**
   * 后备方案：通过 child_process 获取设备列表
   */
  async _fallbackListDevices() {
    const { execSync } = require('child_process');
    try {
      const output = execSync('adb devices -l', { encoding: 'utf-8', timeout: 10000 });
      const devices = [];
      const lines = output.split('\n').filter(l => l.trim() && !l.startsWith('List of'));
      for (const line of lines) {
        const parts = line.trim().split(/\s+/);
        if (parts.length >= 2) {
          devices.push({
            serial: parts[0],
            state: parts[1],
            transportId: null,
            product: null, model: null, device: null, usb: null,
          });
        }
      }
      return { success: true, devices };
    } catch (e2) {
      return { success: false, error: `ADB 连接失败: ${e2.message}`, devices: [] };
    }
  }

  /**
   * 连接无线 ADB 设备
   */
  async connect(host, port = 5555) {
    try {
      await this._ensureConnected();
      await this.serverClient.connect({ host, port });
      return { success: true, message: `connected to ${host}:${port}` };
    } catch (e) {
      // Fallback: try adb connect command
      const { execSync } = require('child_process');
      try {
        const output = execSync(`adb connect ${host}:${port}`, { encoding: 'utf-8', timeout: 15000 });
        return { success: true, output: output.trim() };
      } catch (e2) {
        return { success: false, error: e2.message, output: e2.stdout?.trim() || '' };
      }
    }
  }

  /**
   * 断开设备
   */
  async disconnect(serial) {
    try {
      await this._ensureConnected();
      await this.serverClient.disconnect({ serial });
      return { success: true };
    } catch (e) {
      const { execSync } = require('child_process');
      try {
        execSync(`adb disconnect ${serial}`, { encoding: 'utf-8' });
        return { success: true };
      } catch (e2) {
        return { success: false, error: e2.message };
      }
    }
  }

  /**
   * 获取 ADB 版本
   */
  async getVersion() {
    try {
      await this._ensureConnected();
      const version = await this.serverClient.getVersion();
      return { success: true, output: `ADB Server ${version}` };
    } catch (e) {
      return { success: true, output: 'ADB Server (via ya-webadb)' };
    }
  }

  /**
   * 执行 Shell 命令
   */
  async shell(serial, command) {
    try {
      const adb = await this._createAdb(serial);
      const result = await adb.subprocess.spawnAndWait(command);
      return { success: true, output: result.stdout || '', stderr: result.stderr || '' };
    } catch (e) {
      // Fallback
      const { execSync } = require('child_process');
      try {
        const out = execSync(`adb -s ${serial} shell ${command}`, { encoding: 'utf-8', timeout: 30000 });
        return { success: true, output: out.trim() };
      } catch (e2) {
        return { success: false, output: e2.stdout?.trim() || '', error: e2.stderr?.trim() || e2.message };
      }
    }
  }

  /**
   * 执行 shell（流式输出）
   */
  async shellStream(serial, command) {
    return this.shell(serial, command);
  }

  /**
   * 获取设备系统属性
   */
  async getProp(serial, prop) {
    try {
      const adb = await this._createAdb(serial);
      // getProp may return a ReadableStream<string> or string
      const result = await adb.getProp(prop);
      return { success: true, output: String(result) };
    } catch (e) {
      return this.shell(serial, `getprop ${prop}`);
    }
  }

  /**
   * 获取设备信息
   */
  async getDeviceInfo(serial) {
    const info = {};

    // System properties
    const props = [
      'ro.product.model', 'ro.product.manufacturer',
      'ro.build.version.release', 'ro.build.version.sdk',
      'ro.product.cpu.abi', 'ro.serialno',
      'ro.build.display.id',
    ];

    for (const prop of props) {
      const r = await this.getProp(serial, prop);
      info[prop.split('.').pop() || prop] = r.success ? r.output : 'N/A';
    }

    // Battery
    const batResult = await this.shell(serial, 'dumpsys battery');
    if (batResult.success) {
      for (const line of batResult.output.split('\n')) {
        const t = line.trim();
        if (t.startsWith('level:')) info.batteryLevel = t.split(':')[1].trim();
        if (t.startsWith('status:')) info.batteryStatus = t.split(':')[1].trim();
        if (t.startsWith('temperature:')) info.batteryTemp = Math.round(parseInt(t.split(':')[1].trim()) / 10);
      }
    }

    // Display
    const displayR = await this.shell(serial, 'wm size');
    if (displayR.success) {
      const m = displayR.output.match(/(\d+x\d+)/);
      if (m) info.displaySize = m[1];
    }

    const dpiR = await this.shell(serial, 'wm density');
    if (dpiR.success) {
      const m = dpiR.output.match(/(\d+)/);
      if (m) info.displayDensity = m[1];
    }

    // Storage
    const dfR = await this.shell(serial, 'df /data');
    if (dfR.success) {
      const lines = dfR.output.split('\n');
      if (lines.length >= 2) {
        const p = lines[1].split(/\s+/);
        if (p.length >= 4) {
          info.storageTotal = p[1];
          info.storageUsed = p[2];
          info.storageFree = p[3];
        }
      }
    }

    // IP
    const ipR = await this.shell(serial, 'ip addr show wlan0');
    if (ipR.success) {
      const m = ipR.output.match(/inet\s+(\d+\.\d+\.\d+\.\d+)/);
      if (m) info.ipAddress = m[1];
    }

    return info;
  }

  /**
   * 获取应用列表
   */
  async listApps(serial, type = 'all') {
    let cmd = 'pm list packages -f';
    if (type === 'user') cmd += ' -3';
    else if (type === 'system') cmd += ' -s';

    const result = await this.shell(serial, cmd);
    if (!result.success) return result;

    const packages = [];
    const lines = result.output.split('\n').filter(l => l.trim());

    for (const line of lines) {
      const m = line.match(/^package:(.+)=(.+)$/);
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
  }

  /**
   * 安装 APK
   */
  async installApk(serial, apkPath, options = {}) {
    const { execSync } = require('child_process');
    let args = ['install'];
    if (options.replace) args.push('-r');
    if (options.downgrade) args.push('-d');
    if (options.grant) args.push('-g');
    args.push(apkPath);

    try {
      const out = execSync(`adb -s ${serial} ${args.join(' ')}`, { encoding: 'utf-8', timeout: 120000 });
      return { success: true, output: out.trim() };
    } catch (e) {
      return { success: false, output: e.stdout?.trim() || '', error: e.stderr?.trim() || e.message };
    }
  }

  /**
   * 卸载应用
   */
  async uninstallApp(serial, packageName, keepData = false) {
    const { execSync } = require('child_process');
    let cmd = `adb -s ${serial} uninstall`;
    if (keepData) cmd += ' -k';
    cmd += ` ${packageName}`;
    try {
      const out = execSync(cmd, { encoding: 'utf-8', timeout: 30000 });
      return { success: true, output: out.trim() };
    } catch (e) {
      return { success: false, output: e.stdout?.trim() || '', error: e.stderr?.trim() || e.message };
    }
  }

  /**
   * 列出文件目录
   */
  async listFiles(serial, remotePath = '/sdcard') {
    const result = await this.shell(serial, `ls -la "${remotePath}"`);
    if (!result.success) return result;

    const items = [];
    const lines = result.output.split('\n').filter(l => l.trim());

    for (const line of lines) {
      const parts = line.split(/\s+/);
      if (parts.length < 8) continue;
      const name = parts.slice(7).join(' ');
      if (name === '.' || name === '..') continue;

      items.push({
        name,
        isDir: parts[0].startsWith('d'),
        size: parts[0].startsWith('d') ? '-' : parts[4],
        date: `${parts[5]} ${parts[6]}`,
        permissions: parts[0],
        owner: parts[2],
        path: remotePath === '/' ? `/${name}` : `${remotePath}/${name}`,
      });
    }

    return { success: true, items, path: remotePath };
  }

  /**
   * 推送文件到设备
   */
  async pushFile(serial, localPath, remotePath) {
    const { execSync } = require('child_process');
    try {
      const out = execSync(`adb -s ${serial} push "${localPath}" "${remotePath}"`, { encoding: 'utf-8', timeout: 120000 });
      return { success: true, output: out.trim() };
    } catch (e) {
      return { success: false, error: e.message, output: e.stdout?.trim() || '' };
    }
  }

  /**
   * 从设备拉取文件
   */
  async pullFile(serial, remotePath, localPath) {
    const { execSync } = require('child_process');
    try {
      const out = execSync(`adb -s ${serial} pull "${remotePath}" "${localPath}"`, { encoding: 'utf-8', timeout: 120000 });
      return { success: true, output: out.trim() };
    } catch (e) {
      return { success: false, error: e.message, output: e.stdout?.trim() || '' };
    }
  }

  /**
   * 创建目录
   */
  async mkdir(serial, remotePath) {
    return this.shell(serial, `mkdir -p "${remotePath}"`);
  }

  /**
   * 创建空文件
   */
  async touchFile(serial, remotePath) {
    return this.shell(serial, `touch "${remotePath}"`);
  }

  /**
   * 删除文件/目录
   */
  async remove(serial, remotePath, recursive = false) {
    const cmd = recursive ? `rm -rf "${remotePath}"` : `rm "${remotePath}"`;
    return this.shell(serial, cmd);
  }

  /**
   * 按键事件
   */
  async keyEvent(serial, keycode) {
    return this.shell(serial, `input keyevent ${keycode}`);
  }

  /**
   * 点击
   */
  async tap(serial, x, y) {
    return this.shell(serial, `input tap ${x} ${y}`);
  }

  /**
   * 滑动
   */
  async swipe(serial, x1, y1, x2, y2, durationMs = 300) {
    return this.shell(serial, `input swipe ${x1} ${y1} ${x2} ${y2} ${durationMs}`);
  }

  /**
   * 输入文本
   */
  async inputText(serial, text) {
    return this.shell(serial, `input text "${text.replace(/"/g, '\\"')}"`);
  }

  /**
   * 截屏
   */
  async screenshot(serial) {
    const { execSync } = require('child_process');
    try {
      const base64 = execSync(`adb -s ${serial} exec-out screencap -p`, {
        encoding: 'base64',
        timeout: 10000,
      });
      return { success: true, data: base64 };
    } catch (e) {
      return { success: false, error: e.message };
    }
  }

  /**
   * 获取屏幕尺寸
   */
  async getScreenSize(serial) {
    const result = await this.shell(serial, 'wm size');
    if (result.success) {
      const m = result.output.match(/(\d+)x(\d+)/);
      if (m) {
        return { success: true, width: parseInt(m[1]), height: parseInt(m[2]) };
      }
    }
    return result;
  }

  /**
   * 配对
   */
  async pair(host, port, code) {
    const { execSync } = require('child_process');
    try {
      const out = execSync(`adb pair ${host}:${port} ${code}`, { encoding: 'utf-8', timeout: 30000 });
      return { success: true, output: out.trim() };
    } catch (e) {
      return { success: false, error: e.stderr?.trim() || e.message, output: e.stdout?.trim() || '' };
    }
  }

  /**
   * USB 检测
   */
  async detectUSB() {
    const result = await this.listDevices();
    return result;
  }
}

const adbClient = new ADBClient();
module.exports = adbClient;

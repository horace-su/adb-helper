/**
 * 连接页 - 设备管理与连接
 * WebUSB 直连（无需后端） + 经后端的 USB / 无线 ADB
 */
function renderConnectPage(container) {
  let connectedDevice = null;
  let refreshTimer = null;
  // null=未探测, true=有后端, false=纯静态页（无后端）
  let hasBackend = null;

  const html = `
    <div class="page-section">
      <h2>🔗 连接控制</h2>
      <div class="subtitle">选择一种方式接入 ADB 设备</div>
      <button class="btn btn-primary btn-large backend-only" id="scan-btn" onclick="scanDevices()">
        🔍 扫描局域网设备
      </button>
    </div>

    <div class="page-section">
      <h3>USB 直连（浏览器 WebUSB）· 无需后端</h3>
      <div class="connect-card">
        <div class="icon">🔌</div>
        <div class="info">
          <div class="label">添加 USB 设备</div>
          <div class="desc" id="webusb-status">点击「添加」，在浏览器弹窗里选择要授权的 USB 设备</div>
        </div>
        <div class="actions">
          <button class="btn btn-primary btn-small" id="webusb-add-btn" onclick="addWebUSBDevice()">添加</button>
        </div>
      </div>
      <div id="webusb-available"></div>
    </div>

    <div class="page-section backend-only" id="backend-section">
      <h3>USB ADB（经后端）</h3>
      <div class="connect-card">
        <div class="icon">📱</div>
        <div class="info">
          <div class="label">USB ADB</div>
          <div class="desc" id="usb-status">未检测到设备，请连接数据线并允许调试</div>
        </div>
        <div class="actions">
          <button class="btn btn-secondary btn-small" onclick="detectUSB()">检测</button>
        </div>
      </div>

      <h3 style="margin-top:16px;">无线 ADB 直连</h3>
      <div class="connect-card">
        <div class="icon">📶</div>
        <div class="info">
          <div class="label">无线 ADB 直连</div>
          <div class="desc">输入设备的 IP 地址和端口号</div>
        </div>
        <div class="actions">
          <input type="text" id="wiFiHost" placeholder="192.168.1.82:5555" value="192.168.1.82:5555" style="width:180px;padding:6px 10px;font-size:13px;">
          <button class="btn btn-primary btn-small" onclick="connectWiFi()">连接</button>
        </div>
      </div>

      <h3 style="margin-top:16px;">无线 ADB 配对</h3>
      <div class="connect-card">
        <div class="icon">🔐</div>
        <div class="info">
          <div class="label">无线 ADB 配对 (Android 11+)</div>
          <div class="desc">输入配对地址和配对码</div>
        </div>
        <div class="actions" style="flex-direction:column;gap:6px;">
          <input type="text" id="pairHost" placeholder="配对地址/[IPv6]:端口" style="padding:6px 10px;font-size:13px;width:200px;">
          <div style="display:flex;gap:6px;">
            <input type="text" id="pairCode" placeholder="配对码" style="padding:6px 10px;font-size:13px;width:100px;">
            <button class="btn btn-primary btn-small" onclick="pairDevice()">配对</button>
          </div>
        </div>
      </div>
    </div>

    <div class="page-section" id="no-backend-note" style="display:none;">
      <div class="subtitle">⚠️ 未检测到后端服务（纯静态页）。经后端的 USB / 无线 ADB 不可用，请使用上方 WebUSB 直连。</div>
    </div>

    <div class="page-section">
      <h2>📋 已连接设备 <span id="device-count" style="font-size:13px;color:var(--text-secondary);font-weight:400;"></span></h2>
      <div id="device-list">
        <div class="empty-state">
          <div class="empty-icon">📱</div>
          <p>暂无已连接的设备</p>
        </div>
      </div>
    </div>
  `;

  container.innerHTML = html;

  /* ===== 后端探测：纯静态页（GitHub Pages）不打后端 API ===== */
  async function detectBackend() {
    // 纯 WebUSB 静态模式：直接判定无后端，连探测请求都不发
    if (window.APP_CONFIG && window.APP_CONFIG.STATIC) return false;
    try {
      const res = await fetch(API.base + '/devices/version', { method: 'GET' });
      if (!res.ok) return false;
      await res.json(); // 静态托管常返回 index.html，非 JSON 会抛错
      return true;
    } catch {
      return false;
    }
  }

  function applyBackendMode(backend) {
    hasBackend = backend;
    document.querySelectorAll('.backend-only').forEach((el) => {
      el.style.display = backend ? '' : 'none';
    });
    const note = document.getElementById('no-backend-note');
    if (note) note.style.display = backend ? 'none' : '';
  }

  /* ===== WebUSB 直连 ===== */
  window.addWebUSBDevice = async () => {
    const status = document.getElementById('webusb-status');
    if (!window.WebADB || !WebADB.supported) {
      if (status) status.textContent = '当前浏览器不支持 WebUSB，请用 Chrome / Edge 并通过 HTTPS/localhost 访问';
      showToast('浏览器不支持 WebUSB', 'error');
      return;
    }
    try {
      const { serial } = await WebADB.requestDevice();
      showToast('已添加设备: ' + serial, 'success');
      await refreshWebUSBAvailable();
    } catch (e) {
      if (!/取消/.test(e.message || '')) showToast('添加失败: ' + (e.message || '未知错误'), 'error');
    }
  };

  window.connectWebUSBDevice = async (serial) => {
    const status = document.getElementById('webusb-status');
    try {
      const { serial: s, info } = await WebADB.connect(serial);
      if (status) {
        status.textContent = `已直连 ${info?.model || s}`;
        status.style.color = 'var(--success)';
      }
      showToast('USB 直连成功: ' + s, 'success');
      await refreshWebUSBAvailable();
      await refreshFromAPI();
    } catch (e) {
      showToast('连接失败: ' + (e.message || '未知错误'), 'error');
    }
  };

  window.disconnectWebUSB = async () => {
    await WebADB.disconnect();
    const status = document.getElementById('webusb-status');
    if (status) {
      status.textContent = '点击「添加」，在浏览器弹窗里选择要授权的 USB 设备';
      status.style.color = 'var(--text-secondary)';
    }
    showToast('已断开直连设备', 'info');
    await refreshWebUSBAvailable();
    await refreshFromAPI();
  };

  // 展示「可用设备」：已授权但尚未连接的 WebUSB 设备（静默，不弹框）
  async function refreshWebUSBAvailable() {
    const box = document.getElementById('webusb-available');
    if (!box) return;
    if (!window.WebADB || !WebADB.supported) { box.innerHTML = ''; return; }
    const authorized = await WebADB.listAuthorized();
    const pending = authorized.filter((d) => d.serial !== WebADB.serial);
    if (pending.length === 0) { box.innerHTML = ''; return; }
    box.innerHTML = pending.map((d) => `
      <div class="connect-card" style="margin-top:8px;">
        <div class="icon">🔌</div>
        <div class="info">
          <div class="label">${d.name || d.serial}</div>
          <div class="desc">${d.serial} · 已授权，待连接</div>
        </div>
        <div class="actions">
          <button class="btn btn-primary btn-small" onclick="connectWebUSBDevice('${d.serial}')">连接</button>
        </div>
      </div>
    `).join('');
  }

  /* ===== 经后端的连接方式 ===== */
  window.scanDevices = async () => {
    const result = await API.listDevices();
    if (result.success) {
      refreshDeviceList(mergeWebUSB(result.devices));
      showToast('扫描完成', 'success');
    } else {
      showToast('扫描失败: ' + (result.error || 'ADB 是否已安装？'), 'error');
    }
  };

  window.detectUSB = async () => {
    const result = await API.refreshDevices();
    const usbStatus = document.getElementById('usb-status');
    if (result.success) {
      const usbDevices = result.devices.filter(d => d.usb === 'usb');
      if (usbDevices.length > 0) {
        usbStatus.textContent = `已检测到 ${usbDevices.length} 个 USB 设备`;
        usbStatus.style.color = 'var(--success)';
        refreshDeviceList(mergeWebUSB(result.devices));
      } else {
        usbStatus.textContent = '未检测到设备，请连接数据线并允许调试';
        usbStatus.style.color = 'var(--text-secondary)';
      }
    }
  };

  window.connectWiFi = async () => {
    const input = document.getElementById('wiFiHost');
    const val = input.value.trim();
    if (!val) { showToast('请输入 IP 地址', 'error'); return; }

    let host, port = 5555;
    if (val.includes(':')) {
      [host, port] = val.split(':');
      port = parseInt(port);
    } else {
      host = val;
    }

    const result = await API.connectDevice(host, port);
    if (result.success || (result.output && result.output.includes('connected'))) {
      showToast('连接成功: ' + host, 'success');
      await refreshFromAPI();
    } else {
      showToast('连接失败: ' + (result.error || result.output || '未知错误'), 'error');
    }
  };

  window.pairDevice = async () => {
    const host = document.getElementById('pairHost').value.trim();
    const code = document.getElementById('pairCode').value.trim();
    if (!host || !code) { showToast('请输入配对地址和配对码', 'error'); return; }

    let pairHost, pairPort = 5555;
    if (host.includes(':')) {
      [pairHost, pairPort] = host.split(':');
      pairPort = parseInt(pairPort);
    } else {
      pairHost = host;
    }

    const result = await API.pairDevice(pairHost, pairPort, code);
    if (result.success || result.output?.includes('Successfully')) {
      showToast('配对成功', 'success');
    } else {
      showToast('配对失败: ' + (result.error || result.output || '未知错误'), 'error');
    }
  };

  window.disconnectDevice = async (serial) => {
    const result = await API.disconnectDevice(serial);
    if (result.success) {
      showToast('已断开', 'info');
      await refreshFromAPI();
    }
  };

  window.openDevice = (serial) => {
    window.__selectedSerial = serial;
    router.navigate('device');
  };

  // 把 WebUSB 已连接设备并入后端设备列表（后端不存在时也能显示）
  function mergeWebUSB(devices) {
    devices = devices || [];
    const webEntry = window.WebADB && WebADB.asDeviceEntry();
    if (webEntry && !devices.some(d => d.serial === webEntry.serial)) {
      return [webEntry, ...devices];
    }
    return devices;
  }

  window.refreshFromAPI = async () => {
    let devices = [];
    if (hasBackend !== false) {
      const result = await API.listDevices();
      if (result.success) devices = result.devices || [];
    }
    refreshDeviceList(mergeWebUSB(devices));
  };

  function refreshDeviceList(devices) {
    const list = document.getElementById('device-list');
    const count = document.getElementById('device-count');

    if (!devices || devices.length === 0) {
      count.textContent = '';
      list.innerHTML = `<div class="empty-state"><div class="empty-icon">📱</div><p>暂无已连接的设备</p></div>`;
      connectedDevice = null;
      return;
    }

    count.textContent = `· ${devices.length} 台`;
    const connected = devices.filter(d => d.state === 'device');
    const others = devices.filter(d => d.state !== 'device');

    let html = '';
    for (const dev of connected) {
      const isWebUSB = dev.transport === 'webusb';
      const isUSB = dev.usb === 'usb';
      const kind = isWebUSB ? 'USB 直连' : (isUSB ? 'USB ADB' : '无线 ADB');
      const disconnectCall = isWebUSB ? 'disconnectWebUSB()' : `disconnectDevice('${dev.serial}')`;
      html += `
        <div class="device-item">
          <div class="device-icon">${isWebUSB ? '🔌' : '📱'}</div>
          <div class="device-info">
            <div class="address">${dev.serial}</div>
            <div class="meta">
              <span class="status-badge connected">✓ 已连接 · ${kind}</span>
              ${dev.model ? `<span style="margin-left:8px;">${dev.model}</span>` : ''}
            </div>
          </div>
          <div class="actions">
            <button class="btn btn-secondary btn-small" onclick="${disconnectCall}">断开</button>
            <button class="btn btn-primary btn-small" onclick="openDevice('${dev.serial}')">打开</button>
          </div>
        </div>
      `;
    }

    for (const dev of others) {
      html += `
        <div class="device-item">
          <div class="device-icon">📱</div>
          <div class="device-info">
            <div class="address">${dev.serial}</div>
            <div class="meta">
              <span class="status-badge ${dev.state === 'offline' ? 'offline' : 'disconnected'}">${dev.state === 'offline' ? '✗ 离线' : '○ 未授权'}</span>
            </div>
          </div>
        </div>
      `;
    }

    list.innerHTML = html;
    connectedDevice = connected.length > 0 ? connected[0] : null;
  }

  // 设备物理插拔时刷新可用列表（仅对已授权设备触发）
  const usbListener = () => { refreshWebUSBAvailable(); };
  if (window.WebADB && WebADB.supported) {
    navigator.usb.addEventListener('connect', usbListener);
    navigator.usb.addEventListener('disconnect', usbListener);
  }

  // 初始化 WebUSB 卡片状态
  (function initWebUSB() {
    const status = document.getElementById('webusb-status');
    const btn = document.getElementById('webusb-add-btn');
    if (!window.WebADB || !WebADB.supported) {
      if (status) status.textContent = '当前浏览器不支持 WebUSB（需 Chrome / Edge + HTTPS/localhost）';
      if (btn) { btn.disabled = true; btn.textContent = '不支持'; }
    } else if (WebADB.serial) {
      if (status) {
        status.textContent = `已直连 ${WebADB.info?.model || WebADB.serial}`;
        status.style.color = 'var(--success)';
      }
    }
  })();

  // 启动：先恢复已授权 WebUSB 设备，再按有无后端决定轮询策略
  (async function start() {
    await refreshWebUSBAvailable();
    const backend = await detectBackend();
    applyBackendMode(backend);
    await refreshFromAPI();
    // 有后端才轮询 API；纯静态页只轻量刷新 WebUSB 可用列表（本地调用，无网络）
    refreshTimer = setInterval(async () => {
      await refreshFromAPI();
      await refreshWebUSBAvailable();
    }, 5000);
  })();

  // Cleanup on page leave
  container._cleanup = () => {
    if (refreshTimer) clearInterval(refreshTimer);
    if (window.WebADB && WebADB.supported) {
      navigator.usb.removeEventListener('connect', usbListener);
      navigator.usb.removeEventListener('disconnect', usbListener);
    }
  };
}

// Register route
router.register('connect', renderConnectPage);

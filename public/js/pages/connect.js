/**
 * 连接页 - 设备管理与连接
 * 匹配海报UI：USB ADB / 无线直连 / 无线配对 + 已连接设备列表
 */
function renderConnectPage(container) {
  let connectedDevice = null;
  let refreshTimer = null;

  const html = `
    <div class="page-section">
      <h2>🔗 连接控制</h2>
      <div class="subtitle">选择一种方式接入 ADB 设备</div>
      <button class="btn btn-primary btn-large" onclick="scanDevices()">
        🔍 扫描局域网设备
      </button>
    </div>

    <div class="page-section">
      <h3>USB ADB</h3>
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

  // Define page functions
  window.scanDevices = async () => {
    const result = await API.listDevices();
    if (result.success) {
      refreshDeviceList(result.devices);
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
        refreshDeviceList(result.devices);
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
    // Navigate to device control, storing serial
    window.__selectedSerial = serial;
    router.navigate('device');
  };

  window.refreshFromAPI = async () => {
    const result = await API.listDevices();
    if (result.success) {
      refreshDeviceList(result.devices);
    }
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
      const isUSB = dev.usb === 'usb';
      html += `
        <div class="device-item">
          <div class="device-icon">📱</div>
          <div class="device-info">
            <div class="address">${dev.serial}</div>
            <div class="meta">
              <span class="status-badge connected">✓ 已连接 · ${isUSB ? 'USB ADB' : '无线 ADB'}</span>
              ${dev.model ? `<span style="margin-left:8px;">${dev.model}</span>` : ''}
            </div>
          </div>
          <div class="actions">
            <button class="btn btn-secondary btn-small" onclick="disconnectDevice('${dev.serial}')">断开</button>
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

  // Auto refresh every 5s
  refreshTimer = setInterval(refreshFromAPI, 5000);
  refreshFromAPI();

  // Cleanup on page leave
  container._cleanup = () => {
    if (refreshTimer) clearInterval(refreshTimer);
  };
}

// Register route
router.register('connect', renderConnectPage);

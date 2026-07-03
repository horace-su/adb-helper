/**
 * 设备信息页
 */
function renderDeviceInfoPage(container) {
  const serial = window.__selectedSerial;
  if (!serial) {
    container.innerHTML = `<div class="page-section"><div class="empty-state"><div class="empty-icon">📱</div><p>请先在连接页选择设备</p><button class="btn btn-primary" onclick="router.navigate('connect')" style="margin-top:12px;">前往连接</button></div></div>`;
    return;
  }

  const html = `
    <div class="page-section">
      <h2>📱 设备信息</h2>
      <div class="subtitle">${serial}</div>
      <div id="device-info-grid" class="loading">
        <div class="spinner"></div>
        <p>正在获取设备信息...</p>
      </div>
    </div>

    <div class="page-section">
      <h2>⚡ 性能状态</h2>
      <div id="performance-info" class="loading">
        <div class="spinner"></div>
      </div>
    </div>

    <div class="page-section">
      <h2>🔗 快速操作</h2>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
        <button class="btn btn-primary btn-small" onclick="router.navigate('control')">🖥️ 远程控制</button>
        <button class="btn btn-primary btn-small" onclick="router.navigate('panel')">🎮 控制面板</button>
        <button class="btn btn-primary btn-small" onclick="router.navigate('terminal')">💻 终端</button>
        <button class="btn btn-primary btn-small" onclick="router.navigate('apps')">📦 应用管理</button>
        <button class="btn btn-primary btn-small" onclick="router.navigate('files')">📁 文件管理</button>
        <button class="btn btn-secondary btn-small" onclick="refreshAll()">🔄 刷新</button>
      </div>
    </div>
  `;

  container.innerHTML = html;

  window.refreshAll = async () => {
    const infoGrid = document.getElementById('device-info-grid');
    const perfGrid = document.getElementById('performance-info');

    // Device info
    const info = await API.getDeviceInfo(serial);
    if (info.success) {
      const fields = [
        { label: '设备型号', value: info.model || 'N/A' },
        { label: '制造商', value: info.manufacturer || 'N/A' },
        { label: 'Android 版本', value: info.release || 'N/A' },
        { label: 'SDK 版本', value: info.sdk || 'N/A' },
        { label: 'CPU 架构', value: info.abi || 'N/A' },
        { label: '序列号', value: info.serialno || serial },
        { label: '系统版本', value: info['display.id'] || 'N/A' },
        { label: '分辨率', value: info.displaySize || 'N/A' },
        { label: 'DPI', value: info.displayDensity || 'N/A' },
        { label: '电池电量', value: info.batteryLevel ? `${info.batteryLevel}%` : 'N/A' },
        { label: '电池温度', value: info.batteryTemp ? `${info.batteryTemp}°C` : 'N/A' },
        { label: 'IP 地址', value: info.ipAddress || 'N/A' },
      ];
      infoGrid.innerHTML = `<div class="info-grid">${fields.map(f => `
        <div class="info-item">
          <div class="info-label">${f.label}</div>
          <div class="info-value">${f.value}</div>
        </div>
      `).join('')}</div>`;
    } else {
      infoGrid.innerHTML = `<div class="empty-state"><p>获取设备信息失败</p></div>`;
    }

    // Performance
    const perf = await API.execCommand(serial, 'free -h');
    if (perf.success) {
      const lines = perf.output.split('\n').slice(0, 3);
      perfGrid.innerHTML = `<div class="terminal-output" style="background:#1a1a2e;color:#a5f3fc;min-height:auto;font-size:12px;">${lines.join('\n') || 'N/A'}</div>`;
    } else {
      perfGrid.innerHTML = `<div class="empty-state"><p>获取失败</p></div>`;
    }
  };

  refreshAll();
}

router.register('device', renderDeviceInfoPage);

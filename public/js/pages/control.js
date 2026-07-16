/**
 * 远程控制页 - 屏幕镜像 + 控制面板
 * 匹配海报：遥控增强 + 基础控制
 */
function renderControlPage(container) {
  const serial = window.__selectedSerial;
  if (!serial) {
    container.innerHTML = `<div class="page-section"><div class="empty-state"><div class="empty-icon">📱</div><p>请先在连接页选择设备</p><button class="btn btn-primary" onclick="router.navigate('connect')" style="margin-top:12px;">前往连接</button></div></div>`;
    return;
  }

  let streaming = false;
  let removeListeners = [];

  const html = `
    <div class="page-section">
      <h2>🖥️ 遥控增强</h2>
      <div class="subtitle">音频回传、剪切板、息屏控制</div>
    </div>

    <div class="page-section">
      <div class="screen-controls">
        <label>码率:</label>
        <select id="bitrate" style="padding:6px 10px;border:1px solid var(--border);border-radius:6px;font-size:13px;">
          <option value="1">1 Mbps</option>
          <option value="2">2 Mbps</option>
          <option value="4" selected>4 Mbps</option>
          <option value="8">8 Mbps</option>
          <option value="16">16 Mbps</option>
        </select>
        <label>分辨率:</label>
        <select id="resolution" style="padding:6px 10px;border:1px solid var(--border);border-radius:6px;font-size:13px;">
          <option value="original" selected>原始</option>
          <option value="720p">720p</option>
          <option value="480p">480p</option>
        </select>
      </div>

      <div class="toggle-row">
        <label>音频回传</label>
        <button class="toggle" id="toggle-audio" onclick="this.classList.toggle('on')"></button>
      </div>
      <div class="toggle-row">
        <label>息屏控制</label>
        <button class="toggle on" id="toggle-screen-off" onclick="this.classList.toggle('on')"></button>
      </div>

      <div style="display:flex;gap:12px;margin-top:16px;">
        <button class="btn btn-secondary btn-large" id="btn-stop" onclick="stopStream()" disabled>⏹ 停止</button>
        <button class="btn btn-primary btn-large" id="btn-start" onclick="startStream()">▶ 开始</button>
      </div>
    </div>

    <div class="page-section">
      <div class="screen-container" id="screen-container">
        <div class="empty-state" id="screen-placeholder">
          <div class="empty-icon">📱</div>
          <p>点击"开始"启动屏幕镜像</p>
        </div>
        <img id="screen-image" style="display:none;" alt="远程屏幕">
      </div>
    </div>
  `;

  container.innerHTML = html;

  window.startStream = async () => {
    if (streaming) return;
    if (window.WebADB && WebADB.owns(serial)) {
      showToast('直连模式暂不支持实时投屏（需 WebSocket 后端），可用「截图」或后端模式', 'info');
      return;
    }
    streaming = true;

    document.getElementById('btn-start').disabled = true;
    document.getElementById('btn-stop').disabled = false;
    document.getElementById('screen-placeholder').style.display = 'none';
    const img = document.getElementById('screen-image');
    img.style.display = 'block';

    // Use WebSocket for screen streaming
    const handler = (msg) => {
      if (msg.type === 'screen:frame') {
        img.src = msg.data;
      }
    };
    wsClient.on('screen:frame', handler);
    removeListeners.push(() => wsClient.emit = null);
    // Actually store the unsubscribe function
    const unsub = wsClient.on('screen:frame', handler);
    removeListeners.push(unsub);

    wsClient.send('screen:start', { serial, params: { fps: 5 } });
  };

  window.stopStream = () => {
    streaming = false;
    wsClient.send('screen:stop');
    document.getElementById('btn-start').disabled = false;
    document.getElementById('btn-stop').disabled = true;
    document.getElementById('screen-placeholder').style.display = '';

    // Cleanup listeners
    removeListeners.forEach(fn => fn());
    removeListeners = [];
  };

  container._cleanup = () => {
    if (streaming) {
      wsClient.send('screen:stop');
    }
    removeListeners.forEach(fn => fn());
    removeListeners = [];
  };
}

/**
 * 控制面板页 - 设备基础控制
 */
function renderControlPanelPage(container) {
  const serial = window.__selectedSerial;
  if (!serial) {
    container.innerHTML = `<div class="page-section"><div class="empty-state"><div class="empty-icon">📱</div><p>请先在连接页选择设备</p><button class="btn btn-primary" onclick="router.navigate('connect')" style="margin-top:12px;">前往连接</button></div></div>`;
    return;
  }

  const controls = [
    { label: 'Home', icon: '🏠', action: 'home' },
    { label: '返回', icon: '↩️', action: 'back' },
    { label: '最近任务', icon: '📋', action: 'recent' },
    { label: '电源键', icon: '🔘', action: 'power' },
    { label: '音量+', icon: '🔊', action: 'volume_up' },
    { label: '音量-', icon: '🔉', action: 'volume_down' },
    { label: '屏幕电源', icon: '💡', action: 'screen_off' },
    { label: '旋转开关', icon: '🔄', action: 'rotate' },
  ];

  const utilities = [
    { label: '截图', icon: '📸', action: 'screenshot' },
    { label: '修改 DPI', icon: '📏', action: 'dpi' },
    { label: '修改分辨率', icon: '🖥️', action: 'resolution' },
    { label: '高级重启', icon: '♻️', action: 'reboot' },
  ];

  const html = `
    <div class="page-section">
      <h2>🎮 基础控制</h2>
      <div class="subtitle">常用操作更集中</div>
      <div class="control-grid">
        ${controls.map(c => `
          <button class="control-btn" onclick="sendCtrl('${c.action}')">
            <span class="ctrl-icon">${c.icon}</span>
            ${c.label}
          </button>
        `).join('')}
      </div>
    </div>

    <div class="page-section">
      <h2>🔧 实用工具</h2>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">
        <button class="btn btn-secondary" onclick="takeScreenshot()">📸 截图</button>
        <button class="btn btn-secondary" onclick="modifyDPI()">📏 修改 DPI</button>
        <button class="btn btn-secondary" onclick="modifyResolution()">🖥️ 修改分辨率</button>
        <button class="btn btn-secondary" onclick="advancedReboot()">♻️ 高级重启</button>
      </div>
      <div id="util-output" style="margin-top:8px;font-size:12px;color:var(--text-secondary);"></div>
    </div>

    <div class="page-section">
      <h2>⌨️ 输入文本</h2>
      <div style="display:flex;gap:8px;margin-top:8px;">
        <input type="text" id="input-text-area" placeholder="输入要在设备上显示的文本..." style="flex:1;">
        <button class="btn btn-primary btn-small" onclick="sendText()">发送</button>
      </div>
    </div>
  `;

  container.innerHTML = html;

  window.sendCtrl = async (action) => {
    const result = await API.sendControl(serial, action);
    if (!result.success) {
      showToast('操作失败: ' + (result.error || ''), 'error');
    }
  };

  window.sendText = async () => {
    const text = document.getElementById('input-text-area').value;
    if (!text) return;
    const result = await API.inputText(serial, text);
    if (result.success) {
      document.getElementById('input-text-area').value = '';
      showToast('文本已发送', 'success');
    } else {
      showToast('发送失败', 'error');
    }
  };

  window.takeScreenshot = async () => {
    if (window.WebADB && WebADB.owns(serial)) {
      showToast('截图中...', 'info');
      const r = await WebADB.screenshot();
      if (r.success) {
        window.open(r.url, '_blank');
      } else {
        showToast('截图失败: ' + (r.error || ''), 'error');
      }
      return;
    }
    window.open(`/api/control/screenshot?serial=${encodeURIComponent(serial)}`, '_blank');
    showToast('截图中...', 'info');
  };

  window.modifyDPI = async () => {
    const dpi = prompt('输入新的 DPI 值 (默认 420):', '420');
    if (!dpi) return;
    const result = await API.execCommand(serial, `wm density ${dpi}`);
    document.getElementById('util-output').textContent = result.success ? `DPI 已改为 ${dpi}` : '修改失败';
    if (result.success) showToast('DPI 修改成功', 'success');
  };

  window.modifyResolution = async () => {
    const res = prompt('输入新的分辨率 (如 1080x1920):', '1080x1920');
    if (!res) return;
    const result = await API.execCommand(serial, `wm size ${res}`);
    document.getElementById('util-output').textContent = result.success ? `分辨率已改为 ${res}` : '修改失败';
    if (result.success) showToast('分辨率修改成功', 'success');
  };

  window.advancedReboot = async () => {
    const mode = prompt('重启模式: reboot(普通)/recovery(恢复)/bootloader(引导)', 'reboot');
    if (!mode) return;
    if (!confirm(`确定要执行 ${mode} 重启吗？`)) return;
    const result = await API.execCommand(serial, `reboot ${mode}`);
    document.getElementById('util-output').textContent = result.success ? '重启命令已发送' : '重启失败';
  };
}

router.register('control', renderControlPage);
router.register('panel', renderControlPanelPage);

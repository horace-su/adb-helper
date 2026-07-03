/**
 * 应用管理页 - 匹配海报UI
 */
function renderAppsPage(container) {
  const serial = window.__selectedSerial;
  if (!serial) {
    container.innerHTML = `<div class="page-section"><div class="empty-state"><div class="empty-icon">📱</div><p>请先在连接页选择设备</p><button class="btn btn-primary" onclick="router.navigate('connect')" style="margin-top:12px;">前往连接</button></div></div>`;
    return;
  }

  let allApps = [];
  let filterType = 'all';

  const html = `
    <div class="page-section">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <h2>📦 应用管理</h2>
        <span style="font-size:12px;color:var(--text-secondary);" id="app-count"></span>
      </div>
      <div class="subtitle">状态清楚，传输更顺手</div>
      <div style="display:flex;gap:8px;margin-bottom:12px;">
        <span class="status-badge connected" style="cursor:pointer;" onclick="setFilter('all')" id="filter-all">全部</span>
        <span class="status-badge" style="cursor:pointer;background:var(--purple-50);color:var(--purple-700);" onclick="setFilter('user')" id="filter-user">用户应用</span>
        <span class="status-badge" style="cursor:pointer;background:#dbeafe;color:#1e40af;" onclick="setFilter('system')" id="filter-system">系统应用</span>
      </div>
    </div>

    <div class="page-section">
      <div class="search-bar">
        <input type="text" id="app-search" placeholder="搜索应用或包名" oninput="searchApps(this.value)">
        <input type="file" id="apk-file" accept=".apk" style="display:none;" onchange="installAPK(this)">
        <button class="btn btn-primary btn-small" onclick="document.getElementById('apk-file').click()">📥 安装 APK</button>
      </div>

      <div style="display:flex;gap:8px;margin-bottom:12px;">
        <button class="btn btn-secondary btn-small" onclick="batchUninstall()">🗑️ 批量卸载</button>
        <button class="btn btn-secondary btn-small" onclick="refreshApps()">🔄 刷新</button>
      </div>

      <div id="app-list" class="loading">
        <div class="spinner"></div>
        <p>正在获取应用列表...</p>
      </div>
    </div>
  `;

  container.innerHTML = html;

  window.setFilter = (type) => {
    filterType = type;
    document.querySelectorAll('[id^="filter-"]').forEach(el => el.className = 'status-badge');
    const el = document.getElementById('filter-' + type);
    if (el) el.className = 'status-badge connected';
    renderAppList();
  };

  window.searchApps = (query) => {
    renderAppList(query);
  };

  window.installAPK = async (input) => {
    if (!input.files.length) return;
    const formData = new FormData();
    formData.append('serial', serial);
    formData.append('apk', input.files[0]);

    showToast('正在安装 APK...', 'info');
    const result = await API.installApk(formData);
    if (result.success || result.output?.includes('Success')) {
      showToast('安装成功', 'success');
      refreshApps();
    } else {
      showToast('安装失败: ' + (result.error || result.output || '未知错误'), 'error');
    }
    input.value = '';
  };

  window.batchUninstall = async () => {
    const selected = document.querySelectorAll('.app-select:checked');
    if (selected.length === 0) {
      showToast('请先选择要卸载的应用', 'info');
      return;
    }
    if (!confirm(`确定要卸载 ${selected.length} 个应用吗？`)) return;

    for (const cb of selected) {
      const pkg = cb.dataset.pkg;
      await API.uninstallApp(serial, pkg);
    }
    showToast('卸载完成', 'success');
    refreshApps();
  };

  window.refreshApps = async () => {
    const list = document.getElementById('app-list');
    list.innerHTML = `<div class="loading"><div class="spinner"></div><p>正在刷新...</p></div>`;
    const result = await API.listApps(serial, 'all');
    if (result.success) {
      allApps = result.packages;
      document.getElementById('app-count').textContent = `共 ${allApps.length} 个应用`;
      renderAppList();
    } else {
      list.innerHTML = `<div class="empty-state"><p>获取失败: ${result.error || '设备可能未连接'}</p></div>`;
    }
  };

  function renderAppList(query) {
    const list = document.getElementById('app-list');
    let apps = allApps;

    // Filter by type
    if (filterType === 'user') apps = apps.filter(a => a.type === 'user');
    else if (filterType === 'system') apps = apps.filter(a => a.type === 'system');

    // Filter by search
    if (query) {
      const q = query.toLowerCase();
      apps = apps.filter(a => a.packageName.toLowerCase().includes(q));
    }

    if (apps.length === 0) {
      list.innerHTML = `<div class="empty-state"><p>没有找到匹配的应用</p></div>`;
      return;
    }

    let html = '';
    for (const app of apps) {
      const shortName = app.packageName.split('.').pop();
      html += `
        <div class="app-item">
          <input type="checkbox" class="app-select" data-pkg="${app.packageName}" style="flex-shrink:0;">
          <div class="app-icon">📱</div>
          <div class="app-info">
            <div class="name">
              ${app.packageName}
              <span class="badge ${app.type === 'system' ? 'badge-system' : 'badge-user'}">${app.type === 'system' ? '系统' : '用户'}</span>
            </div>
            <div class="package">${app.packageName}</div>
          </div>
          <div class="app-actions">
            <button class="btn btn-danger btn-small" onclick="if(confirm('确定卸载 ${app.packageName} 吗？')){API.uninstallApp('${serial}','${app.packageName}').then(r=>{if(r.success){showToast('已卸载','success');refreshApps()}else{showToast('卸载失败','error')}})}">卸载</button>
          </div>
        </div>
      `;
    }
    list.innerHTML = html;
  }

  // Initial load
  refreshApps();
}

router.register('apps', renderAppsPage);

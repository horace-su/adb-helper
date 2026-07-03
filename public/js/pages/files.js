/**
 * 文件管理页 - 匹配海报UI
 */
function renderFilesPage(container) {
  const serial = window.__selectedSerial;
  if (!serial) {
    container.innerHTML = `<div class="page-section"><div class="empty-state"><div class="empty-icon">📱</div><p>请先在连接页选择设备</p><button class="btn btn-primary" onclick="router.navigate('connect')" style="margin-top:12px;">前往连接</button></div></div>`;
    return;
  }

  let currentPath = '/sdcard';

  const html = `
    <div class="page-section">
      <h2>📁 文件管理</h2>
      <div class="subtitle">浏览、上传和管理设备文件</div>

      <div style="display:flex;gap:8px;margin-bottom:12px;">
        <button class="btn btn-secondary btn-small" onclick="goToParent()">⬆ 上级目录</button>
        <button class="btn btn-secondary btn-small" onclick="newFolder()">📂 新建文件夹</button>
        <button class="btn btn-secondary btn-small" onclick="newFile()">📄 新建文件</button>
        <input type="file" id="upload-file" style="display:none;" onchange="uploadFile(this)">
        <button class="btn btn-primary btn-small" onclick="document.getElementById('upload-file').click()">📤 上传本地文件</button>
        <button class="btn btn-secondary btn-small" onclick="loadFiles()">🔄 刷新</button>
      </div>

      <div style="font-size:13px;color:var(--text-secondary);margin-bottom:8px;font-family:'SF Mono',monospace;">
        <span id="current-path">/sdcard</span>
        <span id="file-count" style="margin-left:8px;"></span>
      </div>
    </div>

    <div class="page-section" id="file-list-section">
      <div id="file-list" class="loading">
        <div class="spinner"></div>
        <p>正在加载...</p>
      </div>
    </div>
  `;

  container.innerHTML = html;

  window.loadFiles = async () => {
    const list = document.getElementById('file-list');
    document.getElementById('current-path').textContent = currentPath;
    list.innerHTML = `<div class="loading"><div class="spinner"></div><p>正在加载...</p></div>`;

    const result = await API.listFiles(serial, currentPath);
    if (result.success) {
      document.getElementById('file-count').textContent = `· ${result.items.length} 项`;
      renderFileList(result.items);
    } else {
      list.innerHTML = `<div class="empty-state"><p>加载失败: ${result.error || '未知错误'}</p></div>`;
    }
  };

  window.goToParent = () => {
    const parts = currentPath.replace(/\/$/, '').split('/');
    parts.pop();
    currentPath = parts.join('/') || '/';
    loadFiles();
  };

  window.navigateToDir = (dir) => {
    currentPath = dir;
    loadFiles();
  };

  window.newFolder = async () => {
    const name = prompt('请输入文件夹名称:');
    if (!name) return;
    const path = `${currentPath}/${name}`.replace(/\/\//g, '/');
    const result = await API.mkdir(serial, path);
    if (result.success) {
      showToast('创建成功', 'success');
      loadFiles();
    } else {
      showToast('创建失败: ' + (result.error || ''), 'error');
    }
  };

  window.newFile = async () => {
    const name = prompt('请输入文件名:');
    if (!name) return;
    const path = `${currentPath}/${name}`.replace(/\/\//g, '/');
    const result = await API.touchFile(serial, path);
    if (result.success) {
      showToast('创建成功', 'success');
      loadFiles();
    } else {
      showToast('创建失败: ' + (result.error || ''), 'error');
    }
  };

  window.uploadFile = async (input) => {
    if (!input.files.length) return;
    const formData = new FormData();
    formData.append('serial', serial);
    formData.append('remotePath', currentPath);
    formData.append('file', input.files[0]);

    showToast('正在上传...', 'info');
    const result = await API.uploadFile(formData);
    if (result.success) {
      showToast('上传成功', 'success');
      loadFiles();
    } else {
      showToast('上传失败: ' + (result.error || ''), 'error');
    }
    input.value = '';
  };

  window.deleteFile = async (path, isDir) => {
    if (!confirm(`确定删除 ${path.split('/').pop()} 吗？`)) return;
    const result = await API.removeFile(serial, path, isDir);
    if (result.success) {
      showToast('已删除', 'success');
      loadFiles();
    } else {
      showToast('删除失败', 'error');
    }
  };

  function renderFileList(items) {
    const list = document.getElementById('file-list');
    if (items.length === 0) {
      list.innerHTML = `<div class="empty-state"><div class="empty-icon">📂</div><p>空目录</p></div>`;
      return;
    }

    // Sort: directories first, then files
    items.sort((a, b) => {
      if (a.isDir && !b.isDir) return -1;
      if (!a.isDir && b.isDir) return 1;
      return a.name.localeCompare(b.name);
    });

    let html = '';
    for (const item of items) {
      const icon = item.isDir ? '📁' : getFileIcon(item.name);
      const size = item.isDir ? '-' : formatSize(item.size);
      html += `
        <div class="file-item" ${item.isDir ? `onclick="navigateToDir('${item.path}')"` : ''}>
          <div class="file-icon">${icon}</div>
          <div class="file-info">
            <div class="fname">${item.name}</div>
            <div class="fmeta">${item.date}${item.isDir ? ' · 目录' : ''}</div>
          </div>
          <div class="file-size">${size}</div>
          <button class="btn btn-danger btn-small" onclick="event.stopPropagation();deleteFile('${item.path}', ${item.isDir})" style="padding:2px 8px;font-size:11px;">✕</button>
        </div>
      `;
    }
    list.innerHTML = html;
  }

  function getFileIcon(name) {
    const ext = name.split('.').pop().toLowerCase();
    const icons = {
      apk: '📦', mp3: '🎵', mp4: '🎬', jpg: '🖼', jpeg: '🖼',
      png: '🖼', gif: '🖼', pdf: '📄', txt: '📝', zip: '🗜',
      rar: '🗜', tar: '🗜', gz: '🗜', db: '🗄', xml: '📋',
      json: '📋', html: '🌐', js: '📜', py: '🐍',
    };
    return icons[ext] || '📄';
  }

  function formatSize(size) {
    if (!size || size === '-' || isNaN(size)) return '-';
    const n = parseInt(size);
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / (1024 * 1024)).toFixed(1) + ' MB';
  }

  loadFiles();
}

router.register('files', renderFilesPage);

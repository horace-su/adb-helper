/**
 * 终端页 - 命令执行
 * 匹配海报UI：命令输入 + 历史 + 预设命令 + 输出区
 */
function renderTerminalPage(container) {
  const serial = window.__selectedSerial;
  if (!serial) {
    container.innerHTML = `<div class="page-section"><div class="empty-state"><div class="empty-icon">📱</div><p>请先在连接页选择设备</p><button class="btn btn-primary" onclick="router.navigate('connect')" style="margin-top:12px;">前往连接</button></div></div>`;
    return;
  }

  let history = [];
  let historyIndex = -1;

  const html = `
    <div class="page-section">
      <h2>💻 终端</h2>
      <div class="subtitle">长命令更好写，常用操作更集中</div>

      <div class="terminal-input-row">
        <input type="text" id="cmd-input" placeholder="输入 ADB shell 命令..." 
               onkeydown="if(event.key==='Enter')execCmd(); if(event.key==='ArrowUp'){event.preventDefault();historyUp()} if(event.key==='ArrowDown'){event.preventDefault();historyDown()}">
        <button class="btn btn-primary" onclick="execCmd()">▶</button>
      </div>

      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">
        <button class="btn btn-secondary btn-small" onclick="historyUp()">↑ 上一条</button>
        <button class="btn btn-secondary btn-small" onclick="historyDown()">↓ 下一条</button>
        <button class="btn btn-secondary btn-small" onclick="clearOutput()">🗑️ 清屏</button>
      </div>

      <div style="display:flex;gap:4px;flex-wrap:wrap;margin:8px 0;" id="preset-commands">
        <span style="font-size:12px;color:var(--text-secondary);width:100%;margin-bottom:4px;">快捷命令:</span>
      </div>

      <div class="terminal-output" id="terminal-output">
        <span style="color:var(--text-secondary);">$ 输入命令开始</span>
      </div>
    </div>
  `;

  container.innerHTML = html;

  window.execCmd = async () => {
    const input = document.getElementById('cmd-input');
    const cmd = input.value.trim();
    if (!cmd) return;

    const output = document.getElementById('terminal-output');
    output.innerHTML += `\n<span style="color:#c4b5fd;">$ ${escapeHtml(cmd)}</span>\n`;

    history.push(cmd);
    historyIndex = history.length;
    input.value = '';

    const result = await API.execCommand(serial, cmd);
    if (result.success) {
      output.innerHTML += escapeHtml(result.output || '') + '\n';
    } else {
      output.innerHTML += `<span style="color:#f87171;">Error: ${escapeHtml(result.error || '命令执行失败')}</span>\n`;
    }

    output.scrollTop = output.scrollHeight;
  };

  window.historyUp = () => {
    if (history.length === 0) return;
    historyIndex = Math.max(0, historyIndex - 1);
    document.getElementById('cmd-input').value = history[historyIndex];
  };

  window.historyDown = () => {
    if (history.length === 0) return;
    historyIndex = Math.min(history.length, historyIndex + 1);
    document.getElementById('cmd-input').value = historyIndex < history.length ? history[historyIndex] : '';
  };

  window.clearOutput = () => {
    document.getElementById('terminal-output').innerHTML = '<span style="color:var(--text-secondary);">$ 输出已清空</span>';
  };

  // Load presets
  API.getPresets().then(result => {
    if (result.success) {
      const container = document.getElementById('preset-commands');
      for (const preset of result.commands) {
        const btn = document.createElement('button');
        btn.className = 'btn btn-secondary btn-small';
        btn.textContent = preset.cmd;
        btn.title = preset.desc;
        btn.onclick = () => {
          document.getElementById('cmd-input').value = preset.cmd;
          execCmd();
        };
        container.appendChild(btn);
      }
    }
  });

  function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
}

router.register('terminal', renderTerminalPage);

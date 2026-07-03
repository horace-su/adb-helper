/**
 * WebSocket 通信层
 * 处理终端流式输出、屏幕镜像等实时通信
 * 使用 ya-webadb (@yume-chan/adb) 进行 ADB 连接
 */
const { spawn } = require('child_process');

function setupWebSocket(wss) {
  wss.on('connection', (ws, req) => {
    console.log('WebSocket client connected');
    let shellProcess = null;
    let screenshotInterval = null;

    ws.on('message', async (data) => {
      try {
        const msg = JSON.parse(data);
        const { type, serial, command, params } = msg;

        switch (type) {
          case 'shell:start':
            if (shellProcess) shellProcess.kill();
            
            // Use adb shell via child_process (ya-webadb doesn't support stdin pty easily)
            shellProcess = spawn('adb', ['-s', serial, 'shell']);

            shellProcess.stdout.on('data', (chunk) => {
              if (ws.readyState === 1) {
                ws.send(JSON.stringify({ type: 'shell:output', data: chunk.toString() }));
              }
            });

            shellProcess.stderr.on('data', (chunk) => {
              if (ws.readyState === 1) {
                ws.send(JSON.stringify({ type: 'shell:error', data: chunk.toString() }));
              }
            });

            shellProcess.on('exit', (code) => {
              if (ws.readyState === 1) {
                ws.send(JSON.stringify({ type: 'shell:exit', code }));
              }
              shellProcess = null;
            });

            ws.send(JSON.stringify({ type: 'shell:started' }));
            break;

          case 'shell:input':
            if (shellProcess) {
              shellProcess.stdin.write(command + '\n');
            }
            break;

          case 'shell:stop':
            if (shellProcess) { shellProcess.kill(); shellProcess = null; }
            break;

          case 'screen:start':
            if (screenshotInterval) clearInterval(screenshotInterval);

            const fps = params?.fps || 5;
            screenshotInterval = setInterval(async () => {
              if (ws.readyState !== 1) {
                clearInterval(screenshotInterval);
                screenshotInterval = null;
                return;
              }
              try {
                const { execSync } = require('child_process');
                const imgBuffer = execSync(`adb -s ${serial} exec-out screencap -p`, {
                  encoding: 'base64',
                  timeout: 10000,
                });
                if (ws.readyState === 1) {
                  ws.send(JSON.stringify({
                    type: 'screen:frame',
                    data: 'data:image/png;base64,' + imgBuffer,
                    timestamp: Date.now(),
                  }));
                }
              } catch (e) {
                // Skip frame errors silently
              }
            }, 1000 / fps);

            ws.send(JSON.stringify({ type: 'screen:started', fps }));
            break;

          case 'screen:stop':
            if (screenshotInterval) { clearInterval(screenshotInterval); screenshotInterval = null; }
            break;

          case 'ping':
            ws.send(JSON.stringify({ type: 'pong' }));
            break;

          default:
            ws.send(JSON.stringify({ type: 'error', message: `Unknown: ${type}` }));
        }
      } catch (e) {
        ws.send(JSON.stringify({ type: 'error', message: e.message }));
      }
    });

    ws.on('close', () => {
      console.log('WebSocket client disconnected');
      if (shellProcess) { shellProcess.kill(); shellProcess = null; }
      if (screenshotInterval) { clearInterval(screenshotInterval); screenshotInterval = null; }
    });

    ws.on('error', (err) => {
      console.error('WebSocket error:', err.message);
    });
  });
}

module.exports = { setupWebSocket };

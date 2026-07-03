/**
 * 终端命令 API
 */
const express = require('express');
const router = express.Router();
const adb = require('../adb');

// 执行 shell 命令
router.post('/exec', async (req, res) => {
  const { serial, command } = req.body;
  if (!serial || !command) {
    return res.status(400).json({ success: false, error: '缺少 serial 或 command 参数' });
  }
  const result = await adb.shell(serial, command);
  res.json(result);
});

// 获取常用命令列表 (供前端预设)
router.get('/presets', (req, res) => {
  res.json({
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
      { cmd: 'netstat -an', desc: '网络连接' },
      { cmd: 'dumpsys battery', desc: '电池信息' },
      { cmd: 'logcat -d -t 100', desc: 'Logcat 最近100条' },
      { cmd: 'settings list global', desc: '全局设置' },
      { cmd: 'pm list packages -3', desc: '用户应用列表' },
    ],
  });
});

module.exports = router;

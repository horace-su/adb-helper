/**
 * 设备信息 API
 */
const express = require('express');
const router = express.Router();
const adb = require('../adb');

// 获取完整设备信息
router.get('/info', async (req, res) => {
  const { serial } = req.query;
  if (!serial) {
    return res.status(400).json({ success: false, error: '缺少 serial 参数' });
  }
  const info = await adb.getDeviceInfo(serial);
  res.json({ success: true, ...info });
});

// 获取设备性能状态（CPU/内存）
router.get('/performance', async (req, res) => {
  const { serial } = req.query;
  if (!serial) {
    return res.status(400).json({ success: false, error: '缺少 serial 参数' });
  }

  // 内存
  const memResult = await adb.shell(serial, 'free -h');
  const cpuResult = await adb.shell(serial, "top -n 1 -b | head -5");

  let memory = {};
  if (memResult.success) {
    const lines = memResult.output.split('\n');
    const memLine = lines.find(l => l.startsWith('Mem:'));
    if (memLine) {
      const parts = memLine.split(/\s+/);
      memory = {
        total: parts[1] || 'N/A',
        used: parts[2] || 'N/A',
        free: parts[3] || 'N/A',
      };
    }
  }

  res.json({
    success: true,
    memory,
    cpu: cpuResult.success ? cpuResult.output : 'N/A',
  });
});

module.exports = router;

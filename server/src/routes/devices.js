/**
 * 设备连接管理 API
 */
const express = require('express');
const router = express.Router();
const adb = require('../adb');

// 获取设备列表
router.get('/list', async (req, res) => {
  const result = await adb.listDevices();
  if (result.success) {
    res.json({ success: true, devices: result.devices });
  } else {
    res.status(500).json({ success: false, error: result.error });
  }
});

// 连接无线 ADB 设备
router.post('/connect', async (req, res) => {
  const { host, port } = req.body;
  if (!host) {
    return res.status(400).json({ success: false, error: '缺少 host 参数' });
  }
  const result = await adb.connect(host, port || 5555);
  res.json(result);
});

// 断开设备
router.post('/disconnect', async (req, res) => {
  const { serial } = req.body;
  if (!serial) {
    return res.status(400).json({ success: false, error: '缺少 serial 参数' });
  }
  const result = await adb.disconnect(serial);
  res.json(result);
});

// 无线配对
router.post('/pair', async (req, res) => {
  const { host, port, code } = req.body;
  if (!host || !code) {
    return res.status(400).json({ success: false, error: '缺少 host 或 code 参数' });
  }
  const result = await adb.pair(host, port || 5555, code);
  res.json(result);
});

// 获取设备详情
router.get('/info', async (req, res) => {
  const { serial } = req.query;
  if (!serial) {
    return res.status(400).json({ success: false, error: '缺少 serial 参数' });
  }
  const info = await adb.getDeviceInfo(serial);
  res.json({ success: true, ...info });
});

// ADB 版本
router.get('/version', async (req, res) => {
  const result = await adb.getVersion();
  res.json(result);
});

// 刷新设备列表
router.post('/refresh', async (req, res) => {
  const result = await adb.listDevices();
  res.json(result);
});

module.exports = router;

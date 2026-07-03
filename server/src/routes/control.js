/**
 * 设备控制 API (按键、触控、截图等)
 */
const express = require('express');
const router = express.Router();
const adb = require('../adb');

// 按键事件
router.post('/keyevent', async (req, res) => {
  const { serial, keycode } = req.body;
  if (!serial || keycode === undefined) {
    return res.status(400).json({ success: false, error: '缺少 serial 或 keycode 参数' });
  }
  const result = await adb.keyEvent(serial, keycode);
  res.json(result);
});

// 点击
router.post('/tap', async (req, res) => {
  const { serial, x, y } = req.body;
  if (!serial || x === undefined || y === undefined) {
    return res.status(400).json({ success: false, error: '缺少 serial, x, y 参数' });
  }
  const result = await adb.tap(serial, x, y);
  res.json(result);
});

// 滑动
router.post('/swipe', async (req, res) => {
  const { serial, x1, y1, x2, y2, duration } = req.body;
  if (!serial || x1 === undefined) {
    return res.status(400).json({ success: false, error: '缺少参数' });
  }
  const result = await adb.swipe(serial, x1, y1, x2, y2, duration || 300);
  res.json(result);
});

// 输入文本
router.post('/input-text', async (req, res) => {
  const { serial, text } = req.body;
  if (!serial || text === undefined) {
    return res.status(400).json({ success: false, error: '缺少 serial 或 text 参数' });
  }
  const result = await adb.inputText(serial, text);
  res.json(result);
});

// 截屏
router.get('/screenshot', async (req, res) => {
  const { serial } = req.query;
  if (!serial) {
    return res.status(400).json({ success: false, error: '缺少 serial 参数' });
  }
  const result = await adb.screenshot(serial);
  if (result.success) {
    const imgBuffer = Buffer.from(result.data, 'base64');
    res.set('Content-Type', 'image/png');
    res.send(imgBuffer);
  } else {
    res.status(500).json(result);
  }
});

// 获取屏幕尺寸
router.get('/screensize', async (req, res) => {
  const { serial } = req.query;
  if (!serial) {
    return res.status(400).json({ success: false, error: '缺少 serial 参数' });
  }
  const result = await adb.getScreenSize(serial);
  res.json(result);
});

// 快捷控制
router.post('/control', async (req, res) => {
  const { serial, action } = req.body;
  if (!serial || !action) {
    return res.status(400).json({ success: false, error: '缺少 serial 或 action 参数' });
  }

  const keyMap = {
    'home': 3,
    'back': 4,
    'recent': 187,
    'power': 26,
    'volume_up': 24,
    'volume_down': 25,
    'menu': 82,
    'camera': 27,
    'screen_on': 224,
    'screen_off': 223,
    'rotate': 274,
    'enter': 66,
    'delete': 67,
    'tab': 61,
    'escape': 111,
  };

  const keycode = keyMap[action];
  if (keycode === undefined) {
    return res.status(400).json({ success: false, error: `未知操作: ${action}` });
  }

  const result = await adb.keyEvent(serial, keycode);
  res.json(result);
});

module.exports = router;

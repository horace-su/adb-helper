/**
 * 应用管理 API
 */
const express = require('express');
const router = express.Router();
const path = require('path');
const multer = require('multer');
const adb = require('../adb');

// 配置文件上传 (APK)
const upload = multer({
  dest: path.join(__dirname, '../../../uploads'),
  limits: { fileSize: 500 * 1024 * 1024 }, // 500MB limit
  fileFilter: (req, file, cb) => {
    if (file.originalname.endsWith('.apk') || file.mimetype === 'application/vnd.android.package-archive') {
      cb(null, true);
    } else {
      cb(new Error('只支持 APK 文件'));
    }
  },
});

// 获取应用列表
router.get('/list', async (req, res) => {
  const { serial, type } = req.query;
  if (!serial) {
    return res.status(400).json({ success: false, error: '缺少 serial 参数' });
  }
  const result = await adb.listApps(serial, type || 'all');
  res.json(result);
});

// 获取应用详情
router.get('/info', async (req, res) => {
  const { serial, packageName } = req.query;
  if (!serial || !packageName) {
    return res.status(400).json({ success: false, error: '缺少 serial 或 packageName 参数' });
  }
  const result = await adb.getAppInfo(serial, packageName);
  res.json(result);
});

// 安装 APK (上传方式)
router.post('/install', upload.single('apk'), async (req, res) => {
  const { serial } = req.body;
  if (!serial || !req.file) {
    return res.status(400).json({ success: false, error: '缺少 serial 或 APK 文件' });
  }
  const apkPath = req.file.path;
  const result = await adb.installApk(serial, apkPath, { replace: true });
  res.json(result);
});

// 卸载应用
router.post('/uninstall', async (req, res) => {
  const { serial, packageName, keepData } = req.body;
  if (!serial || !packageName) {
    return res.status(400).json({ success: false, error: '缺少 serial 或 packageName 参数' });
  }
  const result = await adb.uninstallApp(serial, packageName, keepData);
  res.json(result);
});

// 搜索应用
router.get('/search', async (req, res) => {
  const { serial, query, type } = req.query;
  if (!serial || !query) {
    return res.status(400).json({ success: false, error: '缺少 serial 或 query 参数' });
  }
  const result = await adb.listApps(serial, type || 'all');
  if (result.success) {
    const q = query.toLowerCase();
    const filtered = result.packages.filter(p =>
      p.packageName.toLowerCase().includes(q)
    );
    res.json({ success: true, packages: filtered, total: filtered.length });
  } else {
    res.status(500).json(result);
  }
});

module.exports = router;

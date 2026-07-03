/**
 * 文件管理 API
 */
const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const adb = require('../adb');

const upload = multer({
  dest: path.join(__dirname, '../../../uploads'),
  limits: { fileSize: 500 * 1024 * 1024 },
});

// 获取文件列表
router.get('/list', async (req, res) => {
  const { serial, path: remotePath } = req.query;
  if (!serial) {
    return res.status(400).json({ success: false, error: '缺少 serial 参数' });
  }
  const result = await adb.listFiles(serial, remotePath || '/sdcard');
  res.json(result);
});

// 上传文件
router.post('/upload', upload.single('file'), async (req, res) => {
  const { serial, remotePath } = req.body;
  if (!serial || !req.file) {
    return res.status(400).json({ success: false, error: '缺少 serial 或文件' });
  }
  const dest = remotePath ? `${remotePath}/${req.file.originalname}` : `/sdcard/${req.file.originalname}`;
  const result = await adb.pushFile(serial, req.file.path, dest);
  res.json(result);
});

// 下载文件
router.get('/download', async (req, res) => {
  const { serial, remotePath } = req.query;
  if (!serial || !remotePath) {
    return res.status(400).json({ success: false, error: '缺少 serial 或 remotePath 参数' });
  }
  const localPath = path.join(__dirname, '../../../downloads', `${serial}_${Date.now()}_${path.basename(remotePath)}`);
  const result = await adb.pullFile(serial, remotePath, localPath);
  if (result.success) {
    res.download(localPath, path.basename(remotePath), (err) => {
      // Clean up after download
      fs.unlink(localPath, () => {});
    });
  } else {
    res.status(500).json(result);
  }
});

// 创建文件夹
router.post('/mkdir', async (req, res) => {
  const { serial, path: remotePath } = req.body;
  if (!serial || !remotePath) {
    return res.status(400).json({ success: false, error: '缺少 serial 或 path 参数' });
  }
  const result = await adb.mkdir(serial, remotePath);
  res.json(result);
});

// 创建文件
router.post('/touch', async (req, res) => {
  const { serial, path: remotePath } = req.body;
  if (!serial || !remotePath) {
    return res.status(400).json({ success: false, error: '缺少 serial 或 path 参数' });
  }
  const result = await adb.touchFile(serial, remotePath);
  res.json(result);
});

// 删除文件/文件夹
router.post('/remove', async (req, res) => {
  const { serial, path: remotePath, recursive } = req.body;
  if (!serial || !remotePath) {
    return res.status(400).json({ success: false, error: '缺少 serial 或 path 参数' });
  }
  const result = await adb.remove(serial, remotePath, recursive);
  res.json(result);
});

module.exports = router;

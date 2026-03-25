'use strict';

const { Router } = require('express');
const multer = require('multer');
const {
  listFiles,
  uploadFile,
  downloadFile,
  deleteFile
} = require('../controllers/filesController');

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });

/** GET /api/files/:sessionId — list files in a session */
router.get('/:sessionId', listFiles);

/** POST /api/files/:sessionId — upload a file into a session */
router.post('/:sessionId', upload.single('file'), uploadFile);

/** GET /api/files/:sessionId/:filename — download a file from a session */
router.get('/:sessionId/:filename', downloadFile);

/** DELETE /api/files/:sessionId/:filename — delete a file from a session */
router.delete('/:sessionId/:filename', deleteFile);

module.exports = router;

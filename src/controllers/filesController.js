'use strict';

const azureService = require('../services/azureService');
const logger = require('../utils/logger');

async function listFiles(req, res) {
  const { sessionId } = req.params;
  const files = await azureService.listBlobs(sessionId);
  res.json({ sessionId, files });
}

async function uploadFile(req, res) {
  const { sessionId } = req.params;
  if (!req.file) return res.status(400).json({ error: 'No file provided' });

  const blobName = `${sessionId}/workspace/${req.file.originalname}`;
  await azureService.uploadBuffer(blobName, req.file.buffer, req.file.mimetype);
  logger.info(`Uploaded ${req.file.originalname} to session ${sessionId}`);
  res.status(201).json({ message: 'File uploaded', filename: req.file.originalname, sessionId });
}

async function downloadFile(req, res) {
  const { sessionId, filename } = req.params;
  const blobName = `${sessionId}/workspace/${filename}`;
  const buffer = await azureService.downloadBuffer(blobName);
  if (!buffer) return res.status(404).json({ error: 'File not found' });
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(buffer);
}

async function deleteFile(req, res) {
  const { sessionId, filename } = req.params;
  const blobName = `${sessionId}/workspace/${filename}`;
  await azureService.deleteBlob(blobName);
  res.json({ message: 'File deleted', filename, sessionId });
}

module.exports = { listFiles, uploadFile, downloadFile, deleteFile };

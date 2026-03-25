'use strict';

const azureService = require('./azureService');
const logger = require('../utils/logger');

const SESSION_META_PREFIX = 'meta';

function metaKey(sessionId) {
  return `${SESSION_META_PREFIX}/${sessionId}.json`;
}

async function upsertSession(sessionId, data) {
  let existing = {};
  try {
    const buf = await azureService.downloadBuffer(metaKey(sessionId));
    if (buf) existing = JSON.parse(buf.toString('utf8'));
  } catch {}

  const updated = {
    ...existing,
    sessionId,
    ...data,
    updatedAt: new Date().toISOString()
  };

  await azureService.uploadBuffer(
    metaKey(sessionId),
    Buffer.from(JSON.stringify(updated)),
    'application/json'
  );

  return updated;
}

async function getSession(sessionId) {
  const buf = await azureService.downloadBuffer(metaKey(sessionId));
  if (!buf) return null;
  return JSON.parse(buf.toString('utf8'));
}

async function listSessions() {
  const sessions = [];
  const blobs = await azureService.listBlobs(SESSION_META_PREFIX);
  for (const blob of blobs) {
    try {
      const buf = await azureService.downloadBuffer(`${SESSION_META_PREFIX}/workspace/${blob.name}`);
      // Re-fetch properly by listing meta prefix
    } catch {}
  }

  // Proper listing via raw Azure prefix
  const { BlobServiceClient } = require('@azure/storage-blob');
  const connStr = process.env.AZURE_STORAGE_CONNECTION_STRING;
  if (!connStr) return [];
  const blobSvc = BlobServiceClient.fromConnectionString(connStr);
  const cc = blobSvc.getContainerClient(process.env.AZURE_CONTAINER_NAME || 'docker-exec-sessions');
  for await (const blob of cc.listBlobsFlat({ prefix: `${SESSION_META_PREFIX}/` })) {
    const buf = await cc.getBlockBlobClient(blob.name).downloadToBuffer();
    sessions.push(JSON.parse(buf.toString('utf8')));
  }
  return sessions;
}

async function deleteSession(sessionId) {
  await azureService.deleteBlob(metaKey(sessionId));
  logger.info(`Session meta deleted: ${sessionId}`);
}

module.exports = { upsertSession, getSession, listSessions, deleteSession };

'use strict';

const { BlobServiceClient } = require('@azure/storage-blob');
const logger = require('../utils/logger');

let containerClient;

function getContainerClient() {
  if (!containerClient) {
    const connStr = process.env.AZURE_STORAGE_CONNECTION_STRING;
    if (!connStr) throw new Error('AZURE_STORAGE_CONNECTION_STRING is not set');
    const blobServiceClient = BlobServiceClient.fromConnectionString(connStr);
    const containerName = process.env.AZURE_CONTAINER_NAME || 'docker-exec-sessions';
    containerClient = blobServiceClient.getContainerClient(containerName);
  }
  return containerClient;
}

async function initAzureContainer() {
  const client = getContainerClient();
  await client.createIfNotExists({ access: 'private' });
  logger.info(`Azure container ready: ${client.containerName}`);
}

/**
 * Upload a single buffer as a blob.
 */
async function uploadBuffer(blobName, buffer, contentType = 'application/octet-stream') {
  const client = getContainerClient();
  const blockBlob = client.getBlockBlobClient(blobName);
  await blockBlob.uploadData(buffer, {
    blobHTTPHeaders: { blobContentType: contentType }
  });
  logger.debug(`Uploaded blob: ${blobName}`);
}

/**
 * Download a blob as a buffer. Returns null if not found.
 */
async function downloadBuffer(blobName) {
  const client = getContainerClient();
  const blockBlob = client.getBlockBlobClient(blobName);
  try {
    const response = await blockBlob.downloadToBuffer();
    return response;
  } catch (e) {
    if (e.statusCode === 404) return null;
    throw e;
  }
}

/**
 * Delete a single blob.
 */
async function deleteBlob(blobName) {
  const client = getContainerClient();
  const blockBlob = client.getBlockBlobClient(blobName);
  await blockBlob.deleteIfExists();
  logger.debug(`Deleted blob: ${blobName}`);
}

/**
 * List all blobs with a given prefix.
 */
async function listBlobs(prefix) {
  const client = getContainerClient();
  const files = [];
  for await (const blob of client.listBlobsFlat({ prefix: `${prefix}/` })) {
    files.push({
      name: blob.name.replace(`${prefix}/workspace/`, ''),
      size: blob.properties.contentLength,
      lastModified: blob.properties.lastModified
    });
  }
  return files;
}

/**
 * Upload all workspace files for a session.
 * files: Array<{ name: string, content: Buffer }>
 */
async function uploadWorkspace(sessionId, files) {
  for (const file of files) {
    const blobName = `${sessionId}/workspace/${file.name}`;
    await uploadBuffer(blobName, file.content);
  }
  // Update session index blob
  const index = files.map((f) => f.name);
  await uploadBuffer(
    `${sessionId}/index.json`,
    Buffer.from(JSON.stringify({ files: index, updatedAt: new Date().toISOString() }))
  );
}

/**
 * Download all workspace files for a session.
 * Returns Array<{ name: string, content: Buffer }>
 */
async function downloadWorkspace(sessionId) {
  const indexBlob = await downloadBuffer(`${sessionId}/index.json`);
  if (!indexBlob) return [];

  const { files: fileNames } = JSON.parse(indexBlob.toString('utf8'));
  const result = [];
  for (const name of fileNames) {
    const content = await downloadBuffer(`${sessionId}/workspace/${name}`);
    if (content) result.push({ name, content });
  }
  return result;
}

/**
 * Delete all blobs under a session prefix.
 */
async function deleteWorkspace(sessionId) {
  const client = getContainerClient();
  for await (const blob of client.listBlobsFlat({ prefix: `${sessionId}/` })) {
    await client.getBlockBlobClient(blob.name).deleteIfExists();
  }
  logger.info(`Workspace deleted for session: ${sessionId}`);
}

module.exports = {
  initAzureContainer,
  uploadBuffer,
  downloadBuffer,
  deleteBlob,
  listBlobs,
  uploadWorkspace,
  downloadWorkspace,
  deleteWorkspace
};

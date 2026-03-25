'use strict';

const { v4: uuidv4 } = require('uuid');
const sessionService = require('../services/sessionService');
const azureService = require('../services/azureService');
const logger = require('../utils/logger');

async function createSession(req, res) {
  const sessionId = uuidv4();
  const meta = await sessionService.upsertSession(sessionId, {
    createdAt: new Date().toISOString(),
    language: req.body.language || null
  });
  res.status(201).json({ sessionId, ...meta });
}

async function getSession(req, res) {
  const { sessionId } = req.params;
  const meta = await sessionService.getSession(sessionId);
  if (!meta) return res.status(404).json({ error: 'Session not found' });
  res.json(meta);
}

async function listSessions(_req, res) {
  const sessions = await sessionService.listSessions();
  res.json({ sessions });
}

async function deleteSession(req, res) {
  const { sessionId } = req.params;
  await azureService.deleteWorkspace(sessionId);
  await sessionService.deleteSession(sessionId);
  logger.info(`Session ${sessionId} deleted`);
  res.json({ message: 'Session deleted', sessionId });
}

module.exports = { createSession, getSession, listSessions, deleteSession };

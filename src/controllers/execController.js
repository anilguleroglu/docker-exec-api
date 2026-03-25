'use strict';

const { v4: uuidv4 } = require('uuid');
const dockerService = require('../services/dockerService');
const azureService = require('../services/azureService');
const sessionService = require('../services/sessionService');
const logger = require('../utils/logger');

/**
 * POST /api/exec
 * Runs code in an isolated Docker container.
 * If sessionId is provided, workspace files are restored from Azure Blob Storage before execution
 * and persisted back afterward.
 */
async function executeCode(req, res) {
  const { sessionId: incomingSessionId, language, code } = req.body;
  const sessionId = incomingSessionId || uuidv4();
  const isNewSession = !incomingSessionId;

  logger.info(`Exec request — session: ${sessionId}, language: ${language}`);

  let containerId = null;

  try {
    // 1. Restore workspace from Azure if session already exists
    const workspaceFiles = isNewSession
      ? []
      : await azureService.downloadWorkspace(sessionId);

    // 2. Spin up a container and inject workspace files
    containerId = await dockerService.createContainer(language);
    await dockerService.injectFiles(containerId, workspaceFiles);

    // 3. Execute the code
    const { stdout, stderr, exitCode } = await dockerService.execute(containerId, language, code);

    // 4. Persist workspace back to Azure
    const outputFiles = await dockerService.extractWorkspace(containerId);
    await azureService.uploadWorkspace(sessionId, outputFiles);

    // 5. Update session metadata
    const sessionMeta = await sessionService.upsertSession(sessionId, {
      language,
      lastRunAt: new Date().toISOString(),
      isNew: isNewSession
    });

    res.json({
      sessionId,
      stdout,
      stderr,
      exitCode,
      session: sessionMeta
    });
  } catch (err) {
    logger.error('Exec error:', err);
    res.status(500).json({ error: err.message });
  } finally {
    // 6. Always shut down the container
    if (containerId) {
      await dockerService.removeContainer(containerId).catch((e) =>
        logger.warn(`Failed to remove container ${containerId}: ${e.message}`)
      );
    }
  }
}

module.exports = { executeCode };

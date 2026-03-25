'use strict';

const { Router } = require('express');
const {
  createSession,
  getSession,
  listSessions,
  deleteSession
} = require('../controllers/sessionController');

const router = Router();

/** POST /api/sessions — create a new session */
router.post('/', createSession);

/** GET /api/sessions — list all sessions */
router.get('/', listSessions);

/** GET /api/sessions/:sessionId — get session metadata */
router.get('/:sessionId', getSession);

/** DELETE /api/sessions/:sessionId — delete a session and its blob data */
router.delete('/:sessionId', deleteSession);

module.exports = router;

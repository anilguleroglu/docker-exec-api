'use strict';

const { Router } = require('express');
const { executeCode } = require('../controllers/execController');
const { validateExecRequest } = require('../middleware/validate');

const router = Router();

/**
 * POST /api/exec
 * Body: { sessionId?, language: 'js'|'python'|'terminal', code: string }
 * Spins up (or reuses) a Docker container, runs the code, shuts down after.
 */
router.post('/', validateExecRequest, executeCode);

module.exports = router;

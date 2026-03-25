'use strict';

const { Router } = require('express');
const execRouter = require('./exec');
const sessionRouter = require('./session');
const filesRouter = require('./files');

const router = Router();

router.use('/exec', execRouter);
router.use('/sessions', sessionRouter);
router.use('/files', filesRouter);

module.exports = router;

'use strict';

require('dotenv').config();

const express = require('express');
const { json, urlencoded } = require('express');
const routes = require('./routes');
const logger = require('./utils/logger');
const { initAzureContainer } = require('./services/azureService');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(json({ limit: '10mb' }));
app.use(urlencoded({ extended: true }));

// Request logging middleware
app.use((req, _res, next) => {
  logger.info(`${req.method} ${req.url}`);
  next();
});

// Routes
app.use('/api', routes);

// Health check
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Global error handler
app.use((err, _req, res, _next) => {
  logger.error('Unhandled error:', err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

async function start() {
  try {
    await initAzureContainer();
    logger.info('Azure Blob Storage container ready');

    app.listen(PORT, () => {
      logger.info(`Docker Exec API running on port ${PORT}`);
    });
  } catch (err) {
    logger.error('Failed to start server:', err);
    process.exit(1);
  }
}

start();

module.exports = app;

'use strict';

const Docker = require('dockerode');
const { Readable } = require('stream');
const logger = require('../utils/logger');

const docker = new Docker();

const IMAGE_MAP = {
  js: process.env.DOCKER_IMAGE_JS || 'node:20-alpine',
  javascript: process.env.DOCKER_IMAGE_JS || 'node:20-alpine',
  python: process.env.DOCKER_IMAGE_PYTHON || 'python:3.11-alpine',
  terminal: process.env.DOCKER_IMAGE_TERMINAL || 'alpine:latest'
};

const TIMEOUT_MS = parseInt(process.env.DOCKER_EXEC_TIMEOUT_MS || '30000', 10);
const WORKSPACE_DIR = '/workspace';

/**
 * Pull an image if not already present.
 */
async function ensureImage(image) {
  try {
    await docker.getImage(image).inspect();
  } catch {
    logger.info(`Pulling Docker image: ${image}`);
    await new Promise((resolve, reject) => {
      docker.pull(image, (err, stream) => {
        if (err) return reject(err);
        docker.modem.followProgress(stream, (pullErr) =>
          pullErr ? reject(pullErr) : resolve()
        );
      });
    });
  }
}

/**
 * Create and start a Docker container with resource limits.
 */
async function createContainer(language) {
  const image = IMAGE_MAP[language.toLowerCase()];
  if (!image) throw new Error(`Unsupported language: ${language}`);

  await ensureImage(image);

  const container = await docker.createContainer({
    Image: image,
    Cmd: ['sh', '-c', 'sleep 3600'],
    WorkingDir: WORKSPACE_DIR,
    NetworkDisabled: true,
    HostConfig: {
      Memory: parseMemory(process.env.DOCKER_MEMORY_LIMIT || '256m'),
      CpuQuota: parseInt(process.env.DOCKER_CPU_QUOTA || '50000', 10),
      CpuPeriod: 100000,
      AutoRemove: false,
      ReadonlyRootfs: false,
      Binds: []
    }
  });

  await container.start();
  logger.info(`Container started: ${container.id.substring(0, 12)}`);

  // Ensure workspace directory exists
  await execInContainer(container, ['mkdir', '-p', WORKSPACE_DIR]);

  return container.id;
}

/**
 * Inject workspace files into a running container.
 */
async function injectFiles(containerId, files) {
  if (!files || files.length === 0) return;

  const container = docker.getContainer(containerId);

  for (const file of files) {
    // Write via shell heredoc approach using exec
    const encoded = Buffer.from(file.content).toString('base64');
    await execInContainer(container, [
      'sh', '-c',
      `echo '${encoded}' | base64 -d > ${WORKSPACE_DIR}/${file.name}`
    ]);
  }

  logger.info(`Injected ${files.length} file(s) into container ${containerId.substring(0, 12)}`);
}

/**
 * Execute code inside the container and return stdout/stderr.
 */
async function execute(containerId, language, code) {
  const container = docker.getContainer(containerId);
  const lang = language.toLowerCase();

  let cmd;
  if (lang === 'js' || lang === 'javascript') {
    const encoded = Buffer.from(code).toString('base64');
    cmd = ['sh', '-c', `echo '${encoded}' | base64 -d > /tmp/_exec.js && node /tmp/_exec.js`];
  } else if (lang === 'python') {
    const encoded = Buffer.from(code).toString('base64');
    cmd = ['sh', '-c', `echo '${encoded}' | base64 -d > /tmp/_exec.py && python3 /tmp/_exec.py`];
  } else if (lang === 'terminal') {
    cmd = ['sh', '-c', code];
  } else {
    throw new Error(`Unsupported language: ${language}`);
  }

  return withTimeout(execInContainer(container, cmd, true), TIMEOUT_MS);
}

/**
 * Extract workspace files from a container to persist to Azure.
 */
async function extractWorkspace(containerId) {
  const container = docker.getContainer(containerId);

  // List files in workspace
  const { stdout } = await execInContainer(container, [
    'sh', '-c',
    `find ${WORKSPACE_DIR} -maxdepth 3 -type f 2>/dev/null || true`
  ], true);

  const filePaths = stdout
    .split('\n')
    .map((p) => p.trim())
    .filter(Boolean);

  const files = [];
  for (const filePath of filePaths) {
    const { stdout: b64 } = await execInContainer(container, [
      'sh', '-c', `base64 ${filePath}`
    ], true);
    const name = filePath.replace(`${WORKSPACE_DIR}/`, '');
    files.push({ name, content: Buffer.from(b64.trim(), 'base64') });
  }

  return files;
}

/**
 * Stop and remove a container.
 */
async function removeContainer(containerId) {
  const container = docker.getContainer(containerId);
  try {
    await container.stop({ t: 5 });
  } catch (e) {
    if (!e.message.includes('not running')) logger.warn(`Stop error: ${e.message}`);
  }
  await container.remove({ force: true });
  logger.info(`Container removed: ${containerId.substring(0, 12)}`);
}

// --------------- Helpers ---------------

async function execInContainer(container, cmd, captureOutput = false) {
  const exec = await container.exec({
    Cmd: cmd,
    AttachStdout: true,
    AttachStderr: true
  });

  const stream = await exec.start({ hijack: true, stdin: false });

  if (!captureOutput) {
    await new Promise((resolve) => stream.on('end', resolve));
    return { stdout: '', stderr: '', exitCode: 0 };
  }

  const stdoutChunks = [];
  const stderrChunks = [];

  await new Promise((resolve, reject) => {
    docker.modem.demuxStream(
      stream,
      { write: (chunk) => stdoutChunks.push(chunk) },
      { write: (chunk) => stderrChunks.push(chunk) }
    );
    stream.on('end', resolve);
    stream.on('error', reject);
  });

  const inspect = await exec.inspect();

  return {
    stdout: Buffer.concat(stdoutChunks).toString('utf8'),
    stderr: Buffer.concat(stderrChunks).toString('utf8'),
    exitCode: inspect.ExitCode
  };
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Execution timed out after ${ms}ms`)),
      ms
    );
    promise.then(
      (val) => { clearTimeout(timer); resolve(val); },
      (err) => { clearTimeout(timer); reject(err); }
    );
  });
}

function parseMemory(str) {
  const units = { b: 1, k: 1024, m: 1024 ** 2, g: 1024 ** 3 };
  const match = str.toLowerCase().match(/^(\d+)([bkmg]?)$/);
  if (!match) return 256 * 1024 * 1024;
  return parseInt(match[1]) * (units[match[2] || 'b'] || 1);
}

module.exports = { createContainer, injectFiles, execute, extractWorkspace, removeContainer };

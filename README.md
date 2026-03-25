# docker-exec-api

A Node.js REST API that executes JavaScript, Python, or shell commands inside on-demand Docker containers, with session persistence backed by Azure Blob Storage.

---

## Architecture

```
Client → Express API → Docker Daemon (sibling containers)
                    ↕
             Azure Blob Storage (workspace files + session metadata)
```

- Each execution request spins up a **fresh, isolated Docker container**.
- Before execution, the container's `/workspace` is populated with any files previously saved for that session.
- After execution, all workspace files are persisted back to **Azure Blob Storage**.
- The container is **automatically removed** after execution finishes.

---

## Endpoints

### Execution

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/exec` | Execute code in an isolated Docker container |

**Request body:**
```json
{
  "sessionId": "<optional-uuid>",
  "language": "js | python | terminal",
  "code": "console.log('hello')"
}
```

**Response:**
```json
{
  "sessionId": "<uuid>",
  "stdout": "hello\n",
  "stderr": "",
  "exitCode": 0,
  "session": { ... }
}
```

### Sessions

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/sessions` | Create a new session |
| `GET` | `/api/sessions` | List all sessions |
| `GET` | `/api/sessions/:sessionId` | Get session metadata |
| `DELETE` | `/api/sessions/:sessionId` | Delete session and all its data |

### Files

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/files/:sessionId` | List files in a session's workspace |
| `POST` | `/api/files/:sessionId` | Upload a file to a session's workspace |
| `GET` | `/api/files/:sessionId/:filename` | Download a specific file |
| `DELETE` | `/api/files/:sessionId/:filename` | Delete a specific file |

### Health

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/health` | Health check |

---

## Getting Started

### Prerequisites

- Node.js 18+
- Docker (running on the host)
- Azure Storage Account

### Local development

```bash
# 1. Clone and install dependencies
git clone https://github.com/anilguleroglu/docker-exec-api
cd docker-exec-api
npm install

# 2. Configure environment
cp .env.example .env
# Fill in AZURE_STORAGE_CONNECTION_STRING and other values

# 3. Start
npm run dev
```

### Docker Compose (production)

```bash
cp .env.example .env
# Fill in required values

docker compose up --build -d
```

The API mounts `/var/run/docker.sock` from the host so it can manage sibling containers.

---

## Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `AZURE_STORAGE_CONNECTION_STRING` | *(required)* | Azure Blob Storage connection string |
| `AZURE_CONTAINER_NAME` | `docker-exec-sessions` | Blob container name |
| `PORT` | `3000` | HTTP port |
| `DOCKER_IMAGE_JS` | `node:20-alpine` | Image used for JS execution |
| `DOCKER_IMAGE_PYTHON` | `python:3.11-alpine` | Image used for Python execution |
| `DOCKER_IMAGE_TERMINAL` | `alpine:latest` | Image used for terminal execution |
| `DOCKER_EXEC_TIMEOUT_MS` | `30000` | Max execution time in ms |
| `DOCKER_MEMORY_LIMIT` | `256m` | Memory limit per container |
| `DOCKER_CPU_QUOTA` | `50000` | CPU quota (100000 = 1 core) |

---

## Session Persistence

Each session has a UUID. Passing the same `sessionId` in subsequent `/api/exec` calls causes the API to:

1. Restore all files previously written to `/workspace` inside the container.
2. Execute the new code (which can read those files).
3. Persist the updated workspace back to Azure.

This enables stateful, multi-step agent workflows.

---

## Security Notes

- Containers run with **network disabled** (`NetworkDisabled: true`).
- Memory and CPU are capped via `HostConfig`.
- Containers are **always removed** after execution (even on errors).
- For production, run the API behind a reverse proxy and add authentication middleware.

FROM node:20-alpine

# Install Docker CLI so the API host can talk to the Docker daemon
RUN apk add --no-cache docker-cli

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY src/ ./src/

EXPOSE 3000

CMD ["node", "src/index.js"]

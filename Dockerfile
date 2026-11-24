# Multi-stage build for FarmGen Full Stack (Frontend Vite/React + Python FastAPI Backend)

FROM node:20-alpine AS frontend-builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM python:3.11-slim
WORKDIR /app

# Install Node.js runtime for the Express SSR/proxy server
RUN apt-get update && apt-get install -y --no-install-recommends \
    nodejs \
    npm \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Install Python requirements
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy application files
COPY . .
COPY --from=frontend-builder /app/dist ./dist

# Expose main entry port
EXPOSE 3000 8001

ENV PORT=3000
ENV NODE_ENV=production

# Start both services
CMD ["npm", "run", "dev"]

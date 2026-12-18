FROM node:22-bookworm-slim AS frontend-build
WORKDIR /build
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM python:3.11-slim-bookworm
WORKDIR /app
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    BRIEFREADY_BIND_HOST=0.0.0.0 \
    BRIEFREADY_DB=/data/briefready.sqlite3 \
    PORT=8080
COPY backend/requirements.txt ./backend/requirements.txt
RUN python -m pip install --no-cache-dir -r backend/requirements.txt
COPY backend/ ./backend/
COPY --from=frontend-build /build/dist ./frontend/dist
COPY --from=frontend-build /build/public/references ./frontend/public/references
COPY --from=frontend-build /build/public/themes ./frontend/public/themes
CMD ["python", "-m", "backend.judge_demo"]

import {defineConfig} from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  use: { baseURL: 'http://127.0.0.1:5178', channel: process.env.BROWSER_CHANNEL || 'msedge' },
  webServer: [
    { command: 'python -m uvicorn backend.main:app --port 8018', cwd:'..', env:{BRIEFREADY_DB:'.local/browser-test.sqlite3'}, url:'http://127.0.0.1:8018/docs' },
    { command: 'node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5178 --strictPort', env:{BRIEFREADY_API:'http://127.0.0.1:8018'}, url:'http://127.0.0.1:5178' }
  ]
});

import {defineConfig} from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  workers: 2,
  use: { baseURL: 'http://127.0.0.1:5178', channel: process.env.BROWSER_CHANNEL || 'msedge' },
  webServer: {
    command:'python -m backend.judge_demo', cwd:'..', url:'http://127.0.0.1:5178',
    env:{BRIEFREADY_DB:'.local/browser-test.sqlite3',BRIEFREADY_DEMO_PORT:'5178',
      BRIEFREADY_AI_URL:'',BRIEFREADY_MODEL:'',BRIEFREADY_AI_KEY:'',BRIEFREADY_PUBLIC_ORIGIN:''}
  }
});

import {defineConfig} from '@playwright/test';
export default defineConfig({
  testDir:'./tests/browser',
  timeout:45000,
  use:{baseURL:'http://127.0.0.1:5173',channel:'chrome',trace:'retain-on-failure'},
  webServer:[
    {command:'node --import tsx scripts/test-server.mjs',url:'http://127.0.0.1:4000/api/health',timeout:180000,reuseExistingServer:false},
    {command:'npm run dev -w frontend -- --host 127.0.0.1',url:'http://127.0.0.1:5173',timeout:60000,reuseExistingServer:false,env:{VITE_API_URL:'http://127.0.0.1:4000'}}
  ]
});

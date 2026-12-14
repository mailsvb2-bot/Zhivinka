import {defineConfig} from '@playwright/test';
export default defineConfig({
  testDir:'e2e',workers:1,reporter:'line',timeout:45000,
  use:{viewport:{width:390,height:844},isMobile:true,hasTouch:true,baseURL:'http://127.0.0.1:48268',
    launchOptions:{executablePath:process.env.CHROMIUM||undefined,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']}},
  webServer:[{command:'node scripts/offline.mjs && node tests/camera-preview.mjs && python3 -m http.server 48268 --bind 127.0.0.1',url:'http://127.0.0.1:48268/dist/',stderr:'ignore'},{command:'python3 -m e2e.gateway',url:'http://127.0.0.1:48269/',stderr:'pipe'}]
});

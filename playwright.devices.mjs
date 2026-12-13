import {defineConfig} from '@playwright/test';
export default defineConfig({
  testDir:'compatibility',workers:2,timeout:65000,reporter:'line',
  projects:['chromium','chrome','msedge','firefox','webkit'].map(name=>({
    name,use:{browserName:['chrome','msedge'].includes(name)?'chromium':name}
  })),
  webServer:{command:'python3 -m http.server 48271 --bind 127.0.0.1 --directory dist',url:'http://127.0.0.1:48271/',stderr:'ignore'}
});

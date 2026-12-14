import {defineConfig} from '@playwright/test';
export default defineConfig({
  testDir:'compatibility',workers:2,timeout:65000,reporter:'line',
  projects:['chromium','chrome','msedge','firefox','webkit'].map(name=>({
    name,use:{browserName:['chrome','msedge'].includes(name)?'chromium':name}
  }))
});

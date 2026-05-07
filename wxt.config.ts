import { defineConfig } from 'wxt';

// See https://wxt.dev/api/config.html
export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  webExt: {
    disabled: true,
  },
  manifest: {
    name: 'MCP Server Card Detector',
    description: 'Detects MCP Server Cards exposed by the current website.',
    permissions: ['tabs', 'storage'],
    host_permissions: ['http://*/*', 'https://*/*'],
    action: {
      default_title: 'MCP Server Card Detector',
    },
  },
});

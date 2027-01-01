import { fileURLToPath } from 'node:url';
import { preview } from 'vite';
import handleEngineeringRequest from './handlers.cjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const portArg = process.argv.indexOf('--port');
const port = portArg === -1 ? 4322 : Number(process.argv[portArg + 1]);
const assistantPort = process.env.ASSISTANT_PHP_PORT;
const server = await preview({
  root,
  configFile: false,
  appType: 'mpa',
  build: { outDir: 'dist' },
  preview: {
    host: '127.0.0.1',
    port,
    strictPort: true,
    proxy: assistantPort ? { '^/assistant/chat\\.php(?:\\?|$)': `http://127.0.0.1:${assistantPort}` } : undefined,
  },
  plugins: [{
    name: 'engineering-api',
    configurePreviewServer(server) {
      server.middlewares.use(handleEngineeringRequest);
    },
  }],
});
server.printUrls();

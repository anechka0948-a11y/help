import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import handleEngineeringRequest from './engineering-server/handlers.cjs';

const site = process.env.SITE_URL;
const engineeringTools = {
  name: 'engineering-tools',
  hooks: {
    'astro:server:setup': ({ server }) => server.middlewares.use(handleEngineeringRequest),
  },
};
export default defineConfig({
  site,
  integrations: [engineeringTools, ...(site ? [sitemap()] : [])],
  vite: { server: { fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/private/**'] } } },
});

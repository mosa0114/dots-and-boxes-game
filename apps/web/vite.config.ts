import fs from 'fs';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Injects every built dist/ & dist/assets/* file (including index.html, CSS, JS chunks,
 * ai.worker-*.js, and PNG/SVG icons) into dist/sw.js so the entire 7-game app + Robots
 * work 100% OFFLINE (Airplane Mode) immediately after the first visit!
 */
function offlinePrecacheSwPlugin(): Plugin {
  return {
    name: 'offline-precache-sw',
    apply: 'build',
    closeBundle() {
      const distDir = path.resolve(__dirname, 'dist');
      const swPath = path.join(distDir, 'sw.js');
      if (!fs.existsSync(swPath)) return;

      const precache = new Set<string>(['./', './index.html']);
      const walk = (dir: string, relPrefix: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          const rel = `${relPrefix}${entry.name}`;
          if (entry.isDirectory()) {
            walk(full, `${rel}/`);
          } else if (entry.name !== 'sw.js' && !entry.name.endsWith('.map')) {
            precache.add(`./${rel}`);
          }
        }
      };
      walk(distDir, '');

      const swSource = fs.readFileSync(swPath, 'utf8');
      const assetListJson = JSON.stringify(Array.from(precache), null, 2);
      const updated = swSource.replace('/*__PRECACHE_ASSETS__*/[]', assetListJson);
      fs.writeFileSync(swPath, updated, 'utf8');
    },
  };
}

export default defineConfig({
  base: process.env.VITE_BASE_PATH || './',
  plugins: [react(), tailwindcss(), offlinePrecacheSwPlugin()],
  esbuild: {
    drop: ['debugger'],
  },
  build: {
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('firebase/auth') || id.includes('@firebase/auth')) {
            return 'vendor-firebase-auth';
          }
          if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) {
            return 'vendor-firebase';
          }
          if (id.includes('node_modules/socket.io-client')) return 'vendor-socket';
          if (id.includes('node_modules/chess.js')) return 'vendor-chess';
          if (id.includes('node_modules/roughjs')) return 'vendor-rough';
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'vendor-react';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/socket.io': {
        target: 'http://localhost:3001',
        ws: true,
        changeOrigin: true,
      },
      '/api': {
        target: 'http://localhost:3001',
        ws: true,
        changeOrigin: true,
      },
    },
  },
});

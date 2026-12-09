import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

function mediapipeWasmPlugin(): Plugin {
  const wasmSrcDir = path.resolve(__dirname, 'node_modules/@mediapipe/tasks-vision/wasm');
  return {
    name: 'mediapipe-wasm-assets',
    configureServer(server) {
      server.middlewares.use('/mediapipe/wasm', (req, res, next) => {
        const cleanUrl = (req.url || '').split('?')[0].replace(/^\/+/, '');
        if (!cleanUrl || cleanUrl.includes('..')) return next();
        const filePath = path.join(wasmSrcDir, cleanUrl);
        if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
          const ext = path.extname(filePath);
          if (ext === '.wasm') res.setHeader('Content-Type', 'application/wasm');
          else if (ext === '.js') res.setHeader('Content-Type', 'application/javascript');
          fs.createReadStream(filePath).pipe(res);
          return;
        }
        next();
      });
    },
    closeBundle() {
      const outDir = path.resolve(__dirname, 'dist/mediapipe/wasm');
      if (!fs.existsSync(wasmSrcDir)) return;
      fs.mkdirSync(outDir, { recursive: true });
      for (const file of fs.readdirSync(wasmSrcDir)) {
        fs.copyFileSync(path.join(wasmSrcDir, file), path.join(outDir, file));
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), mediapipeWasmPlugin()],
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
});

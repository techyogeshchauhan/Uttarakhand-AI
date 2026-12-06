import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  // `npm run dev:https` serves over HTTPS with a self-signed certificate.
  // Browsers only allow the microphone (voice assistant) and location on
  // HTTPS or localhost, so other computers on the network need this mode.
  const https = mode === 'https';

  return {
    plugins: [react(), ...(https ? [basicSsl()] : [])],
    server: {
      // Listen on all network interfaces so other computers on the same
      // network can open the app at http://<this-computer's-IP>:3000
      host: true,
      port: 3000,
      strictPort: true,
      // The browser calls /api on this server and Vite forwards it to Flask,
      // so Flask can stay on 127.0.0.1 and is never exposed to the network.
      proxy: {
        '/api': {
          target: 'http://127.0.0.1:5000',
          changeOrigin: true
        }
      }
    }
  };
});

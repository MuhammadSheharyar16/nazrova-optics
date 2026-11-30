import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Customer website: http://localhost:5180  (API calls to /api go to the backend on :4000)
export default defineConfig({
  plugins: [react()],
  server: { port: 5180, strictPort: true, proxy: { "/api": "http://localhost:4000" } },
  preview: { port: 5180, proxy: { "/api": "http://localhost:4000" } },
  build: { chunkSizeWarningLimit: 1200 },
  resolve: { dedupe: ["react", "react-dom", "three", "@react-three/fiber"] },
});

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Admin dashboard: http://localhost:5181  (in production it is served at /admin by the backend)
export default defineConfig({
  base: "/admin/",
  plugins: [react()],
  server: { port: 5181, strictPort: true, proxy: { "/api": "http://localhost:4000" } },
  preview: { port: 5181, proxy: { "/api": "http://localhost:4000" } },
  build: { chunkSizeWarningLimit: 1200 },
  resolve: { dedupe: ["react", "react-dom", "three", "@react-three/fiber"] },
});

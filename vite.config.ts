import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig(() => {
  return {
    plugins: [react()],
    build: {
      outDir: "dist",
      sourcemap: true,
      rollupOptions: {
        input: {
          demo: resolve(__dirname, "demo.html"),
          options: resolve(__dirname, "options.html"),
          background: resolve(__dirname, "src/background/index.ts")
        },
        output: {
          entryFileNames: "assets/[name].js",
          chunkFileNames: "assets/[name].js",
          assetFileNames: "assets/[name][extname]"
        }
      }
    }
  };
});

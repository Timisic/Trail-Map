import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig(() => {
  return {
    base: "./",
    plugins: [react()],
    build: {
      outDir: "dist",
      sourcemap: true,
      rollupOptions: {
        input: {
          index: resolve(__dirname, "pages/index.html"),
          demo: resolve(__dirname, "pages/demo.html"),
          options: resolve(__dirname, "pages/options.html"),
          mockDeepseek: resolve(__dirname, "pages/mock-deepseek.html"),
          experiment: resolve(__dirname, "pages/experiment.html"),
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

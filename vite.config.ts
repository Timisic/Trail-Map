import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    plugins: [react()],
    define: {
      __DEEPSEEK_API_KEY__: JSON.stringify(env.API_KEY ?? ""),
      __DEEPSEEK_MODEL__: JSON.stringify(env.model ?? env.MODEL ?? "deepseek-chat")
    },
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

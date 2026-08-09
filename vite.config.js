import { defineConfig } from "vite";

export default defineConfig({
  base: "/routine/",
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});

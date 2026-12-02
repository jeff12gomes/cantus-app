import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "/cantus-app/",
  plugins: [react()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
  experimental: {
    renderBuiltUrl(_filename, { hostType }) {
      return hostType === "html" ? `./${_filename}` : undefined;
    },
  },
});

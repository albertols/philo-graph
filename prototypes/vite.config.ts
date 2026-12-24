import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The seed data of the spike is served as it is: /seed.json and /thumbs/<slug>.jpg.
export default defineConfig({
  plugins: [react()],
  publicDir: "../spikes/seed-data",
  build: { copyPublicDir: false },
});

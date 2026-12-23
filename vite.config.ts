import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // The custom domain serves the app from the domain root, not the repo subpath.
  base: "/",
});

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // GitHub Pages serves this repository under /<repo-name>/.
  base: process.env.GITHUB_ACTIONS ? "/devops-deployment-explorer/" : "/",
});

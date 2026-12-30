import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

export default defineConfig({
  ...base,
  testDir: "./stack",
  projects: base.projects?.filter(project => project.name === "chromium"),
  retries: 0,
  workers: 1,
  timeout: 60_000,
  reporter: [["list"]],
  outputDir: "test-results/stack",
});

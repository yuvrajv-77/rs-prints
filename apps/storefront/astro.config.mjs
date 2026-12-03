// @ts-check

import tailwindcss from "@tailwindcss/vite"
import { defineConfig } from "astro/config"
import cloudflare from "@astrojs/cloudflare"
import react from "@astrojs/react"
import sitemap from "@astrojs/sitemap"
import fs from "node:fs"

const brandConfig = JSON.parse(
  fs.readFileSync(new URL("./src/data/brandConfig.json", import.meta.url), "utf-8")
)

// https://astro.build/config
export default defineConfig({
  site: brandConfig.brand.siteUrl,
  output: "server",
  adapter: cloudflare(),
  prefetch: {
    defaultStrategy: "hover",
  },
  vite: {
    plugins: [tailwindcss()],
  },
  integrations: [react(), sitemap()],
})
// Vite cache refresh

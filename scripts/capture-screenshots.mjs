#!/usr/bin/env node
/**
 * Capture une capture d'écran pleine page de chaque route principale de Leanna.
 *
 * Prérequis :
 *   pnpm dev
 *   npm install --global playwright
 *   playwright install chromium
 *
 * Usage :
 *   node scripts/capture-screenshots.mjs
 *   node scripts/capture-screenshots.mjs --url http://127.0.0.1:1420 --output ./artifacts/screenshots
 *   node scripts/capture-screenshots.mjs --headed
 *
 * LEANNA_PLAYWRIGHT_MODULE peut pointer vers le dossier/module Playwright global.
 */
import { execSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const ROUTES = [
  { path: "/", name: "dashboard" },
  { path: "/chat", name: "chat" },
  { path: "/agents", name: "agents" },
  { path: "/models", name: "models" },
  { path: "/skills", name: "skills" },
  { path: "/tools", name: "tools" },
  { path: "/security", name: "security" },
  { path: "/activity", name: "activity" },
  { path: "/planning", name: "planning" },
  { path: "/monitor", name: "monitor" },
  { path: "/memory", name: "memory" },
  { path: "/settings", name: "settings" },
];

function readArgs(argv) {
  const options = {
    url: "http://127.0.0.1:1420",
    output: path.resolve("artifacts/screenshots"),
    headed: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--url" && argv[i + 1]) options.url = argv[++i];
    else if (arg === "--output" && argv[i + 1]) options.output = path.resolve(argv[++i]);
    else if (arg === "--headed") options.headed = true;
    else if (arg === "--help" || arg === "-h") {
      console.log(
        "Options : --url <URL> --output <dossier> --headed\n" +
        "Par défaut : http://127.0.0.1:1420 et ./artifacts/screenshots",
      );
      process.exit(0);
    } else {
      throw new Error(`Argument inconnu : ${arg}`);
    }
  }

  return options;
}

async function importPlaywrightFromDir(dirPath) {
  const resolvedPath = path.resolve(dirPath);
  const stats = await fs.stat(resolvedPath);
  const entryPoint = stats.isDirectory() ? path.join(resolvedPath, "index.mjs") : resolvedPath;
  return import(pathToFileURL(entryPoint).href);
}

function getGlobalNpmRoot() {
  try {
    return execSync("npm root -g", {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return process.env.APPDATA ? path.join(process.env.APPDATA, "npm", "node_modules") : null;
  }
}

async function loadPlaywright() {
  const configuredModule = process.env.LEANNA_PLAYWRIGHT_MODULE;
  if (configuredModule) {
    return importPlaywrightFromDir(configuredModule);
  }

  try {
    return await import("playwright");
  } catch {
    const globalRoot = getGlobalNpmRoot();
    if (globalRoot) {
      try {
        return await importPlaywrightFromDir(path.join(globalRoot, "playwright"));
      } catch {
        // Fall through to error below.
      }
    }

    throw new Error(
      "Playwright est introuvable. Installez-le avec « npm install --global playwright » " +
      "puis « playwright install chromium », ou définissez LEANNA_PLAYWRIGHT_MODULE.",
    );
  }
}

function routeUrl(baseUrl, route) {
  const url = new URL(baseUrl);
  url.hash = route === "/" ? "/" : route;
  return url.toString();
}

async function main() {
  const options = readArgs(process.argv.slice(2));
  const { chromium } = await loadPlaywright();
  await fs.mkdir(options.output, { recursive: true });

  const browser = await chromium.launch({ headless: !options.headed });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
    colorScheme: "dark",
  });

  const failures = [];

  try {
    for (const route of ROUTES) {
      const url = routeUrl(options.url, route.path);
      const destination = path.join(options.output, `${route.name}.png`);

      try {
        await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30_000 });
        await page.locator("body").waitFor({ state: "visible", timeout: 10_000 });
        await page.waitForTimeout(900);
        await page.evaluate(async () => {
          if (document.fonts?.ready) await document.fonts.ready;
        });

        await page.screenshot({
          path: destination,
          fullPage: true,
          animations: "disabled",
          caret: "hide",
        });

        console.log(`OK  ${route.path.padEnd(12)} -> ${destination}`);
      } catch (error) {
        failures.push({ route: route.path, message: error.message });
        console.error(`ERR ${route.path} : ${error.message}`);
      }
    }
  } finally {
    await browser.close();
  }

  console.log(`\n${ROUTES.length - failures.length}/${ROUTES.length} captures enregistrées dans ${options.output}`);

  if (failures.length > 0) {
    process.exitCode = 1;
    console.error("\nRoutes en échec :", failures);
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

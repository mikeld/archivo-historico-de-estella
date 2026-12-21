/**
 * scripts/daily-sync.ts
 * 
 * Pipeline Unificado de Sincronización Diaria (todos los grupos configurados):
 * 1. Facebook Scraper (modo incremental / fotos nuevas) con verificación real de sesión.
 * 2. IA Catalogación con Gemini 2.5 Flash (filtro histórico, año, fotógrafo, personas, landmarkId).
 * 3. Fusión directa + conversión WebP (1280px + miniatura 450px) + subida a Cloudflare R2.
 * 4. Actualización de public/data/photos.json y auto-deploy a Hostinger via Git push.
 * 
 * Uso: npx tsx scripts/daily-sync.ts [--auto] [--town=<slug>]
 */

import { execSync } from "child_process";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "..");

// Asegurar que Homebrew, Node y utilidades de macOS están en PATH para launchd
const EXTRA_PATHS = "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin";
process.env.PATH = `${EXTRA_PATHS}:${process.env.PATH || ""}`;

const isAuto = process.argv.includes("--auto");
const explicitTown = process.argv.find(a => a.startsWith("--town="))?.split("=")[1];

function log(msg: string) {
  const ts = new Date().toISOString().replace("T", " ").slice(0, 19);
  console.log(`[${ts}] ${msg}`);
}

function getTownsToSync(): string[] {
  if (explicitTown) return [explicitTown];
  const sourcesPath = path.join(__dirname, "town-sources.json");
  const townSources = JSON.parse(fs.readFileSync(sourcesPath, "utf8")) as Record<string, { facebookPhotosUrl?: string }>;
  return Object.entries(townSources)
    .filter(([, cfg]) => Boolean(cfg?.facebookPhotosUrl && cfg.facebookPhotosUrl.trim()))
    .map(([slug]) => slug);
}

function getImportDir(town: string): string {
  return town === "estella-lizarra"
    ? path.join(ROOT, "facebook-import")
    : path.join(ROOT, `facebook-import/${town}`);
}

async function run() {
  const townsToSync = getTownsToSync();
  let sessionExpired = false;

  log("══════════════════════════════════════════════════════════");
  log(` 🔄 INICIO DE SINCRONIZACIÓN DIARIA (${townsToSync.length} grupo(s): ${townsToSync.join(", ")})`);
  log("══════════════════════════════════════════════════════════");

  for (const town of townsToSync) {
    const importDir = getImportDir(town);
    const rawFile = path.join(importDir, "raw-posts.json");
    const catalogedFile = path.join(importDir, "cataloged-posts.json");

    log(`\n──────────────── Grupo: ${town.toUpperCase()} ────────────────`);

    // 1. Scraping incremental de Facebook
    if (sessionExpired) {
      log(`⏭ Saltando scraping de ${town} (sesión de Facebook caducada).`);
    } else {
      log(`Paso 1/3 [${town}]: Comprobando fotos nuevas en Facebook...`);
      try {
        const scraperCmd = `npx tsx scripts/01-facebook-scraper.ts --town=${town} --mode=new ${isAuto ? "--auto" : ""}`;
        execSync(scraperCmd, { cwd: ROOT, stdio: "inherit" });
      } catch (err: any) {
        if (err?.status === 2) {
          sessionExpired = true;
          log("🔐 Sesión de Facebook caducada. Saltando el scraping del resto de grupos hasta que ejecutes: npm run facebook:login");
        } else {
          log(`⚠️ Advertencia en scraper (${town}): ${err.message}`);
        }
      }
    }

    // 2. Catalogación y análisis de testimonios con Gemini
    if (fs.existsSync(rawFile)) {
      log(`\nPaso 2/3 [${town}]: Catalogando con Gemini Vision y analizando testimonios...`);
      try {
        execSync(`npx tsx scripts/02-ai-catalog.ts --town=${town}`, { cwd: ROOT, stdio: "inherit" });
      } catch (err: any) {
        log(`⚠️ Advertencia en catalogación (${town}): ${err.message}`);
      }
    } else {
      log(`ℹ️ Sin raw-posts.json para ${town}, saltando catalogación.`);
    }

    // 3. Fusión a photos.json + conversión WebP + subida a Cloudflare R2
    if (fs.existsSync(catalogedFile)) {
      log(`\nPaso 3/3 [${town}]: Fusionando en photos.json, optimizando a WebP y subiendo a Cloudflare R2...`);
      try {
        execSync(`node scripts/merge-facebook-archive.mjs --town=${town}`, { cwd: ROOT, stdio: "inherit" });
      } catch (err: any) {
        log(`⚠️ Advertencia en fusión/subida R2 (${town}): ${err.message}`);
      }
    } else {
      log(`ℹ️ Sin cataloged-posts.json para ${town}, saltando fusión R2.`);
    }
  }

  // 4. Comprobar si hay cambios y auto-desplegar a Hostinger
  log("\nPaso final: Comprobando cambios en public/data/photos.json...");
  try {
    const status = execSync("git status --porcelain public/data/photos.json", { cwd: ROOT, encoding: "utf8" });
    if (status.trim()) {
      log("✨ Se han detectado nuevas fotos históricas. Desplegando a Hostinger...");
      execSync('git add public/data/photos.json && git commit -m "feat(archive): actualizacion automatica de nuevas fotos historicas" && git push origin main', {
        cwd: ROOT,
        stdio: "inherit",
      });
      log("🚀 Despliegue en marcha en GitHub Actions.");
    } else {
      log("ℹ️ No hay fotos nuevas hoy. El archivo está completamente al día.");
    }
  } catch (err: any) {
    log(`⚠️ Error en git push: ${err.message}`);
  }

  if (sessionExpired) {
    log("\n⚠️ Sincronización finalizada CON AVISO: la sesión de Facebook está caducada. Ejecuta `npm run facebook:login` para reactivar la descarga de fotos nuevas.");
  } else {
    log("\n✅ Sincronización diaria finalizada con éxito.");
  }
}

run().catch((e) => {
  console.error("Error fatal en sincronización:", e);
  process.exit(1);
});

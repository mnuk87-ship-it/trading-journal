// Záloha databáze a screenshotů.
//
//   npm run backup              vytvoří novou zálohu
//   npm run backup -- --seznam  vypíše existující zálohy
//   npm run backup -- --denni   vytvoří zálohu, jen pokud dnes ještě žádná není
//                               (používá spouštěč aplikace)
//
// Zálohy se ukládají do složky vedle projektu (trading-journal-zalohy/),
// jinou složku lze nastavit proměnnou TJ_BACKUP_DIR. Nic se nemaže.

import path from "node:path";
import { DEFAULT_BACKUP_ROOT, createBackup, listBackups, timestamp } from "./backup-lib";

async function main() {
  const args = process.argv.slice(2);

  if (args.includes("--seznam")) {
    const list = listBackups();
    console.log(`Zálohy v ${DEFAULT_BACKUP_ROOT}: ${list.length}`);
    for (const b of list) {
      const i = b.info;
      console.log(
        `  ${path.basename(b.dir)}  ${i ? `${i.trades} obchodů, ${i.uploadFiles} obrázků (${i.reason})` : "(bez popisu)"}`
      );
    }
    return;
  }

  if (args.includes("--denni")) {
    const today = timestamp().slice(0, 10);
    const existing = listBackups().find((b) => path.basename(b.dir).startsWith(today));
    if (existing) {
      console.log(`Dnešní záloha už existuje: ${existing.dir}`);
      return;
    }
  }

  const reason = args.includes("--denni") ? "denní záloha při spuštění" : "ruční záloha";
  const { dir, info } = await createBackup(reason);
  console.log(`✓ Záloha vytvořena: ${dir}`);
  console.log(
    `  ${info.trades} obchodů, ${info.accounts} účtů, ${info.strategies} strategií, ` +
      `${info.screenshots} screenshotů v databázi, ${info.uploadFiles} souborů obrázků`
  );
}

main().catch((e) => {
  console.error(`✗ Záloha se nezdařila: ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
});

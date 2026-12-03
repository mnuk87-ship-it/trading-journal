// Obnova databáze a screenshotů ze zálohy.
//
//   npm run restore                               vypíše zálohy a návod
//   npm run restore -- 2026-12-03_21-40-05        ukáže, co by se obnovilo (nic nemění)
//   npm run restore -- 2026-12-03_21-40-05 --potvrdit   obnoví
//
// Bezpečnost:
//   - aplikace musí být vypnutá (jinak by mohla zapisovat do databáze),
//   - před obnovou se automaticky vytvoří záloha současného stavu,
//   - screenshoty se ze zálohy jen doplní/přepíšou, žádný soubor se nemaže.

import { copyFileSync, cpSync, existsSync, renameSync } from "node:fs";
import path from "node:path";
import {
  DEFAULT_BACKUP_ROOT,
  UPLOADS_DIR,
  countFiles,
  createBackup,
  databasePath,
  inspectDatabase,
  isPortInUse,
  listBackups,
} from "./backup-lib";

function usage() {
  const list = listBackups();
  console.log("Obnova ze zálohy:");
  console.log("  npm run restore -- <název zálohy>             ukáže, co by se obnovilo");
  console.log("  npm run restore -- <název zálohy> --potvrdit  provede obnovu\n");
  console.log(`Dostupné zálohy v ${DEFAULT_BACKUP_ROOT}:`);
  if (!list.length) console.log("  (žádné)");
  for (const b of list.slice(0, 15)) {
    console.log(`  ${path.basename(b.dir)}  ${b.info ? `${b.info.trades} obchodů (${b.info.reason})` : ""}`);
  }
}

async function main() {
  const args = process.argv.slice(2);
  const confirm = args.includes("--potvrdit");
  const target = args.find((a) => !a.startsWith("--"));
  if (!target) return usage();

  const backupDir = path.isAbsolute(target) ? target : path.join(DEFAULT_BACKUP_ROOT, target);
  const backupDb = path.join(backupDir, "dev.db");
  if (!existsSync(backupDb)) {
    console.error(`✗ Záloha nenalezena: ${backupDir}\n`);
    usage();
    process.exitCode = 1;
    return;
  }

  const fromBackup = inspectDatabase(backupDb);
  if (fromBackup.integrity !== "ok") {
    console.error(`✗ Záloha je poškozená (integrity_check: ${fromBackup.integrity}). Obnova zrušena.`);
    process.exitCode = 1;
    return;
  }
  const dbFile = databasePath();
  const current = existsSync(dbFile) ? inspectDatabase(dbFile) : null;
  const backupUploads = path.join(backupDir, "uploads");

  console.log(`Záloha:  ${backupDir}`);
  console.log(`  v záloze:   ${fromBackup.trades} obchodů, ${fromBackup.accounts} účtů, ${countFiles(backupUploads)} obrázků`);
  console.log(
    `  teď v aplikaci: ${current ? `${current.trades} obchodů, ${current.accounts} účtů` : "databáze neexistuje"}, ${countFiles(UPLOADS_DIR)} obrázků`
  );

  if (!confirm) {
    console.log("\nNic se nezměnilo. Pro obnovu spusťte stejný příkaz s --potvrdit.");
    return;
  }

  for (const port of [3000, 3001]) {
    if (await isPortInUse(port)) {
      console.error(`✗ Na portu ${port} běží aplikace. Nejdřív ji vypněte (Ctrl+C v terminálu) a zkuste to znovu.`);
      process.exitCode = 1;
      return;
    }
  }
  if (existsSync(`${dbFile}-journal`) || existsSync(`${dbFile}-wal`)) {
    console.error("✗ Databáze je rozepsaná (existuje soubor -journal/-wal). Vypněte aplikaci a zkuste to znovu.");
    process.exitCode = 1;
    return;
  }

  // 1) pojistka: záloha současného stavu
  if (current) {
    const safety = await createBackup(`automatická záloha před obnovou z ${path.basename(backupDir)}`);
    console.log(`✓ Současný stav zálohován: ${safety.dir}`);
  }

  // 2) databáze - nejdřív kopie vedle, pak atomické přejmenování
  const tmp = `${dbFile}.obnova-tmp`;
  copyFileSync(backupDb, tmp);
  renameSync(tmp, dbFile);

  // 3) screenshoty - jen doplnit/přepsat, nic nemazat
  if (existsSync(backupUploads)) cpSync(backupUploads, UPLOADS_DIR, { recursive: true });

  const after = inspectDatabase(dbFile);
  console.log(`✓ Obnoveno: ${after.trades} obchodů, ${after.accounts} účtů, kontrola integrity: ${after.integrity}`);
  console.log("  Spusťte aplikaci znovu.");
}

main().catch((e) => {
  console.error(`✗ Obnova se nezdařila: ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
});

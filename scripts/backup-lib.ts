// Sdílené funkce pro zálohu a obnovu dat Trading Journalu.
//
// Záloha = složka s:
//   dev.db         konzistentní kopie SQLite databáze (online backup API,
//                  funguje i když aplikace zrovna běží)
//   uploads/       kopie všech nahraných screenshotů
//   zaloha.json    popis zálohy (datum, počty záznamů, verze aplikace)
//
// Používá jen vestavěné moduly Node.js (node:sqlite, node:fs) - nic dalšího
// není potřeba instalovat.

import { execSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { DatabaseSync, backup } from "node:sqlite";

export const PROJECT_DIR = path.resolve(__dirname, "..");
export const UPLOADS_DIR = path.join(PROJECT_DIR, "public", "uploads");

/** Výchozí složka záloh: vedle projektu (aby záloha přežila i smazání projektu). */
export const DEFAULT_BACKUP_ROOT = process.env.TJ_BACKUP_DIR
  ? path.resolve(process.env.TJ_BACKUP_DIR)
  : path.resolve(PROJECT_DIR, "..", "trading-journal-zalohy");

/** Cesta k databázi podle DATABASE_URL v .env (relativní cesta je vůči složce prisma/). */
export function databasePath(): string {
  let url = process.env.DATABASE_URL;
  const envFile = path.join(PROJECT_DIR, ".env");
  if (!url && existsSync(envFile)) {
    const m = readFileSync(envFile, "utf8").match(/^\s*DATABASE_URL\s*=\s*"?([^"\n]+)"?/m);
    if (m) url = m[1];
  }
  if (!url || !url.startsWith("file:")) {
    throw new Error('DATABASE_URL v .env musí být SQLite soubor, např. DATABASE_URL="file:./dev.db"');
  }
  const file = url.slice("file:".length);
  return path.isAbsolute(file) ? file : path.resolve(PROJECT_DIR, "prisma", file);
}

export interface BackupInfo {
  createdAt: string;
  trades: number;
  accounts: number;
  strategies: number;
  screenshots: number;
  uploadFiles: number;
  integrity: string;
  gitCommit: string | null;
  reason: string;
}

/** Počty záznamů a kontrola integrity databáze (otevře ji jen pro čtení). */
export function inspectDatabase(dbFile: string): Omit<BackupInfo, "createdAt" | "uploadFiles" | "gitCommit" | "reason"> {
  const db = new DatabaseSync(dbFile, { readOnly: true });
  try {
    const count = (table: string) => Number((db.prepare(`SELECT COUNT(*) AS c FROM "${table}"`).get() as { c: number }).c);
    const integrity = String((db.prepare("PRAGMA integrity_check").get() as Record<string, unknown>).integrity_check);
    return {
      trades: count("Trade"),
      accounts: count("Account"),
      strategies: count("Strategy"),
      screenshots: count("Screenshot"),
      integrity,
    };
  } finally {
    db.close();
  }
}

export function countFiles(dir: string): number {
  if (!existsSync(dir)) return 0;
  return readdirSync(dir).filter((f) => !f.startsWith(".")).length;
}

function gitCommit(): string | null {
  try {
    return execSync("git rev-parse --short HEAD", { cwd: PROJECT_DIR, stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return null;
  }
}

/** Název složky zálohy, např. 2026-12-03_21-40-05 (místní čas). */
export function timestamp(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
}

/** Vytvoří novou zálohu a vrátí cestu k její složce. Nic nepřepisuje ani nemaže. */
export async function createBackup(reason: string, root = DEFAULT_BACKUP_ROOT): Promise<{ dir: string; info: BackupInfo }> {
  const dbFile = databasePath();
  if (!existsSync(dbFile)) throw new Error(`Databáze nenalezena: ${dbFile}`);

  let dir = path.join(root, timestamp());
  for (let i = 2; existsSync(dir); i++) dir = path.join(root, `${timestamp()}_${i}`);
  mkdirSync(dir, { recursive: true });

  const source = new DatabaseSync(dbFile, { readOnly: true });
  try {
    await backup(source, path.join(dir, "dev.db"));
  } finally {
    source.close();
  }

  const uploadsTarget = path.join(dir, "uploads");
  mkdirSync(uploadsTarget, { recursive: true });
  if (existsSync(UPLOADS_DIR)) {
    cpSync(UPLOADS_DIR, uploadsTarget, { recursive: true, filter: (src) => !path.basename(src).startsWith(".") || src === UPLOADS_DIR });
  }

  const info: BackupInfo = {
    createdAt: new Date().toISOString(),
    ...inspectDatabase(path.join(dir, "dev.db")),
    uploadFiles: countFiles(uploadsTarget),
    gitCommit: gitCommit(),
    reason,
  };
  if (info.integrity !== "ok") throw new Error(`Záloha v ${dir} neprošla kontrolou integrity: ${info.integrity}`);

  writeFileSync(path.join(dir, "zaloha.json"), JSON.stringify(info, null, 2) + "\n");
  return { dir, info };
}

/** Seznam záloh (nejnovější první). */
export function listBackups(root = DEFAULT_BACKUP_ROOT): { dir: string; info: BackupInfo | null }[] {
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(path.join(root, e.name, "dev.db")))
    .map((e) => {
      const dir = path.join(root, e.name);
      const meta = path.join(dir, "zaloha.json");
      let info: BackupInfo | null = null;
      try {
        info = existsSync(meta) ? (JSON.parse(readFileSync(meta, "utf8")) as BackupInfo) : null;
      } catch {
        info = null;
      }
      return { dir, info };
    })
    .sort((a, b) => b.dir.localeCompare(a.dir));
}

/** true, pokud na daném portu něco poslouchá (běžící aplikace). */
export function isPortInUse(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host: "127.0.0.1" });
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
    socket.setTimeout(1000, () => {
      socket.destroy();
      resolve(false);
    });
  });
}

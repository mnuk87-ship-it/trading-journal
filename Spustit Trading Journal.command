#!/bin/bash
# Spouštěč Trading Journalu pro macOS - stačí na soubor dvakrát kliknout.
#
# Co udělá:
#   1. zkontroluje Node.js a při prvním spuštění nainstaluje závislosti,
#   2. jednou denně zazálohuje databázi a screenshoty (npm run backup -- --denni),
#   3. aplikuje případné nové úpravy databáze (prisma migrate deploy - nic nemaže),
#   4. spustí aplikaci a otevře ji v prohlížeči na http://localhost:3000.
#
# Aplikaci vypnete zavřením tohoto okna Terminálu nebo klávesami Ctrl+C.

cd "$(dirname "$0")" || exit 1
PORT=3000
URL="http://localhost:$PORT"

echo "=== Trading Journal ==="

if ! command -v node >/dev/null 2>&1; then
  echo "Chybí Node.js. Nainstalujte ho z https://nodejs.org (verze LTS) a spusťte znovu."
  read -r -p "Stiskněte Enter pro zavření..."
  exit 1
fi

# Aplikace už běží -> jen otevřít prohlížeč
if curl -s -o /dev/null "$URL"; then
  echo "Aplikace už běží, otevírám $URL"
  open "$URL"
  exit 0
fi

if [ ! -f .env ]; then
  echo 'DATABASE_URL="file:./dev.db"' > .env
  echo "Vytvořen soubor .env"
fi

if [ ! -d node_modules ]; then
  echo "První spuštění - instaluji závislosti (může trvat pár minut)..."
  npm install || { read -r -p "Instalace selhala. Enter pro zavření..."; exit 1; }
fi

if [ -f prisma/dev.db ]; then
  npm run --silent backup -- --denni || echo "Upozornění: denní záloha se nepovedla, pokračuji."
fi

npx prisma migrate deploy >/dev/null || { read -r -p "Úprava databáze selhala. Enter pro zavření..."; exit 1; }

echo "Spouštím aplikaci na $URL (vypnutí: Ctrl+C nebo zavřít okno)..."
npm run dev -- -p "$PORT" &
SERVER_PID=$!
trap 'kill $SERVER_PID 2>/dev/null' EXIT INT TERM

for _ in $(seq 1 60); do
  if curl -s -o /dev/null "$URL"; then
    open "$URL"
    break
  fi
  sleep 1
done

wait $SERVER_PID

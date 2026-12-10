#!/usr/bin/env bash
# Junta os arquivos de origem em app/app.js e copia o CSS.
# Uso: bash codigo-fonte/build.sh   (de qualquer pasta)
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
APP="$DIR/../app"
VERSION="$(date +%Y%m%d%H%M%S)"
{
  echo "/* Nosso Dinheiro — gerado por build.sh em $VERSION. NÃO edite aqui: edite codigo-fonte/. */"
  for f in core.js data.js app1.js app2.js app3.js app4.js app5.js; do
    echo ""; echo "/* ===== $f ===== */"; cat "$DIR/$f"
  done
} > "$APP/app.js"
cp "$DIR/styles.css" "$APP/styles.css"
# nova versão do cache do app (faz o celular baixar a atualização)
sed -i.bak "s/const VERSION = '[^']*'/const VERSION = '$VERSION'/" "$APP/sw.js" && rm -f "$APP/sw.js.bak"
node --check "$APP/app.js"
echo "OK: app/app.js gerado (versão $VERSION)"

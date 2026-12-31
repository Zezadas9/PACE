#!/usr/bin/env bash
# Experimenta a app num iPhone simulado: abre, guarda, e volta a abrir com dados.
#
#   tools/apps/ios.sh <App.app> <dados.json> <pasta das capturas>
#
# Aqui não há maneira de tocar no ecrã, só de ver o que aparece e o que fica escrito.
set -euo pipefail

app=$1 demo=$2 folder=$3
id=io.github.zezadas9.pace
mkdir -p "$folder"

phone=$(xcrun simctl list devices available -j | node -e '
  const { devices } = JSON.parse(require("fs").readFileSync(0, "utf8"));
  const phones = Object.values(devices).flat().filter(({ name }) => /^iPhone/.test(name));
  console.log((phones.find(({ name }) => /Pro$/.test(name)) ?? phones[0]).udid);')
xcrun simctl bootstatus "$phone" -b > /dev/null
xcrun simctl status_bar "$phone" override --time 9:41 --batteryLevel 100 --cellularBars 4
xcrun simctl install "$phone" "$app"

start() { xcrun simctl launch --terminate-running-process "$phone" "$id" "$@"; }
shot() { xcrun simctl io "$phone" screenshot "$folder/$1.png" > /dev/null 2>&1; }

start; sleep 12; shot 01-primeira-abertura
data=$(xcrun simctl get_app_container "$phone" "$id" data)
echo "Ficheiros da app:"; (cd "$data" && find . -path '*dados*' -type f)
place=$(cd "$data" && find . -name prova.txt | head -1)
test -n "$place" || { echo '✗ a app não escreveu nada'; exit 1; }

node -e '
  const fs = require("fs"); const [, demo, folder] = process.argv;
  const { key, value } = JSON.parse(fs.readFileSync(demo, "utf8"));
  fs.writeFileSync(`${folder}/${key}.a.json`, JSON.stringify({ n: 1, v: value }));
' "$demo" "$data/$(dirname "$place")"
start -AppleLanguages '(pt-PT)' -AppleLocale pt_PT; sleep 8; shot 02-hoje
xcrun simctl ui "$phone" appearance dark; sleep 2; shot 03-hoje-telemovel-escuro

echo "Últimos erros da app:"
xcrun simctl spawn "$phone" log show --last 2m --style compact \
  --predicate 'process == "App" AND (messageType == error OR messageType == fault)' | tail -40 || true
xcrun simctl spawn "$phone" launchctl list | grep -q "$id" || { echo '✗ a app fechou-se sozinha'; exit 1; }
echo '✓ abriu, escreveu e voltou a abrir com dados'

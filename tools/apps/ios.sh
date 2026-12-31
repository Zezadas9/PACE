#!/usr/bin/env bash
# Experimenta a app num iPhone simulado: abre, guarda, e volta a abrir com dados.
# Uma parte de cada vez, para se saber qual falhou quando o simulador encrava.
#
#   tools/apps/ios.sh ligar
#   tools/apps/ios.sh instalar <App.app>
#   tools/apps/ios.sh abrir <pasta das capturas>
#   tools/apps/ios.sh dados <dados.json> <pasta das capturas>
#   tools/apps/ios.sh registo
#
# Aqui não há maneira de tocar no ecrã, só de ver o que aparece e o que fica escrito.
set -euo pipefail

id=io.github.zezadas9.pace
note=${TMPDIR:-/tmp}/pace-iphone
phone=$(cat "$note" 2> /dev/null || true)

# O simulador às vezes não responde: antes parar do que ficar à espera para sempre.
limit() { perl -e 'alarm shift; exec @ARGV or die' "$@"; }
sim() { local seconds=$1 verb=$2; shift 2; limit "$seconds" xcrun simctl "$verb" "$phone" "$@"; }
start() { limit 180 xcrun simctl launch --terminate-running-process "$phone" "$id" "$@"; }
# O caminho vai inteiro: quem escreve a imagem é o simulador, que está noutra pasta.
shot() {
  mkdir -p "$1"
  local file; file="$(cd "$1" && pwd)/$2.png"
  for _ in 1 2 3; do sim 90 io screenshot --type=png "$file" 2>&1 | tail -2; [ -s "$file" ] && return; sleep 5; done
  echo "::warning::Não consegui a captura $2"
}
files() { sim 60 get_app_container "$id" data; }

case $1 in
  ligar)
    # Um iPhone dos normais. Se não houver nenhum, faz-se: há versões que só trazem o que dobra.
    phone=$(xcrun simctl list -j | node -e '
      const { devices, devicetypes, runtimes } = JSON.parse(require("fs").readFileSync(0, "utf8"));
      const plain = ({ name }) => /^iPhone \d+e?$/.test(name);
      const systems = runtimes.filter(({ platform, name, isAvailable }) => isAvailable && /iOS/.test(platform ?? name));
      console.error(systems.map(({ name, identifier }) => `${name}: ${(devices[identifier] ?? []).map((one) => one.name).join(", ")}`).join("\n"));
      const system = systems.at(-1);
      const ready = (devices[system.identifier] ?? []).filter(plain).at(-1);
      if (ready) console.log(ready.udid);
      else {
        const model = (system.supportedDeviceTypes ?? devicetypes).filter(plain).at(-1);
        console.log(`${model.identifier} ${system.identifier}`);
      }')
    [[ $phone == *' '* ]] && phone=$(xcrun simctl create PACE $phone)
    xcrun simctl list devices | grep "$phone"
    echo "$phone" > "$note"
    sim 600 bootstatus -b | grep -v 'Migrat\|^$\|Reason' | tail -5
    ;;
  instalar)
    sim 240 install "$2"
    ;;
  abrir)
    start
    sleep 20
    shot "$2" 01-primeira-abertura
    data=$(files)
    (cd "$data" && find . -path '*dados*' -type f) | grep . || { echo '✗ a app não escreveu nada'; exit 1; }
    ;;
  dados)
    data=$(files)
    place=$(find "$data" -name prova.txt | head -1)
    node -e '
      const fs = require("fs"); const [, demo, folder] = process.argv;
      const { key, value } = JSON.parse(fs.readFileSync(demo, "utf8"));
      fs.writeFileSync(`${folder}/${key}.a.json`, JSON.stringify({ n: 1, v: value }));
    ' "$2" "$(dirname "$place")"
    start -AppleLanguages '(pt-PT)' -AppleLocale pt_PT
    sleep 15
    shot "$3" 02-hoje
    ;;
  registo)
    limit 60 xcrun simctl spawn "$phone" launchctl list | grep "$id" || { echo '✗ a app fechou-se sozinha'; exit 1; }
    echo '✓ abriu, escreveu e voltou a abrir com dados'
    ;;
esac

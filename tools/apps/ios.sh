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
app=$note.app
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
spoken() { sim 90 spawn defaults read -g AppleLanguages | tr -d ' \n'; }
# A língua que a PACE escolheu ao abrir, tal como a página a guardou (em UTF-16).
chosen() {
  local base; base=$(find "$1/Library/WebKit" -name localstorage.sqlite3 | head -1)
  [ -n "$base" ] || return 0
  case $(sqlite3 -readonly "$base" "select hex(value) from ItemTable where key='pace.idioma'") in
    70007400) echo pt ;; 65006E00) echo en ;; 65007300) echo es ;; 66007200) echo fr ;;
  esac
}

case $1 in
  ligar)
    # Um iPhone dos normais, na versão mais nova que este Xcode conhece. Há mais novas
    # instaladas, e há uma que só traz o que dobra.
    phone=$(xcrun simctl list -j | node -e '
      const { devices, runtimes } = JSON.parse(require("fs").readFileSync(0, "utf8"));
      const known = Number(process.argv[1]);
      const plain = ({ name, isAvailable }) => isAvailable && /^iPhone \d+e?$/.test(name);
      const system = runtimes
        .filter(({ name, version, isAvailable }) => isAvailable && /^iOS/.test(name) && parseFloat(version) <= known)
        .filter(({ identifier }) => (devices[identifier] ?? []).some(plain))
        .at(-1);
      const phone = devices[system.identifier].filter(plain).at(-1);
      console.error(`${phone.name}, ${system.name}`);
      console.log(phone.udid);' "$(xcrun --sdk iphonesimulator --show-sdk-version)")
    echo "$phone" > "$note"
    sim 600 bootstatus -b | tail -1
    # Um telemóvel em português. Só depois de ligado, que ao ligar ele escreve por cima. Não
    # se religa: aqui isso encrava, e cada app lê a língua quando abre.
    sim 90 spawn defaults write -g AppleLanguages -array pt-PT
    sim 90 spawn defaults write -g AppleLocale -string pt_PT
    echo "línguas do telemóvel: $(spoken)"
    ;;
  instalar)
    sim 240 install "$2"
    echo "$2" > "$app"
    ;;
  abrir)
    start
    sleep 20
    shot "$2" 01-primeira-abertura
    data=$(files)
    (cd "$data" && find . -path '*dados*' -type f) | grep . || { echo '✗ a app não escreveu nada'; exit 1; }
    language=$(chosen "$data")
    echo "a PACE abriu em: ${language:-não sei}"
    [ "$language" = pt ] && exit 0
    # É do telemóvel ou da app? Nova, e com a língua dita só a ela, como nas Definições do iPhone.
    sim 90 uninstall "$id"
    sim 240 install "$(cat "$app")"
    start -AppleLanguages '(pt-PT)' -AppleLocale pt_PT
    sleep 20
    shot "$2" 01-so-a-app-em-portugues
    language=$(chosen "$(files)")
    echo "com a língua dita só à app, abriu em: ${language:-não sei}"
    [ "$language" = pt ] || { echo '✗ num iPhone em português, a PACE não abriu em português'; exit 1; }
    echo '::warning::A língua do telemóvel simulado não chegou à app; dita só à app, chegou.'
    ;;
  dados)
    data=$(files)
    place=$(find "$data" -name prova.txt | head -1)
    node -e '
      const fs = require("fs"); const [, demo, folder] = process.argv;
      const { key, value } = JSON.parse(fs.readFileSync(demo, "utf8"));
      fs.writeFileSync(`${folder}/${key}.a.json`, JSON.stringify({ n: 999, v: value }));
    ' "$2" "$(dirname "$place")"
    start
    sleep 15
    shot "$3" 02-hoje
    ;;
  registo)
    limit 60 xcrun simctl spawn "$phone" launchctl list | grep "$id" || { echo '✗ a app fechou-se sozinha'; exit 1; }
    echo '✓ abriu, escreveu e voltou a abrir com dados'
    ;;
esac

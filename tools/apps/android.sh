#!/usr/bin/env bash
# Liga um Android simulado e experimenta lá a app.
#
#   tools/apps/android.sh <versão do Android> <app.apk> <lojas.apk> <dados.json> <pasta das capturas>
#
# O emulador às vezes vai abaixo sozinho, e isso não diz nada da PACE: recomeça-se
# num telemóvel novo. Se ele ficou de pé e a prova falhou, a culpa é nossa.
set -euo pipefail

api=$1 apk=$2 store=$3 demo=$4 folder=$5
sdk="$ANDROID_HOME/cmdline-tools/latest/bin"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
# O avdmanager e o emulador não procuram os telemóveis na mesma pasta.
export ANDROID_AVD_HOME="$HOME/.android/avd"
mkdir -p "$ANDROID_AVD_HOME"

images=$("$sdk/sdkmanager" --list 2> /dev/null | grep -oE "system-images;android-$api(\.[0-9]+)?;google_apis(_playstore|_ps16k)?;x86_64" | sort -Vu)
image=$(head -1 <<< "$images")
echo "$image"
(yes || true) 2> /dev/null | "$sdk/sdkmanager" emulator platform-tools "$image" > /dev/null

# O emulador do 35 e do 36 rebenta quando é ele a desenhar. Com o desenho feito dentro do
# próprio Android, aguenta-se. O 37 dá-se bem com a primeira.
host='-gpu swiftshader_indirect -feature -Vulkan'
guest='-gpu guest -cores 3'
if [ "$api" -ge 37 ]; then ways=("$host" "$guest" "$host"); else ways=("$guest" "$guest" "$host"); fi
for try in 1 2 3; do
  echo no | "$sdk/avdmanager" create avd --force -n pace -k "$image" -d pixel_7 > /dev/null 2>&1
  emulator -avd pace -no-window -no-audio -no-boot-anim -no-snapshot -no-metrics -memory 4096 \
    ${ways[$try - 1]} > emulator.log 2>&1 &
  phone=$!
  for _ in $(seq 120); do
    [ "$(adb shell getprop sys.boot_completed 2> /dev/null)" = 1 ] && break
    kill -0 "$phone" 2> /dev/null || break
    sleep 2
  done
  rm -rf "$folder"
  result=0
  node tools/apps/android.mjs "$apk" "$demo" "$folder" "$store" || result=$?
  [ "$result" = 0 ] && { echo "✓ ligado com: ${ways[$try - 1]}"; kill "$phone"; exit 0; }
  if kill -0 "$phone" 2> /dev/null && adb shell true 2> /dev/null; then
    adb logcat -d -b crash | tail -40
    exit "$result"
  fi
  echo "::warning::O emulador foi abaixo na tentativa $try"
  echo "ligado com: ${ways[$try - 1]}"
  tail -5 emulator.log
  if kill -0 "$phone" 2> /dev/null; then echo 'o emulador ainda corre, mas não responde'; adb devices; kill -9 "$phone" || true; fi
  ended=0; wait "$phone" 2> /dev/null || ended=$?
  echo "acabou com $ended (139 rebentou, 137 foi morto)"
  sudo dmesg 2> /dev/null | grep -iE 'oom|killed process|segfault|qemu' | tail -5 || true
  free -m | head -2
  adb kill-server || true
done
echo '✗ o emulador foi abaixo três vezes: não chegou a haver prova'
exit 1

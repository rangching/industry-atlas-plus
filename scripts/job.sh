#!/bin/bash
# 在目前資料夾建置、開預覽、執行一項工作（本機與遠端共用）。用法：job.sh <埠> near <輸出名> <欄數> <工作.json> ｜ job.sh <埠> check [slug…]
export PATH="$HOME/.local/bin:$PATH:/opt/homebrew/bin:/usr/local/bin"
P=$1; T=$2; shift 2; L=.shots/log-$P; mkdir -p .shots; U=http://localhost:$P/industry-atlas-plus; rc=0
show() { echo "✗ $1"; tail -n 8 "$2"; }
if [ "$T" = check ]; then
  npm test > $L-test.txt 2>&1 & a=$!; npx tsc --noEmit > $L-tsc.txt 2>&1 & b=$!; npm run check:data > $L-data.txt 2>&1 & c=$!
  wait $a && echo "✓ 單元測試" || { show 單元測試 $L-test.txt; rc=1; }; wait $b && echo "✓ 型別" || { show 型別 $L-tsc.txt; rc=1; }; wait $c && echo "✓ 資料" || { show 資料 $L-data.txt; rc=1; }
fi
npm run build > $L-build.txt 2>&1 || { show 建置 $L-build.txt; exit 1; }
npx vite preview --port $P --strictPort > $L-preview.txt 2>&1 & S=$!; trap 'kill $S 2>/dev/null' EXIT
for i in $(seq 50); do curl -sf -o /dev/null $U/ && break; kill -0 $S 2>/dev/null || { show 預覽伺服器 $L-preview.txt; exit 1; }; sleep .2; done
case $T in near) node scripts/near.mjs "$1" "$2" "$3" $U || rc=1 ;; check) node scripts/check_site.mjs "$@" --base=$U || rc=1 ;; *) echo "不認得 $T"; rc=2 ;; esac
exit $rc

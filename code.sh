#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
echo "เปิด http://localhost:8000 แล้วตั้ง โหมดตัดสินใจ = Engine เท่านั้น และ เครื่องยนต์ = Stockfish WASM"
python3 -m http.server 8000

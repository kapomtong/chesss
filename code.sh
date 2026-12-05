mkdir sf && cd sf
npm pack stockfish@16.0.0
tar -xzf stockfish-16.0.0.tgz
cp package/src/stockfish-nnue-16-single.js .
cp package/src/stockfish-nnue-16-single.wasm .
python -m http.server 8000

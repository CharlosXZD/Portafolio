#!/bin/sh
# Rebuilds ../gravity-physics.js (the C++ physics as WebAssembly, wasm embedded in the JS).
# Needs Emscripten: brew install emscripten
set -e
cd "$(dirname "$0")"
em++ -O2 gs_api.cpp simulation.cpp body.cpp physics.cpp \
  -o ../gravity-physics.js \
  -s MODULARIZE=1 -s EXPORT_ES6=1 -s ENVIRONMENT=web,node -s SINGLE_FILE=1 \
  -s EXPORT_NAME=createGravityPhysics \
  -s ALLOW_MEMORY_GROWTH=0 -s INITIAL_MEMORY=1048576 \
  -s EXPORTED_RUNTIME_METHODS='["cwrap","HEAPF32"]' \
  -s EXPORTED_FUNCTIONS='["_malloc","_free"]'
echo "built ../gravity-physics.js"

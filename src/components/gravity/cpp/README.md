# Gravity Sandbox physics (C++ compiled to WebAssembly)

`body.cpp`, `physics.cpp`, `simulation.cpp` and their headers are **unmodified copies** of the
ECE 270 final project: https://github.com/CharlosXZD/ECE270_Gravity_Sandbox

Licensed under Creative Commons Attribution-NonCommercial 4.0 (CC BY-NC 4.0), see `LICENSE`.
This folder is covered by that license, not by the MIT license of the rest of this repository.

`gs_api.cpp` is the only new C++ file. It wraps the physics in a small C interface, doing what
`ofApp.cpp` does around it (build the system, step it, keep trails, reset the energy baseline).
Drawing and input are in `../GravitySandbox.jsx`.

Rebuild `../gravity-physics.js` with `./build.sh` (needs Emscripten). `verify.mjs` checks the
WebAssembly build against the numbers in the project report.

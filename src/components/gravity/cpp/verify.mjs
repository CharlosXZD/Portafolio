// Checks the WebAssembly build against the report's test 1 (Sun + Earth, 100 years, h = 0.01).
// Run: node src/components/gravity/cpp/verify.mjs
import createGravityPhysics from '../gravity-physics.js'

const m = await createGravityPhysics()
const test = m.cwrap('gs_test_sun_earth', null, ['number', 'number', 'number', 'number'])
const out = m._malloc(12)
const names = ['', 'Euler', 'Verlet', 'RK4']
for (let method = 1; method <= 3; method++) {
  test(method, 0.01, 10000, out)
  const [d, dE, dL] = m.HEAPF32.subarray(out / 4, out / 4 + 3)
  console.log(`${names[method].padEnd(7)} dist=${d.toFixed(6)}  dE/E=${dE.toExponential(3)}  dL/L=${dL.toExponential(3)}`)
}

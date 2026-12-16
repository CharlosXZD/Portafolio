import { useCallback, useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'framer-motion'

/*
 * The Gravity Sandbox simulator in the browser.
 * The physics is the original C++ (simulation.cpp, body.cpp, physics.cpp) compiled to
 * WebAssembly, see ./cpp. Everything here (drawing, mouse, keyboard, panel) is a web
 * rewrite of ofApp.cpp, with the same constants, colors, keys and behavior.
 */

const H = 0.002 // time step in years, as in the app
const NAMES = ['Sun', 'Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn']
const COLORS = [
  [255, 220, 0],
  [170, 170, 170],
  [230, 190, 120],
  [70, 130, 255],
  [220, 80, 50],
  [210, 150, 100],
  [235, 215, 150],
]
const RADII = [10, 3, 4, 4, 3, 8, 7]
const METHODS = ['', 'Euler', 'Verlet', 'RK4']
const MONO = '12px ui-monospace, SFMono-Regular, Menlo, monospace'

const mapRange = (v, a1, b1, a2, b2) => a2 + ((v - a1) / (b1 - a1)) * (b2 - a2)

const KEYS = {
  '+': '+',
  '=': '+',
  '-': '-',
  0: '0',
  u: 'u',
  1: '1',
  2: '2',
  3: '3',
  ' ': ' ',
  '[': '[',
  ']': ']',
  z: 'z',
  s: 's',
  d: 'd',
  c: 'c',
  r: 'r',
  t: 't',
  ArrowRight: 'right',
  ArrowLeft: 'left',
  ArrowUp: 'up',
  ArrowDown: 'down',
}

const API = [
  ['reset', null, []],
  ['advance', null, ['number', 'number']],
  ['set_method', null, ['number']],
  ['method', 'number', []],
  ['count', 'number', []],
  ['time', 'number', []],
  ['double_mass', null, ['number']],
  ['halve_mass', null, ['number']],
  ['remove', null, ['number']],
  ['restore', null, ['number']],
  ['drift_energy', 'number', []],
  ['drift_momentum', 'number', []],
  ['active', 'number', ['number']],
  ['x', 'number', ['number']],
  ['y', 'number', ['number']],
  ['vx', 'number', ['number']],
  ['vy', 'number', ['number']],
  ['mass', 'number', ['number']],
  ['mass0', 'number', ['number']],
  ['trail_count', 'number', ['number']],
  ['trail_x_ptr', 'number', ['number']],
  ['trail_y_ptr', 'number', ['number']],
]

function Btn({ label, hint, onClick, pressed, wide, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={pressed}
      title={hint ? `${label} (${hint})` : label}
      className={`pressable rounded-full px-3 py-2 text-xs font-medium ring-1 ring-inset transition-colors ${
        pressed
          ? 'bg-white text-neutral-900 ring-white'
          : 'bg-white/[0.04] text-white/85 ring-white/15 hover:bg-white/10'
      } ${wide ? 'col-span-2' : ''}`}
    >
      {children}
    </button>
  )
}

const KEY_HELP = [
  ['Click', 'select a body'],
  ['+ / -', 'double / halve mass'],
  ['0 / u', 'remove / restore body'],
  ['1 2 3', 'Euler, Verlet, RK4'],
  ['Space', 'pause'],
  ['[ / ]', 'slower / faster'],
  ['z', 'inner / outer view'],
  ['s / d', 'zoom in / out'],
  ['arrows', 'move view'],
  ['c', 'center view'],
  ['t', 'soft reset'],
  ['r', 'reset all'],
]

export default function GravitySandbox({ poster, posterAlt }) {
  const reduce = useReducedMotion()
  const wrapRef = useRef(null)
  const canvasRef = useRef(null)
  const physics = useRef(null)
  const st = useRef({
    R: 12,
    camX: 0,
    camY: 0,
    substeps: 8,
    paused: false,
    selected: 0,
    px: [],
    py: [],
    drawR: [],
    w: 0,
    h: 0,
  })
  const [status, setStatus] = useState('loading')
  const [ui, setUi] = useState(null)

  // Everything the panel shows, read from the simulation.
  const snapshot = useCallback(() => {
    const p = physics.current
    if (!p) return null
    const s = st.current
    const i = s.selected
    const dx = p.x(i) - p.x(0)
    const dy = p.y(i) - p.y(0)
    const dvx = p.vx(i) - p.vx(0)
    const dvy = p.vy(i) - p.vy(0)
    const dist = Math.hypot(dx, dy)
    const removed = []
    for (let k = 0; k < p.count(); k++) if (!p.active(k)) removed.push(NAMES[k])
    return {
      name: NAMES[i],
      mass: p.mass(i),
      method: p.method(),
      paused: s.paused,
      substeps: s.substeps,
      radius: s.drawR[i] ?? 0,
      dist,
      speed: Math.hypot(dvx, dvy),
      omega: dist > 0 ? (dx * dvy - dy * dvx) / (dist * dist) : 0,
      removed,
    }
  }, [])

  // Load the WebAssembly physics only when this component mounts.
  useEffect(() => {
    let dead = false
    import('./gravity-physics.js')
      .then((mod) => mod.default())
      .then((m) => {
        if (dead) return
        const p = { m }
        for (const [name, ret, args] of API) p[name.replace(/_(\w)/g, (_, c) => c.toUpperCase())] = m.cwrap(`gs_${name}`, ret, args)
        p.reset()
        physics.current = p
        st.current.paused = !!reduce
        setUi(snapshot())
        setStatus('ready')
      })
      .catch(() => !dead && setStatus('error'))
    return () => {
      dead = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const act = useCallback(
    (key) => {
      const p = physics.current
      if (!p) return
      const s = st.current
      const sel = s.selected
      switch (key) {
        case '+': p.doubleMass(sel); break
        case '-': p.halveMass(sel); break
        case '0': p.remove(sel); break
        case 'u': p.restore(sel); break
        case '1': p.setMethod(1); break
        case '2': p.setMethod(2); break
        case '3': p.setMethod(3); break
        case ' ': s.paused = !s.paused; break
        case '[': if (s.substeps > 1) s.substeps -= 1; break
        case ']': if (s.substeps < 40) s.substeps += 1; break
        case 'z': s.R = s.R < 5 ? 10.8 : 1.8; break
        // The app has no lower zoom limit; the web version stops at 0.5 so the view cannot flip.
        case 's': s.R = s.R > 1 ? s.R - 1 : Math.max(0.5, s.R - 0.5); break
        case 'd': if (s.R < 50) s.R += 1; break
        case 'right': s.camX += 0.1 * s.R; break
        case 'left': s.camX -= 0.1 * s.R; break
        case 'up': s.camY += 0.1 * s.R; break
        case 'down': s.camY -= 0.1 * s.R; break
        case 'c': s.camX = 0; s.camY = 0; break
        case 'r':
          p.reset()
          s.R = 12
          s.substeps = 8
          s.selected = 0
          s.paused = false
          s.camX = 0
          s.camY = 0
          break
        case 't':
          p.reset()
          s.selected = 0
          s.paused = false
          s.camX = 0
          s.camY = 0
          break
        default: return
      }
      setUi(snapshot())
    },
    [snapshot],
  )

  const onKeyDown = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const key = KEYS[e.key]
    if (!key) return
    e.preventDefault()
    act(key)
  }

  // Animation loop: runs only while ready and on screen.
  useEffect(() => {
    if (status !== 'ready') return
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const p = physics.current
    const s = st.current
    let raf
    let last = performance.now()
    let acc = 0
    let lastUi = 0
    let visible = false

    const resize = () => {
      const r = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(r.width * dpr)
      canvas.height = Math.round(r.height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      s.w = r.width
      s.h = r.height
    }
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting))
    io.observe(canvas)
    resize()

    const draw = () => {
      const { w, h, R, camX, camY } = s
      const toX = (x) => mapRange(x, camX - (R * w) / h, camX + (R * w) / h, 0, w)
      const toY = (y) => mapRange(y, camY - R, camY + R, h, 0)
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, w, h)
      const heap = p.m.HEAPF32
      const n = p.count()
      for (let i = 0; i < n; i++) {
        const [cr, cg, cb] = COLORS[i]
        if (p.active(i)) {
          s.px[i] = toX(p.x(i))
          s.py[i] = toY(p.y(i))
          const r = Math.min(40, Math.max(2, RADII[i] * Math.cbrt(p.mass(i) / p.mass0(i))))
          s.drawR[i] = r
          ctx.fillStyle = `rgb(${cr},${cg},${cb})`
          ctx.beginPath()
          ctx.arc(s.px[i], s.py[i], r, 0, Math.PI * 2)
          ctx.fill()
          if (i === s.selected) {
            ctx.strokeStyle = '#fff'
            ctx.lineWidth = 1
            ctx.beginPath()
            ctx.arc(s.px[i], s.py[i], r + 4, 0, Math.PI * 2)
            ctx.stroke()
          }
        }
        const count = p.trailCount(i)
        if (count > 1) {
          const tx = heap.subarray(p.trailXPtr(i) / 4, p.trailXPtr(i) / 4 + count)
          const ty = heap.subarray(p.trailYPtr(i) / 4, p.trailYPtr(i) / 4 + count)
          ctx.lineWidth = 1
          for (let k = 1; k < count; k++) {
            ctx.strokeStyle = `rgba(${cr},${cg},${cb},${(mapRange(k, 0, count, 0, 200) / 255).toFixed(3)})`
            ctx.beginPath()
            ctx.moveTo(toX(tx[k - 1]), toY(ty[k - 1]))
            ctx.lineTo(toX(tx[k]), toY(ty[k]))
            ctx.stroke()
          }
        }
      }
      // Readout, same lines as the app.
      const yps = s.paused ? 0 : s.substeps * H * 60
      ctx.font = MONO
      ctx.fillStyle = '#fff'
      ctx.textBaseline = 'alphabetic'
      ctx.fillText(`t = ${p.time().toFixed(2)} yr   ${METHODS[p.method()]}   h = ${H.toFixed(3)}`, 10, 20)
      ctx.fillText(`dE/E = ${p.driftEnergy().toFixed(7)}   dL/L = ${p.driftMomentum().toFixed(7)}`, 10, 38)
      ctx.fillText(`Sim speed: ${yps.toFixed(2)} yr/s`, 10, 56)
      ctx.fillText(`Substeps:  ${s.substeps}  (${(s.substeps * H).toFixed(3)} yr/frame)`, 10, 74)
      const removed = []
      for (let i = 0; i < n; i++) if (!p.active(i)) removed.push(NAMES[i])
      if (removed.length) {
        ctx.fillStyle = 'rgb(255,165,0)'
        ctx.fillText(`removed or ejected: ${removed.join(', ')}`, 10, h - 20)
      }
    }

    const frame = (now) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      if (!visible) return
      if (!s.paused) {
        // One simulation frame per 1/60 s, like the app, whatever the display refresh rate.
        acc += dt * 60
        const frames = Math.min(3, Math.floor(acc))
        acc -= Math.floor(acc)
        for (let f = 0; f < frames; f++) p.advance(s.substeps, H)
      }
      draw()
      if (now - lastUi > 120) {
        lastUi = now
        setUi(snapshot())
      }
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
    }
  }, [status, snapshot])

  const onPointerDown = (e) => {
    wrapRef.current?.focus({ preventScroll: true })
    const p = physics.current
    if (!p) return
    const s = st.current
    const rect = canvasRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    let best = 18
    let found = -1
    for (let i = 0; i < p.count(); i++) {
      if (p.active(i)) {
        const d = Math.hypot(x - s.px[i], y - s.py[i])
        if (d < best) {
          best = d
          found = i
        }
      }
    }
    if (found !== -1) {
      s.selected = found
      setUi(snapshot())
    }
  }

  const panel = 'rounded-[1.25rem] bg-white/[0.04] p-4 ring-1 ring-white/10'

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <div
        ref={wrapRef}
        tabIndex={0}
        onKeyDown={onKeyDown}
        aria-label="Gravity Sandbox simulator. Click it, then use the keyboard controls listed beside it."
        className="relative overflow-hidden rounded-[1.75rem] bg-black ring-1 ring-white/10 outline-none focus-visible:ring-2 focus-visible:ring-white/50"
      >
        <div className="relative aspect-square w-full sm:aspect-[16/10]">
          <canvas
            ref={canvasRef}
            role="img"
            aria-label="The Sun and six planets orbiting, with fading trails"
            onPointerDown={onPointerDown}
            className="absolute inset-0 h-full w-full cursor-crosshair touch-manipulation"
          />
          {status !== 'ready' && (
            <div className="absolute inset-0">
              {poster && <img src={poster} alt={posterAlt} className="h-full w-full object-cover object-left opacity-40" />}
              <p className="absolute inset-0 flex items-center justify-center text-sm text-white/80">
                {status === 'error' ? 'The simulator could not load in this browser.' : 'Loading the simulator…'}
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-3 text-white">
        <div className={panel}>
          <p className="text-eyebrow text-white/55">Selected</p>
          <p className="mt-1 text-xl font-semibold" style={{ letterSpacing: '-0.02em' }}>
            {ui?.name ?? 'Sun'}
          </p>
          <p className="mt-1 font-mono text-xs text-white/70">
            Mass: {ui ? ui.mass.toFixed(9) : '…'} solar masses
          </p>
        </div>

        <div className={panel}>
          <p className="text-eyebrow text-white/55">Method</p>
          <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label="Numerical method">
            {[1, 2, 3].map((m) => (
              <Btn key={m} label={METHODS[m]} hint={String(m)} pressed={ui?.method === m} onClick={() => act(String(m))}>
                {METHODS[m]}
              </Btn>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <Btn label={ui?.paused ? 'Play' : 'Pause'} hint="Space" onClick={() => act(' ')}>{ui?.paused ? 'Play' : 'Pause'}</Btn>
            <Btn label="Slower" hint="[" onClick={() => act('[')}>Slower</Btn>
            <Btn label="Faster" hint="]" onClick={() => act(']')}>Faster</Btn>
            <Btn label="Zoom in" hint="s" onClick={() => act('s')}>Zoom +</Btn>
            <Btn label="Zoom out" hint="d" onClick={() => act('d')}>Zoom −</Btn>
            <Btn label="Inner or outer view" hint="z" onClick={() => act('z')}>View</Btn>
          </div>
          <div className="mt-3 grid grid-cols-4 gap-2">
            <Btn label="Double the mass" hint="+" onClick={() => act('+')}>×2</Btn>
            <Btn label="Halve the mass" hint="-" onClick={() => act('-')}>÷2</Btn>
            <Btn label="Remove the body" hint="0" onClick={() => act('0')}>Remove</Btn>
            <Btn label="Restore the body" hint="u" onClick={() => act('u')}>Restore</Btn>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <Btn label="Center the view" hint="c" onClick={() => act('c')}>Center</Btn>
            <Btn label="Soft reset" hint="t" onClick={() => act('t')}>Soft reset</Btn>
            <Btn label="Reset everything" hint="r" onClick={() => act('r')}>Reset</Btn>
          </div>
        </div>

        <div className={panel}>
          <p className="text-eyebrow text-white/55">Info</p>
          <dl className="mt-2 space-y-1 font-mono text-xs text-white/75">
            <div className="flex justify-between"><dt>Radius</dt><dd>{ui ? ui.radius.toFixed(1) : '…'} px</dd></div>
            <div className="flex justify-between"><dt>Distance</dt><dd>{ui ? ui.dist.toFixed(3) : '…'} AU</dd></div>
            <div className="flex justify-between"><dt>Speed</dt><dd>{ui ? ui.speed.toFixed(3) : '…'} AU/yr</dd></div>
            <div className="flex justify-between"><dt>Ang. vel.</dt><dd>{ui ? ui.omega.toFixed(3) : '…'} rad/yr</dd></div>
          </dl>
        </div>

        <details className={`${panel} text-xs text-white/70`}>
          <summary className="cursor-pointer text-eyebrow text-white/55">Keyboard</summary>
          <p className="mt-3 text-white/60">Click the simulator first so it receives the keys.</p>
          <dl className="mt-2 space-y-1 font-mono">
            {KEY_HELP.map(([k, v]) => (
              <div key={k} className="flex gap-3"><dt className="w-14 shrink-0 text-white/90">{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>
        </details>
      </div>
    </div>
  )
}

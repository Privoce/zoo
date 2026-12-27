import { parse } from './acorn.js'

// This same interpreter runs in the gallery, the offline sketch and the PR validator.
// Acorn only parses. The artist gets arithmetic slots and a bounded list of drawing
// commands, never a reference to a browser object, callable value or the p5 instance.
export function createCharacterRuntime(parse) {
  const cache = new Map()
  const functions = {
    sin: 1,
    cos: 1,
    tan: 1,
    abs: 1,
    sqrt: 1,
    floor: 1,
    ceil: 1,
    round: 1,
    atan2: 2,
    pow: 2,
    min: [2, 8],
    max: [2, 8],
    noise: [1, 3],
    lerp: 3,
    map: 5,
    constrain: 3,
    dist: 4,
    radians: 1,
  }
  const draw = {
    push: 0,
    pop: 0,
    translate: 2,
    rotate: 1,
    scale: [1, 2],
    fill: [1, 4],
    stroke: [1, 4],
    noFill: 0,
    noStroke: 0,
    strokeWeight: 1,
    circle: 3,
    ellipse: [3, 4],
    line: 4,
    point: 2,
    rect: [4, 8],
    square: [3, 7],
    triangle: 6,
    quad: 8,
    arc: 6,
    bezier: 8,
    curve: 8,
    beginShape: 0,
    endShape: [0, 1],
    vertex: 2,
    curveVertex: 2,
    bezierVertex: 6,
    quadraticVertex: 4,
  }
  const ops = {
    '+': (a, b) => a + b,
    '-': (a, b) => a - b,
    '*': (a, b) => a * b,
    '/': (a, b) => a / b,
    '%': (a, b) => a % b,
    '**': (a, b) => a ** b,
    '<': (a, b) => a < b,
    '<=': (a, b) => a <= b,
    '>': (a, b) => a > b,
    '>=': (a, b) => a >= b,
    '===': (a, b) => a === b,
    '!==': (a, b) => a !== b,
  }
  const constants = {
    PI: Math.PI,
    TWO_PI: 2 * Math.PI,
    HALF_PI: Math.PI / 2,
    QUARTER_PI: Math.PI / 4,
    TAU: 2 * Math.PI,
  }
  function check(ok, node) {
    if (!ok) throw Error('Invalid p5 character' + (node?.loc ? ' · line ' + node.loc.start.line : ''))
  }
  const member = (n, object) =>
    n?.type === 'MemberExpression' &&
    !n.computed &&
    !n.optional &&
    n.object.type === 'Identifier' &&
    n.object.name === object &&
    n.property.type === 'Identifier' &&
    n.property.name
  function call(n, allowed) {
    const key = member(n.callee, 'p')
    check(n.type === 'CallExpression' && !n.optional && key && Object.hasOwn(allowed, key), n)
    const count = allowed[key]
    const len = n.arguments.length
    check(Array.isArray(count) ? len >= count[0] && len <= count[1] : len === count, n)
    return key
  }
  function compileCharacter(source) {
    check(typeof source === 'string' && source.length <= 8192)
    if (cache.has(source)) return cache.get(source)
    check(
      new TextEncoder().encode(source).length <= 8192 &&
        !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ud800-\udfff\ufffe\uffff]/u.test(source) &&
        !/<\/script/i.test(source) &&
        !/^\/\/ ZOO:PLAYER/m.test(source),
    )
    const program = parse(source, { ecmaVersion: 2022, sourceType: 'module', locations: true })
    const fn = program.body[0]
    check(
      program.body.length === 1 &&
        fn.type === 'FunctionDeclaration' &&
        fn.id.name === 'drawAnimal' &&
        !fn.async &&
        !fn.generator &&
        fn.params.length === 2 &&
        fn.params.every((v, i) => v.type === 'Identifier' && v.name === ['p', 'z'][i]),
      fn,
    )
    const inputs = new Set()
    let slots = 0,
      budget = 0,
      commands = 0,
      geometry = 0
    function expr(n, vars, weight, depth = 0) {
      check(n && depth < 48 && (budget += weight) <= 16000, n)
      const sub = (v) => expr(v, vars, weight, depth + 1)
      if (n.type === 'Literal' && Number.isFinite(n.value)) return () => n.value
      if (n.type === 'Identifier') {
        const v = vars.get(n.name)
        check(v, n)
        return (env) => env.slots[v.index]
      }
      const input = member(n, 'z')
      if (input && ['t', 'step', 'gazeX', 'gazeY', 'joy'].includes(input)) {
        inputs.add(input)
        return (env) => env.z[input]
      }
      const c = member(n, 'p')
      if (c && Object.hasOwn(constants, c)) return () => constants[c]
      if (n.type === 'UnaryExpression') {
        const v = sub(n.argument)
        if (n.operator === '-') return (e) => -v(e)
        if (n.operator === '+') return (e) => +v(e)
        if (n.operator === '!') return (e) => !v(e)
      }
      if (n.type === 'BinaryExpression' && Object.hasOwn(ops, n.operator)) {
        const op = ops[n.operator],
          left = sub(n.left),
          right = sub(n.right)
        return (e) => op(left(e), right(e))
      }
      if (n.type === 'LogicalExpression' && ['&&', '||'].includes(n.operator)) {
        const left = sub(n.left),
          right = sub(n.right)
        return n.operator === '&&' ? (e) => left(e) && right(e) : (e) => left(e) || right(e)
      }
      if (n.type === 'ConditionalExpression') {
        const test = sub(n.test),
          yes = sub(n.consequent),
          no = sub(n.alternate)
        return (e) => (test(e) ? yes(e) : no(e))
      }
      const key = call(n, functions)
      const args = n.arguments.map(sub)
      // Long-running clocks can exceed the much smaller drawing-coordinate budget.
      return (e) => e.p[key](...args.map((a) => number(a(e), 1e12)))
    }
    function declare(id, vars, mutable = false) {
      check(id.type === 'Identifier' && !['p', 'z', 'drawAnimal'].includes(id.name) && !vars.has(id.name), id)
      const index = slots++
      vars.set(id.name, { index, mutable })
      return index
    }
    function block(body, outer, weight = 1, depth = 0) {
      check(depth < 20 && weight <= 400)
      const vars = new Map(outer)
      const steps = []
      const val = (n) => expr(n, vars, weight)
      const branch = (n) => block(n.type === 'BlockStatement' ? n.body : [n], vars, weight, depth + 1)
      let stack = 0
      for (const n of body) {
        check((budget += weight) <= 16000, n)
        if (n.type === 'VariableDeclaration' && ['const', 'let'].includes(n.kind)) {
          for (const d of n.declarations) {
            const v = val(d.init),
              index = declare(d.id, vars, n.kind === 'let')
            steps.push((e) => {
              e.slots[index] = v(e)
            })
          }
        } else if (n.type === 'ForStatement') {
          const { init, test, update } = n,
            d = init?.declarations?.[0]
          check(
            init?.kind === 'let' &&
              init.declarations.length === 1 &&
              d.init?.type === 'Literal' &&
              d.init.value === 0 &&
              test?.type === 'BinaryExpression' &&
              test.operator === '<' &&
              test.left.type === 'Identifier' &&
              test.left.name === d.id.name &&
              test.right.type === 'Literal' &&
              Number.isInteger(test.right.value) &&
              test.right.value > 0 &&
              test.right.value <= 128 &&
              update?.type === 'UpdateExpression' &&
              update.operator === '++' &&
              update.argument.type === 'Identifier' &&
              update.argument.name === d.id.name &&
              n.body.type === 'BlockStatement',
            n,
          )
          const count = test.right.value,
            inner = new Map(vars),
            index = declare(d.id, inner)
          const loop = block(n.body.body, inner, weight * count, depth + 1)
          steps.push((e) => {
            for (let i = 0; i < count; i++) {
              e.slots[index] = i
              loop(e)
            }
          })
        } else if (n.type === 'IfStatement') {
          const condition = val(n.test),
            yes = branch(n.consequent),
            no = n.alternate && branch(n.alternate)
          steps.push((e) => (condition(e) ? yes(e) : no?.(e)))
        } else {
          check(n.type === 'ExpressionStatement', n)
          const a = n.expression
          if (a.type === 'AssignmentExpression') {
            const slot = vars.get(a.left.name)
            check(
              a.left.type === 'Identifier' && slot?.mutable && ['=', '-=', '+=', '*=', '/='].includes(a.operator),
              a,
            )
            const op = ops[a.operator[0]],
              right = val(a.right)
            steps.push((e) => {
              e.slots[slot.index] = op ? op(e.slots[slot.index], right(e)) : right(e)
            })
            continue
          }
          const key = call(a, draw)
          check((commands += weight) <= 400, a)
          if (key === 'push') check(++stack <= 12, a)
          if (key === 'pop') check(--stack >= 0, a)
          if (
            [
              'ellipse',
              'circle',
              'rect',
              'square',
              'line',
              'point',
              'arc',
              'triangle',
              'quad',
              'bezier',
              'curve',
              'endShape',
            ].includes(key)
          )
            geometry++
          const args = a.arguments.map((arg) => {
            if (key === 'endShape') {
              check(member(arg, 'p') === 'CLOSE', arg)
              return (e) => e.p.CLOSE
            }
            if ((key === 'fill' || key === 'stroke') && a.arguments.length === 1) {
              if (member(arg, 'z') === 'color') return (e) => e.z.color
              if (typeof arg.value === 'string' && /^#[a-f0-9]{6}([a-f0-9]{2})?$/i.test(arg.value))
                return () => arg.value
            }
            const v = val(arg)
            return (e) => number(v(e))
          })
          steps.push((e) => {
            if (key === 'beginShape') {
              check(!e.shape)
              e.shape = true
              e.vertices = 0
            }
            if (['vertex', 'curveVertex', 'bezierVertex', 'quadraticVertex'].includes(key)) {
              check(e.shape && (!['bezierVertex', 'quadraticVertex'].includes(key) || e.vertices > 0))
              e.vertices++
            }
            if (key === 'endShape') {
              check(e.shape && e.vertices > 0)
              e.shape = false
            }
            const values = args.map((arg) => arg(e))
            if (key === 'push') e.scales.push(e.scale)
            if (key === 'pop') e.scale = e.scales.pop()
            if (key === 'scale') {
              e.scale *= Math.max(...values.map(Math.abs))
              check(e.scale <= 100)
            }
            if (key === 'strokeWeight') check(values[0] >= 0 && values[0] <= 100)
            e.commands.push([key, values])
          })
        }
      }
      check(stack === 0)
      return (e) => {
        for (const step of steps) step(e)
      }
    }
    const run = block(fn.body.body, new Map())
    check(geometry > 0)
    const frame = (p, z) => {
      const env = { p, z, slots: new Array(slots), commands: [], shape: false, scales: [], scale: 1 }
      run(env)
      check(!env.shape)
      return env.commands
    }
    // A custom sketch replaces the whole template. Supply only the reactions
    // its author left out, without changing the saved drawing or its hit area.
    const breathe = !inputs.has('t')
    const look = !inputs.has('gazeX') && !inputs.has('gazeY')
    const react = !inputs.has('joy')
    if (breathe || look || react) frame.motion = Object.freeze({ breathe, look, react })
    if (cache.size >= 96) cache.delete(cache.keys().next().value)
    cache.set(source, frame)
    return frame
  }
  function number(v, limit = 10000) {
    check(Number.isFinite(v) && Math.abs(v) <= limit)
    return v
  }
  const clamp = (v) => Math.max(-1, Math.min(1, v))
  // Also included in standalone p5 exports. Keep the base of the drawing
  // nearly still as it breathes, using Zoo's clock and distance-adjusted gaze.
  function sketchMotion(p, z, { breathe, look, react }) {
    const breath = breathe ? Math.sin(z.t * 1.2) : 0
    const lift = react ? z.joy : 0
    const dx = look ? z.gazeX * 1.8 : 0
    const dy = look ? z.gazeY * 1.3 : 0
    p.translate(dx, dy - 0.64 * breath - 1.8 * lift)
    p.scale(1 - 0.006 * breath + 0.012 * lift, 1 + 0.016 * breath + 0.012 * lift)
  }
  function paintCharacter(p, pet, x, y, size, t, gazeX, gazeY, joy, step) {
    const z = { t, gazeX: clamp(gazeX), gazeY: clamp(gazeY), joy, step, color: pet.color }
    const frame = compileCharacter(pet.sketch)
    const commands = frame(p, z)
    const c = p.drawingContext
    p.push()
    let depth = 0
    try {
      p.translate(x, y)
      p.scale(size / 100)
      c.beginPath()
      c.rect(-55, -55, 110, 110)
      c.clip()
      c.beginPath()
      if (frame.motion) sketchMotion(p, z, frame.motion)
      p.noStroke()
      p.fill(z.color)
      for (const [name, args] of commands) {
        p[name](...args)
        if (name === 'push') depth++
        if (name === 'pop') depth--
      }
    } finally {
      while (depth-- > 0) p.pop()
      p.pop()
      c.beginPath()
    }
    return true
  }
  return { compileCharacter, paintCharacter, sketchMotion }
}

export const { compileCharacter, paintCharacter, sketchMotion } = createCharacterRuntime(parse)

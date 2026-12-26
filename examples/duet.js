// ZOO/1 [{"name":"栗子","color":"#ff5429","species":"capybara","level":1},{"name":"桃桃","color":"#f681b7","species":"flamingo","level":1}]
// ZOO / p5.js. Move the pointer. Press to excite the forms. S saves a print.
const residents = [{"name":"栗子","color":"#ff5429","species":"capybara","level":1},{"name":"桃桃","color":"#f681b7","species":"flamingo","level":1}]
let impulse = -5
function setup(){ createCanvas(800,600); frameRate(40) }
function mousePressed(){ impulse = millis()/1000 }
function keyPressed(){ if(key==='s' || key==='S') saveCanvas('zoo','png') }
function draw(){
  const t=millis()/1000
  background('#f6f5ee')
  residents.forEach((a,i)=>{
    const cx=width*(residents.length===1?.5:(.28+.44*i)), cy=height*.46
    const d=residents.length===1?310:213
    push()
    translate(cx,cy)
    for(let j=0;j<19;j++){
      noFill(); stroke(42,40,33,38);strokeWeight(.55)
      beginShape()
      for(let v=0;v<TWO_PI;v+=.047){
        let r=d*(.73+j*.013+.056*cos(3*v+t*.25+j*.105)+.042*cos(v*2-t*.35))
        vertex(cos(v)*r,sin(v)*r*.77)
      }
      endShape(CLOSE)
    }
    pop()
    portrait(drawingContext,a,cx,cy,d,t,(mouseX-cx)/150,(mouseY-cy)/150,max(0,1-(t-impulse)/1.12))
    noStroke();fill('#1c1b18');textSize(16);textFont('monospace');textAlign(CENTER)
    text(a.name,cx,height-43)
  })
}
function portrait(c, pet, x, y, D, t, gazeX = 0, gazeY = 0, joy = 0, step = 0, amount = 1) {
  const s = pet.species,
    ink = pet.color
  const { sin, cos, PI, tanh, abs, min } = Math,
    tau = PI * 2
  let ph = 0
  for (const ch of pet.name) ph = (ph * 13 + ch.codePointAt(0)) % 557
  const a = ph * 0.084,
    time = t * (0.82 + (ph % 23) * 0.016),
    q = time + a
  const gl = tanh(gazeX),
    gt = tanh(gazeY)
  const beat = sin(q * 2.22),
    lift = abs(sin(t * 8.6)) * step
  const rgb = ink.match(/[0-9a-f]{2}/gi).map((v) => parseInt(v, 16))
  const deep = 'rgb(' + rgb.map((v) => Math.round(v * 0.69)).join(',') + ')'
  const black = '#141416',
    light = rgb.reduce((n, v) => n + v, 0) > 656
  const dark = rgb.reduce((n, v) => n + v, 0) < 205
  const face = dark ? '#fff' : black
  function disk(x, y, rx, ry, col, angle = 0) {
    c.fillStyle = col
    c.beginPath()
    c.ellipse(x, y, rx, ry, angle, 0, tau)
    c.fill()
  }
  function stroke(d, w, col) {
    c.lineCap = c.lineJoin = 'round'
    c.lineWidth = w
    c.strokeStyle = col
    c.stroke(new Path2D(d))
  }
  function both(fn) {
    for (const k of [-1, 1]) {
      c.save()
      c.scale(k, 1)
      fn(k)
      c.restore()
    }
  }
  const ex = sin(1.4 * q) * 0.035 + joy * 0.05
  const mobile = sin(2.3 * q) * 0.03
  const wid = s === 'capybara' ? 1.14 : s === 'rabbit' ? 0.82 : s === 'frog' ? 1.17 : s === 'flamingo' ? 0.92 : 1
  // Polar harmonics give every body a distinct shifting edge.
  function tissue(size, offset, opacity) {
    c.save()
    c.beginPath()
    c.globalAlpha *= opacity
    for (let i = 0; i <= 96; i++) {
      const u = (i * tau) / 96
      let r =
        45 *
        size *
        (1 + 0.051 * cos(3 * u + q * 0.61 + offset) + 0.026 * sin(5 * u - q * 0.77) + 0.029 * sin(2 * u + q))
      if (s === 'capybara') r *= 1 - 0.048 * cos(4 * u)
      if (s === 'orangutan') r *= 1 + 0.042 * sin(9 * u + time)
      const xx = cos(u) * r * wid,
        yy = sin(u) * r * (1 + ex)
      c.lineTo(xx, yy)
    }
    c.closePath()
    c.fillStyle = ink
    c.fill()
    c.restore()
  }
  c.save()
  c.translate(x, y - D * (0.035 * lift + 0.04 * joy))
  c.scale(D / 100, D / 100)
  c.rotate(0.035 * beat + 0.05 * gl + 0.045 * step * sin(t * 8.6))
  c.translate(3.5 * gl, 2 * gt)
  const pop = joy * sin(t * 17)
  c.scale(1 - mobile + 0.047 * pop, 1 + mobile - 0.04 * pop)
  const count = pet.level > 1 ? min(pet.level - 1, 9) : 0
  const ring = s === 'frog' || s === 'orangutan' || s === 'axolotl'
  if (amount > 0 && (ring || count)) {
    c.save()
    const m = ring ? 12 + count : count
    for (let i = 0; i < m; i++) {
      const u = (i * tau) / m + q * 0.26,
        v = 63 + 4 * sin(3 * u + time)
      const r = 1.45 + 2 * (1 + cos(u * 3 + q))
      c.globalAlpha = 0.38 + 0.57 * (0.5 + 0.5 * sin(u * 2 - q))
      disk(v * wid * cos(u), v * sin(u), r, r, ink)
    }
    c.restore()
  }
  tissue(1.21 + joy * 0.12, 0.89, 0.084)
  tissue(1.105 + joy * 0.08, 0.43, 0.16)
  // Species are variations in the membrane, antennae, ears and pigment.
  both((k) => {
    c.rotate(0.038 * sin(q * 2.77 + k) + joy * 0.085 * k)
    switch (s) {
      case 'capybara':
        disk(30, -36, 7, 9, ink, 0.39)
        break
      case 'cat':
      case 'fox':
        c.fillStyle = ink
        c.fill(
          new Path2D(
            s === 'cat' ? 'M11 -36 Q33 -57 36 -55 Q39 -54 40 -11Z' : 'M4 -35 Q43 -67 46 -63 Q49 -60 37 -10Z',
          ),
        )
        break
      case 'rabbit':
        disk(15, -43, 9, 29, ink, 0.25 + 0.12 * beat * k)
        break
      case 'dog':
        disk(41, -10, 12, 27, deep, -0.32)
        break
      case 'orangutan':
        disk(43, 0, 11, 16, deep)
        break
      case 'axolotl':
        for (let j = -1; j <= 1; j++) disk(45, 16 * j, 14, 4, deep, j * 0.54)
        break
      case 'panda':
        disk(32, -32, 14, 14, black)
        break
      case 'frog':
        disk(23, -29, 17, 17, ink)
        break
      case 'deer':
        disk(36, -30, 14, 6, ink, -0.59)
        stroke('M16 -34 Q30 -52 21 -65 M23 -50 L38 -61 M25 -54 L15 -61', 4.6, deep)
        break
      case 'penguin':
        disk(39, 13, 7.5, 18, ink, -0.56)
        break
    }
  })
  if (s === 'flamingo') {
    stroke('M-18 -36 Q-21 -48 -9 -53 M-17 -40 Q-10 -55 0 -48', 4, ink)
  }
  tissue(1, 0, 1)
  c.translate(4.8 * gl, 3.2 * gt)
  const gap = s === 'frog' ? 22 : 16.8 + 1.45 * sin(a),
    ey = s === 'frog' ? -25 : -5
  const blink = (time + ph * 0.27) % 4.8,
    shut = blink < 0.115
  const look = 6.2 + 0.7 * sin(ph) + 0.9 * joy
  both((k) => {
    if (s === 'panda') disk(gap, ey, 11, 16, black, 0.53)
    if (s === 'fox') disk(22, 11, 16, 6, '#ffeacb', -0.38)
    if (s === 'orangutan') disk(12, -4, 20, 15, '#eea47c')
    if (s === 'deer') for (let j = 0; j < 3; j++) disk(8 + j * 8, -27 + j * 3, 1.8, 1.8, '#fff3da')
    if (s === 'cat') stroke('M32 6 L47 4 M32 10 L45 13', 1.35, face)
    const col = s === 'panda' ? 'white' : face
    if (joy > 0.48) {
      c.translate(gap, ey)
      stroke('M-5 1 Q0 -6 5 1', 1.8, col)
    } else if (shut) {
      disk(gap, ey, look, 0.9, col)
    } else {
      if (light) disk(gap, ey, look + 0.4, look + 0.4, '#b9b9ba')
      disk(gap, ey, look, look, 'white')
      disk(gap + 2.35 * gl * k, ey + 2.26 * gt, look * 0.49, look * 0.49, black)
    }
  })
  if (s === 'flamingo') {
    c.fillStyle = '#ffba4e'
    c.fill(new Path2D('M-10 9 Q10 4 12 12 Q13 19 7 24 Q6 15 -10 15Z'))
    c.fillStyle = black
    c.fill(new Path2D('M5 14 L12 13 Q13 20 7 24Z'))
  } else if (s === 'penguin') {
    c.fillStyle = '#ff9f20'
    c.fill(new Path2D('M-8 8 Q0 5 8 8 L0 14Z'))
  } else {
    if (s === 'capybara') {
      c.save()
      c.globalAlpha = 0.38
      disk(0, 11, 16, 11, deep)
      c.restore()
      both(() => disk(3.4, 7, 0.91, 1.35, face))
    }
    if (s === 'dog' || s === 'deer' || s === 'panda') disk(0, 7, 4.3, 2.6, black)
    if (joy > 0.48) stroke('M-6 12 Q0 18 6 12', 1.85, face)
    else if (joy > 0 || (abs(gl) + abs(gt) < 0.14 && gazeX !== 0)) disk(0, 12.7, 3.6, 3.4, face)
    else disk(0, 12.7, 7, 1.04, face)
  }
  c.restore()
}

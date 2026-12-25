function startLanding() {
  const canvas = document.getElementById('gradient-canvas')
  const ctx = canvas.getContext('2d')

  function resize() {
    canvas.width = window.innerWidth
    canvas.height = window.innerHeight
  }
  resize()
  window.addEventListener('resize', resize)

  const darkColors = [
    [130, 55, 5], [150, 65, 8],
    [15, 40, 80], [10, 30, 70], [20, 50, 100],
    [3, 3, 5], [2, 2, 4],
  ]
  const lightColors = [
    [70, 130, 180], [50, 110, 170],
    [200, 130, 40], [180, 110, 30], [220, 155, 55],
    [160, 165, 180], [150, 155, 172],
  ]

  const blobs = [
    { x: 0.25, y: 0.3, r: 0.9, color: [0,0,0], target: [0,0,0], vx: 0.025, vy: 0.018 },
    { x: 0.65, y: 0.25, r: 0.85, color: [0,0,0], target: [0,0,0], vx: -0.02, vy: 0.022 },
    { x: 0.1, y: 0.6, r: 0.8, color: [0,0,0], target: [0,0,0], vx: 0.022, vy: -0.016 },
    { x: 0.85, y: 0.4, r: 0.75, color: [0,0,0], target: [0,0,0], vx: -0.019, vy: 0.017 },
    { x: 0.6, y: 0.85, r: 0.7, color: [0,0,0], target: [0,0,0], vx: -0.015, vy: -0.022 },
    { x: 0.4, y: 0.5, r: 0.7, color: [0,0,0], target: [0,0,0], vx: 0.012, vy: 0.01 },
    { x: 0.8, y: 0.8, r: 0.6, color: [0,0,0], target: [0,0,0], vx: -0.014, vy: -0.012 },
  ]

  let bgColor = [5, 5, 8]
  let bgTarget = [5, 5, 8]

  function applyPalette(palette, bg) {
    for (let i = 0; i < blobs.length; i++) {
      blobs[i].target = [...palette[i]]
    }
    bgTarget = bg
  }

  function isDark() {
    const saved = localStorage.getItem('darkMode')
    if (saved !== null) return saved === 'true'
    return window.matchMedia('(prefers-color-scheme: dark)').matches
  }

  function updatePalette() {
    const ws = document.getElementById('welcome-screen')
    if (isDark()) {
      applyPalette(darkColors, [5, 5, 8])
      if (ws) ws.classList.remove('light-landing')
    } else {
      applyPalette(lightColors, [240, 240, 245])
      if (ws) ws.classList.add('light-landing')
    }
  }

  // init colors immediately
  updatePalette()
  for (let i = 0; i < blobs.length; i++) {
    blobs[i].color = [...blobs[i].target]
  }
  bgColor = [...bgTarget]

  // watch for dark mode changes
  const observer = new MutationObserver(updatePalette)
  observer.observe(document.body, { attributes: true, attributeFilter: ['class'] })

  let time = 0

  function draw() {
    const ws = document.getElementById('welcome-screen')
    if (!ws || ws.style.display === 'none') return
    time += 0.005

    // smooth color transition
    for (const blob of blobs) {
      for (let i = 0; i < 3; i++) {
        blob.color[i] += (blob.target[i] - blob.color[i]) * 0.02
      }
    }
    for (let i = 0; i < 3; i++) {
      bgColor[i] += (bgTarget[i] - bgColor[i]) * 0.02
    }
    const w = canvas.width
    const h = canvas.height
    ctx.fillStyle = `rgb(${bgColor[0]|0}, ${bgColor[1]|0}, ${bgColor[2]|0})`
    ctx.fillRect(0, 0, w, h)
    for (const blob of blobs) {
      const bx = (blob.x + Math.sin(time * blob.vx * 60) * 0.15) * w
      const by = (blob.y + Math.cos(time * blob.vy * 60) * 0.12) * h
      const br = blob.r * Math.max(w, h)
      const grad = ctx.createRadialGradient(bx, by, 0, bx, by, br)
      const [r, g, b] = blob.color
      grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.55)`)
      grad.addColorStop(0.2, `rgba(${r}, ${g}, ${b}, 0.35)`)
      grad.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, 0.18)`)
      grad.addColorStop(0.7, `rgba(${r}, ${g}, ${b}, 0.06)`)
      grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`)
      ctx.globalCompositeOperation = isDark() ? 'screen' : 'multiply'
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, w, h)
    }
    ctx.globalCompositeOperation = 'source-over'
    requestAnimationFrame(draw)
  }

  draw()
}

startLanding()

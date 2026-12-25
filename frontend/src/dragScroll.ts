export function setupDragScroll(): void {
  const main = document.querySelector('main')
  if (!main) return

  let rafId: number | null = null
  let scrollSpeed = 0

  const tick = () => {
    if (scrollSpeed !== 0) {
      main.scrollTop += scrollSpeed
      rafId = requestAnimationFrame(tick)
    } else {
      rafId = null
    }
  }

  document.addEventListener('dragover', (e) => {
    const rect = main.getBoundingClientRect()
    const zone = 80
    const maxSpeed = 14

    if (e.clientY > rect.bottom - zone) {
      scrollSpeed = maxSpeed * ((e.clientY - (rect.bottom - zone)) / zone)
    } else if (e.clientY < rect.top + zone) {
      scrollSpeed = -maxSpeed * (((rect.top + zone) - e.clientY) / zone)
    } else {
      scrollSpeed = 0
    }

    if (scrollSpeed !== 0 && rafId === null) rafId = requestAnimationFrame(tick)
    if (scrollSpeed === 0 && rafId !== null) { cancelAnimationFrame(rafId); rafId = null }
  })

  document.addEventListener('dragend', () => {
    scrollSpeed = 0
    if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null }
  })
}

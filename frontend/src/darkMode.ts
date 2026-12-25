export function initDarkMode() {
  const mobileDarkmodeBtn = document.getElementById('mobile-darkmode-btn')

  const savedMode = localStorage.getItem('darkMode')
  let isDarkMode = savedMode !== null ? savedMode === 'true' : true

  function updateLogo() {
    const landingLogo = document.getElementById('landing-logo') as HTMLImageElement
    if (landingLogo) {
      landingLogo.src = isDarkMode ? '/molecore-logo-dark.png' : '/molecore-logo-light.png'
    }
  }

  function updateThemeColor() {
    const meta = document.querySelector('meta[name="theme-color"]')
    meta?.setAttribute('content', isDarkMode ? '#1a1a1a' : '#fafafa')
  }

  function updateDarkmodeIcon() {
    const moonIcon = isDarkMode ? '🌙' : '☾'
    if (mobileDarkmodeBtn) mobileDarkmodeBtn.textContent = moonIcon
  }

  function toggleDarkMode() {
    isDarkMode = !isDarkMode
    localStorage.setItem('darkMode', String(isDarkMode))

    if (isDarkMode) {
      document.body.classList.add('dark-mode')
      mobileDarkmodeBtn?.classList.add('active')
    } else {
      document.body.classList.remove('dark-mode')
      mobileDarkmodeBtn?.classList.remove('active')
    }

    updateLogo()
    updateThemeColor()
    updateDarkmodeIcon()
  }

  if (isDarkMode) {
    document.body.classList.add('dark-mode')
    mobileDarkmodeBtn?.classList.add('active')
  }
  updateLogo()
  updateThemeColor()
  updateDarkmodeIcon()

  mobileDarkmodeBtn?.addEventListener('click', toggleDarkMode)
}

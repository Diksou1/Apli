import { createContext, useContext, useState, useEffect } from 'react'

const ThemeContext = createContext()

export const useTheme = () => {
  const context = useContext(ThemeContext)
  if (!context) {
    throw new Error('useTheme debe usarse dentro de ThemeProvider')
  }
  return context
}

// Definición de temas (solo se aplica Modo Claro / id: dark)
export const themes = {
  profesional: {
    name: 'Profesional',
    description: 'Estilo corporativo limpio y moderno',
    colors: {
      primary: {
        50: '#f0f9ff',
        100: '#ffffff',
        200: '#ffffff',
        300: '#567686',
        400: '#697d86',
        500: '#1e6382',
        600: '#045f07d4',
        700: '#475055',
        800: '#14572c',
        900: '#181a5b',
      },
      background: '#f9fafb',
      surface: '#ffffff',
      surfaceSecondary: '#ffffff',
      text: '#111827',
      textSecondary: '#6b7280',
      border: '#e5e7eb',
      borderLight: '#e5e7eb',
      borderDark: '#e5e7eb',
      sidebar: 'linear-gradient(to bottom, #100753, #18860a)',
      sidebarText: 'rgba(255, 255, 255, 0.9)',
      sidebarTextActive: '#ffffff',
      sidebarItemActiveBg: '#0a3a0c',
      logoText: '#ffffff',
      card: '#ffffff',
      panelBg: '#ffffff',
      panelBorder: '#e5e7eb',
      textareaBg: '#ffffff',
    },
    font: 'Inter, sans-serif',
    style: 'modern'
  },
  calido: {
    name: 'Cálido',
    description: 'Colores cálidos y acogedores',
    colors: {
      primary: {
        50: '#fff7ed',
        100: '#ffedd5',
        200: '#fed7aa',
        300: '#fdba74',
        400: '#fb923c',
        500: '#f97316',
        600: '#ea580c',
        700: '#c2410c',
        800: '#9a3412',
        900: '#7c2d12',
      },
      background: '#fffaf5',
      surface: '#ffffff',
      text: '#1c1917',
      textSecondary: '#78716c',
      border: '#e7e5e4',
      sidebar: 'linear-gradient(to bottom, #c2410c, #9a3412)',
      sidebarText: 'rgba(255, 255, 255, 0.9)',
      sidebarTextActive: '#ffffff',
      sidebarItemActiveBg: '#7c2d12',
      logoText: '#ffffff',
      card: '#ffffff',
    },
    font: 'Inter, sans-serif',
    style: 'warm'
  },
  minimalista: {
    name: 'Minimalista',
    description: 'Diseño limpio y minimalista',
    colors: {
      primary: {
        50: '#fafafa',
        100: '#f5f5f5',
        200: '#e5e5e5',
        300: '#d4d4d4',
        400: '#a3a3a3',
        500: '#737373',
        600: '#525252',
        700: '#404040',
        800: '#262626',
        900: '#171717',
      },
      background: '#ffffff',
      surface: '#fafafa',
      text: '#171717',
      textSecondary: '#737373',
      border: '#e5e5e5',
      sidebar: 'linear-gradient(to bottom, #404040, #262626)',
      sidebarText: 'rgba(255, 255, 255, 0.9)',
      sidebarTextActive: '#ffffff',
      sidebarItemActiveBg: '#171717',
      logoText: '#ffffff',
      card: '#ffffff',
    },
    font: 'Inter, sans-serif',
    style: 'minimal'
  },
  amarilloGris: {
    name: 'Amarillo y Gris',
    description: 'Tema elegante con amarillo dorado y grises neutros',
    colors: {
      primary: {
        50: '#fefce8',
        100: '#fef9c3',
        200: '#fef08a',
        300: '#fde047',
        400: '#facc15',
        500: '#eab308',
        600: '#ca8a04',
        700: '#a16207',
        800: '#854d0e',
        900: '#713f12',
      },
      background: '#f9fafb',
      surface: '#ffffff',
      text: '#111827',
      textSecondary: '#6b7280',
      border: '#e5e7eb',
      sidebar: 'linear-gradient(to bottom, #ca8a04, #a16207)',
      sidebarText: 'rgba(255, 255, 255, 0.9)',
      sidebarTextActive: '#ffffff',
      sidebarItemActiveBg: '#854d0e',
      logoText: '#ffffff',
      card: '#ffffff',
    },
    font: 'Inter, sans-serif',
    style: 'yellow-gray'
  },
  dark: {
    name: 'Modo Claro',
    description: 'Tema extra claro - Verde esmeralda sobre blancos puros',
    colors: {
      primary: {
        50: '#ecfdf5',
        100: '#d1fae5',
        200: '#a7f3d0',
        300: '#6ee7b7',
        400: '#34d399',
        500: '#10b981',
        600: '#059669',
        700: '#047857',
        800: '#065f46',
        900: '#064e3b',
      },
      background: '#f8fafc',
      surface: '#ffffff',
      text: '#0f172a',
      textSecondary: '#64748b',
      border: '#e2e8f0',
      sidebar: 'linear-gradient(to bottom, #ffffff, #f1f5f9)',
      sidebarText: '#475569',
      sidebarTextActive: '#047857',
      sidebarItemActiveBg: '#d1fae5',
      logoText: '#047857',
      sidebarHover: '#f1f5f9',
      card: '#ffffff',
    },
    font: 'Inter, sans-serif',
    style: 'Claro'
  },
  sage: {
    name: 'Salvia',
    description: 'Tema natural con verde salvia y tonos tierra',
    colors: {
      primary: {
        50: '#f4f7f5',
        100: '#e8f0ea',
        200: '#c9dccf',
        300: '#a5c4ae',
        400: '#7ba082',
        500: '#5a7a5f',
        600: '#4a6350',
        700: '#3d5143',
        800: '#324136',
        900: '#29362d',
      },
      background: '#fafaf7',
      surface: '#ffffff',
      text: '#2d3e2f',
      textSecondary: '#5a6b5d',
      border: '#d4e0d6',
      sidebar: 'linear-gradient(to bottom, #5a7a5f, #4a6350)',
      sidebarText: '#ffffff',
      sidebarTextActive: '#ffffff',
      sidebarItemActiveBg: '#265132',
      logoText: '#ffffff',
      card: '#ffffff',
    },
    font: 'Inter, sans-serif',
    style: 'sage'
  }
}

export const ThemeProvider = ({ children }) => {
  const [currentTheme, setCurrentTheme] = useState(() => {
    // Solo Modo Claro (id interno: dark)
    try { localStorage.setItem('cubic-theme', 'dark') } catch { /* ignore */ }
    return 'dark'
  })

  useEffect(() => {
    if (currentTheme !== 'dark') setCurrentTheme('dark')
  }, [currentTheme])

  useEffect(() => {
    // Aplicar tema al documento
    const theme = themes.dark || themes[currentTheme]
    const root = document.documentElement

    // Aplicar variables CSS
    Object.entries(theme.colors.primary).forEach(([key, value]) => {
      root.style.setProperty(`--color-primary-${key}`, value)
    })

    root.style.setProperty('--color-background', theme.colors.background)
    root.style.setProperty('--color-surface', theme.colors.surface)
    root.style.setProperty('--color-surface-secondary', theme.colors.surfaceSecondary || theme.colors.surface)
    root.style.setProperty('--color-text', theme.colors.text)
    root.style.setProperty('--color-text-secondary', theme.colors.textSecondary)
    root.style.setProperty('--color-border', theme.colors.border)
    root.style.setProperty('--color-border-light', theme.colors.borderLight || theme.colors.border)
    root.style.setProperty('--color-border-dark', theme.colors.borderDark || theme.colors.border)
    root.style.setProperty('--color-sidebar', theme.colors.sidebar)
    root.style.setProperty('--color-sidebar-text', theme.colors.sidebarText || 'rgba(255, 255, 255, 0.8)')
    root.style.setProperty('--color-sidebar-text-active', theme.colors.sidebarTextActive || '#ffffff')
    root.style.setProperty('--color-sidebar-item-active-bg', theme.colors.sidebarItemActiveBg || 'rgba(255, 255, 255, 0.2)')
    root.style.setProperty('--color-logo-text', theme.colors.logoText || '#ffffff')
    root.style.setProperty('--color-sidebar-hover', theme.colors.sidebarHover || 'rgba(255, 255, 255, 0.1)')
    root.style.setProperty('--color-card', theme.colors.card)
    root.style.setProperty('--color-panel-bg', theme.colors.panelBg || theme.colors.surface)
    root.style.setProperty('--color-panel-border', theme.colors.panelBorder || theme.colors.border)
    root.style.setProperty('--color-textarea-bg', theme.colors.textareaBg || theme.colors.surface)
    root.style.setProperty('--font-family', theme.font)

    // Aplicar clase al body para estilos específicos
    document.body.className = `theme-${theme.style}`
    document.body.style.backgroundColor = theme.colors.background
    document.body.style.color = theme.colors.text
    document.body.style.fontFamily = theme.font

    // Guardar tema en localStorage
    localStorage.setItem('cubic-theme', 'dark')
  }, [currentTheme])

  const changeTheme = async () => {
    // Apariencia fija: solo Modo Claro
    setCurrentTheme('dark')
    try { localStorage.setItem('cubic-theme', 'dark') } catch { /* ignore */ }
  }

  return (
    <ThemeContext.Provider value={{
      currentTheme: 'dark',
      theme: themes.dark,
      changeTheme,
      themes: { dark: themes.dark }
    }}>
      {children}
    </ThemeContext.Provider>
  )
}



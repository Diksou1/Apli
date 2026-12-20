import { useState, useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import Sidebar from './Sidebar'
import Header from './Header'
import AIChatPanel from './AIChatPanel'
import MobileBottomNav from './MobileBottomNav'
import MobileStoreAccountSheet from './MobileStoreAccountSheet'
import LiveTransferAlert from './LiveTransferAlert'
import ErpRealtimeBridge from './ErpRealtimeBridge'

const Layout = ({ children }) => {
  const location = useLocation()
  const onFullAiChat = location.pathname.startsWith('/reportes/ia')

  const [sidebarOpen, setSidebarOpen] = useState(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth >= 1024
    }
    return true
  })

  const [isDesktop, setIsDesktop] = useState(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth >= 1024
    }
    return true
  })

  const [showAIChat, setShowAIChat] = useState(false)
  const [openMobileAccountPicker, setOpenMobileAccountPicker] = useState(false)
  const [storeAccountSheetOpen, setStoreAccountSheetOpen] = useState(false)
  const [isScrollingDown, setIsScrollingDown] = useState(false)
  const lastScrollY = useRef(0)

  useEffect(() => {
    const handleResize = () => {
      const desktop = window.innerWidth >= 1024
      setIsDesktop(desktop)
      if (desktop) {
        setSidebarOpen(true)
      } else {
        setSidebarOpen(false)
      }
    }

    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  // En el chat grande no debe coexistir el flotante
  useEffect(() => {
    if (onFullAiChat) setShowAIChat(false)
  }, [onFullAiChat])


  const handleScroll = (e) => {
    const current = e.currentTarget.scrollTop
    if (current > lastScrollY.current + 8) {
      setIsScrollingDown(true)
    } else if (current < lastScrollY.current - 8) {
      setIsScrollingDown(false)
    }
    lastScrollY.current = current
  }

  const sidebarInFlexLayout = sidebarOpen && isDesktop

  return (
    <div
      className="flex h-screen w-full relative overflow-x-hidden transition-colors duration-300"
      style={{
        backgroundColor: 'var(--color-background)',
        width: '100%',
        maxWidth: '100%',
        minWidth: 0,
        position: 'relative',
        margin: 0,
        padding: 0
      }}
    >
      {sidebarInFlexLayout && (
        <Sidebar isOpen={sidebarOpen} setIsOpen={setSidebarOpen} isMobile={!isDesktop} />
      )}
      {!sidebarInFlexLayout && (
        <Sidebar
          isOpen={sidebarOpen}
          setIsOpen={setSidebarOpen}
          isMobile={!isDesktop}
          openMobileAccountPicker={openMobileAccountPicker}
          onMobileAccountPickerOpened={() => setOpenMobileAccountPicker(false)}
        />
      )}

      {sidebarOpen && (!isDesktop || !sidebarInFlexLayout) && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-[2px] transition-opacity duration-300 pointer-events-auto"
          style={{ zIndex: 40 }}
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <div
        className="flex-1 flex flex-col min-w-0 min-h-0"
        style={{
          width: '100%',
          maxWidth: '100%',
          minWidth: 0,
          flex: '1 1 100%',
          marginLeft: 0,
          marginRight: 0,
        }}
      >
        <div style={{ position: 'relative', zIndex: 20, overflow: 'visible' }}>
          <Header
            toggleSidebar={() => setSidebarOpen(!sidebarOpen)}
            toggleAIChat={() => {
              if (onFullAiChat) return
              setShowAIChat(!showAIChat)
            }}
            showAIChat={showAIChat}
            sidebarOpen={sidebarOpen}
          />

        </div>
        <main
          className={`flex-1 min-h-0 overflow-y-auto overflow-x-hidden w-full px-2 sm:px-6 md:px-10 py-2 ${!isDesktop ? 'layout-main-mobile pb-[4.5rem]' : ''}`}
          onScroll={handleScroll}
          style={{
            width: '100%',
            maxWidth: '100%',
            minWidth: 0,
            boxSizing: 'border-box',
            WebkitOverflowScrolling: 'touch',
          }}
        >
          <div
            className="w-full max-w-full min-w-0 overflow-x-hidden"
            style={{
              boxSizing: 'border-box',
              margin: 0,
              padding: 0
            }}
          >
            {children}
          </div>
        </main>
      </div>

      <MobileBottomNav
        isVisible={!isDesktop && !isScrollingDown}
        onAccountClick={() => setStoreAccountSheetOpen(true)}
      />

      <MobileStoreAccountSheet
        isOpen={storeAccountSheetOpen}
        onClose={() => setStoreAccountSheetOpen(false)}
        variant={isDesktop ? 'modal' : 'sheet'}
        onSwitchAccount={() => {
          setStoreAccountSheetOpen(false)
          setSidebarOpen(true)
          setOpenMobileAccountPicker(true)
        }}
      />

      {!onFullAiChat && (
        <AIChatPanel isOpen={showAIChat} onClose={() => setShowAIChat(false)} />
      )}
      <LiveTransferAlert />
      <ErpRealtimeBridge />
    </div>
  )
}

export default Layout

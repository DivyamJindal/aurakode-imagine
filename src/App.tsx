import { useState, useEffect, useRef } from 'react'
import { InputScreen } from '@/components/InputScreen'
import { ResultsScreen } from '@/components/ResultsScreen'

export interface ExtractedImage {
  id: string;
  url: string;
  filename: string;
  width: number;
  height: number;
  size: number;
  contentType: string;
  content: string;
  sourceUrl: string;
  format?: string;
  sourceType?: string;
}

export interface ExtractionStats {
  totalUrls: number;
  totalExtracted: number;
  uniqueImages: number;
  duplicatesRemoved: number;
}

function App() {
  const [view, setView] = useState<'input' | 'results'>('input')
  const [images, setImages] = useState<ExtractedImage[]>([])
  const [stats, setStats] = useState<ExtractionStats | null>(null)
  
  // Fast cursor using refs (no delay)
  const cursorRef = useRef<HTMLDivElement>(null)
  const cursorRingRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const cursor = cursorRef.current
    const ring = cursorRingRef.current
    if (!cursor || !ring) return

    let mouseX = 0, mouseY = 0
    let ringX = 0, ringY = 0

    const updateCursor = (e: MouseEvent) => {
      mouseX = e.clientX
      mouseY = e.clientY
      // Instant cursor update
      cursor.style.transform = `translate(${mouseX - 6}px, ${mouseY - 6}px)`
    }

    // Smooth ring follow with RAF
    const animateRing = () => {
      ringX += (mouseX - ringX) * 0.15
      ringY += (mouseY - ringY) * 0.15
      ring.style.transform = `translate(${ringX - 16}px, ${ringY - 16}px)`
      requestAnimationFrame(animateRing)
    }

    const handleMouseOver = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      const isInteractive = target.tagName === 'BUTTON' || 
        target.tagName === 'A' || 
        target.tagName === 'INPUT' ||
        target.tagName === 'SELECT' ||
        target.closest('button') || 
        target.closest('a') ||
        target.closest('[role="button"]') ||
        target.closest('.cursor-pointer')
      
      if (isInteractive) {
        cursor.style.transform = `translate(${mouseX - 6}px, ${mouseY - 6}px) scale(2)`
        cursor.style.opacity = '0.6'
        ring.style.opacity = '0'
      } else {
        cursor.style.transform = `translate(${mouseX - 6}px, ${mouseY - 6}px) scale(1)`
        cursor.style.opacity = '1'
        ring.style.opacity = '0.4'
      }
    }

    window.addEventListener('mousemove', updateCursor)
    window.addEventListener('mouseover', handleMouseOver)
    animateRing()

    return () => {
      window.removeEventListener('mousemove', updateCursor)
      window.removeEventListener('mouseover', handleMouseOver)
    }
  }, [])

  const handleSearch = (_searchUrls: string[], extractedImages: ExtractedImage[], extractionStats: ExtractionStats) => {
    setImages(extractedImages)
    setStats(extractionStats)
    setView('results')
  }

  const handleBack = () => {
    setView('input')
    setImages([])
    setStats(null)
  }

  return (
    <div className="min-h-screen text-white font-sans selection:bg-primary/30 cursor-none bg-gradient-mesh">
      {/* Fast Custom Cursor - dot */}
      <div
        ref={cursorRef}
        className="fixed top-0 left-0 w-3 h-3 rounded-full pointer-events-none z-[100] mix-blend-difference"
        style={{ 
          background: 'linear-gradient(135deg, #63b3ed, #a78bfa)',
          transition: 'opacity 0.15s, width 0.15s, height 0.15s',
          willChange: 'transform'
        }}
      />
      
      {/* Trailing ring */}
      <div
        ref={cursorRingRef}
        className="fixed top-0 left-0 w-8 h-8 rounded-full pointer-events-none z-[99]"
        style={{ 
          border: '1.5px solid rgba(99, 179, 237, 0.5)',
          opacity: 0.4,
          willChange: 'transform'
        }}
      />

      {view === 'input' ? (
        <InputScreen onSearch={handleSearch} />
      ) : (
        <ResultsScreen images={images} stats={stats!} onBack={handleBack} />
      )}
    </div>
  )
}

export default App

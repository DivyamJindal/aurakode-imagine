import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Search, X, Sparkles, ArrowRight, Clock, Trash2, ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { ExtractedImage, ExtractionStats } from '@/App'

interface InputScreenProps {
  onSearch: (urls: string[], images: ExtractedImage[], stats: ExtractionStats) => void;
}

interface HistoryItem {
  id: number;
  source_url: string;
  extracted_at: string;
  total_images: number;
  unique_images: number;
}

const API_URL = 'http://localhost:4000';

export const InputScreen: React.FC<InputScreenProps> = ({ onSearch }) => {
  const [inputValue, setInputValue] = useState('')
  const [urls, setUrls] = useState<string[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [history, setHistory] = useState<HistoryItem[]>([])

  // Fetch history on mount
  useEffect(() => {
    fetchHistory();
  }, []);

  const fetchHistory = async () => {
    try {
      const res = await fetch(`${API_URL}/api/history`);
      const data = await res.json();
      if (data.success) setHistory(data.data.slice(0, 5));
    } catch (e) {
      console.error('Failed to fetch history');
    }
  };

  const clearHistory = async () => {
    try {
      await fetch(`${API_URL}/api/history`, { method: 'DELETE' });
      setHistory([]);
    } catch (e) {
      console.error('Failed to clear history');
    }
  };

  const handleAddUrl = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && inputValue.trim()) {
      e.preventDefault();
      if (!urls.includes(inputValue.trim())) {
        setUrls([...urls, inputValue.trim()])
      }
      setInputValue('')
    }
  }

  const removeUrl = (urlToRemove: string) => {
    setUrls(urls.filter(url => url !== urlToRemove))
  }

  const handleExtract = async () => {
    const finalUrls = inputValue.trim() && !urls.includes(inputValue.trim()) 
      ? [...urls, inputValue.trim()] 
      : urls;
      
    if (finalUrls.length === 0) return;

    setIsLoading(true);
    setError('');

    try {
      const response = await fetch(`${API_URL}/api/extract`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urls: finalUrls }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Extraction failed');
      }

      // Transform images to include id field
      const images: ExtractedImage[] = data.data.images.map((img: any, i: number) => ({
        ...img,
        id: `img-${i}`,
        format: img.format || (img.contentType?.split('/')[1] || 'unknown').toUpperCase(),
      }));

      onSearch(finalUrls, images, data.data.stats);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setIsLoading(false);
    }
  }

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  const useHistoryUrl = (url: string) => {
    setInputValue(url);
    if (!urls.includes(url)) {
      setUrls([url]);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-8 relative overflow-hidden">
      {/* Gradient mesh background */}
      <div className="absolute inset-0 bg-gradient-mesh opacity-60" />
      
      {/* Floating orbs */}
      <div className="absolute top-[10%] right-[15%] w-[400px] h-[400px] rounded-full blur-[100px] opacity-30 pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(99,179,237,0.4) 0%, transparent 70%)' }} />
      <div className="absolute bottom-[10%] left-[10%] w-[350px] h-[350px] rounded-full blur-[80px] opacity-25 pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(167,139,250,0.4) 0%, transparent 70%)' }} />

      <div className="w-full max-w-3xl z-10 space-y-10">
        {/* Logo */}
        <motion.div 
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="flex flex-col items-center text-center space-y-6"
        >
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl flex items-center justify-center glow-primary"
              style={{ background: 'linear-gradient(135deg, #63b3ed 0%, #a78bfa 100%)' }}>
              <Sparkles className="w-7 h-7 text-white" />
            </div>
            <h1 className="text-3xl font-bold tracking-tight">
              <span style={{ color: '#63b3ed' }}>Aurakode</span>
              <span className="text-white/60">-imagine</span>
            </h1>
          </div>
          
          <h2 className="text-4xl md:text-5xl font-semibold leading-tight tracking-tight text-white">
            Extract <span style={{ 
              background: 'linear-gradient(135deg, #63b3ed 0%, #a78bfa 50%, #f687b3 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              backgroundClip: 'text'
            }}>unique</span> images
          </h2>
          
          <p className="text-white/50 text-lg max-w-md font-light">
            Paste any URL to extract and deduplicate images automatically
          </p>
        </motion.div>

        {/* Input Card */}
        <motion.div 
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="glass-panel rounded-3xl p-8 space-y-6"
        >
          {/* Input */}
          <div className="relative">
            <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-white/40" />
            <input 
              type="text"
              placeholder="Paste URL and press Enter..."
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleAddUrl}
              className="w-full glass-input rounded-2xl pl-14 pr-5 py-4 text-white placeholder:text-white/30 text-lg"
            />
            {isLoading && (
              <div className="absolute right-5 top-1/2 -translate-y-1/2">
                <div className="w-5 h-5 border-2 border-white/20 border-t-primary rounded-full animate-spin" />
              </div>
            )}
          </div>

          {/* URL Chips */}
          <AnimatePresence>
            {urls.length > 0 && (
              <motion.div 
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="flex flex-wrap gap-2"
              >
                {urls.map((url) => (
                  <motion.div
                    key={url}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    className="glass-button rounded-full pl-4 pr-2 py-2 flex items-center gap-2 text-sm text-white/70"
                  >
                    <span className="truncate max-w-[250px]">{url}</span>
                    <button 
                      onClick={() => removeUrl(url)}
                      className="p-1.5 hover:bg-white/10 rounded-full transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </motion.div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Error */}
          {error && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="p-4 rounded-xl text-red-400 text-sm"
              style={{ background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.2)' }}
            >
              {error}
            </motion.div>
          )}

          {/* Button */}
          <Button 
            size="lg" 
            onClick={handleExtract}
            isLoading={isLoading}
            rightIcon={<ArrowRight className="w-5 h-5" />}
            disabled={urls.length === 0 && !inputValue.trim()}
            className="w-full"
          >
            {isLoading ? 'Extracting...' : 'Start Extraction'}
          </Button>
        </motion.div>

        {/* History */}
        {history.length > 0 && (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="glass-card rounded-2xl p-6"
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2 text-white/60">
                <Clock className="w-4 h-4" />
                <span className="text-sm font-medium">Recent Extractions</span>
              </div>
              <button 
                onClick={clearHistory}
                className="text-white/40 hover:text-red-400 transition-colors p-1"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
            
            <div className="space-y-2">
              {history.map((item) => (
                <button
                  key={item.id}
                  onClick={() => useHistoryUrl(item.source_url)}
                  className="w-full flex items-center gap-4 p-3 rounded-xl hover:bg-white/5 transition-colors text-left group"
                >
                  <ExternalLink className="w-4 h-4 text-white/30 group-hover:text-primary transition-colors" />
                  <div className="flex-1 min-w-0">
                    <p className="text-white/80 truncate text-sm">{item.source_url}</p>
                    <p className="text-white/30 text-xs">{item.unique_images} images • {formatDate(item.extracted_at)}</p>
                  </div>
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </div>
    </div>
  )
}

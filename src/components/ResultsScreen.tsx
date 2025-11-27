import { useState, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  ArrowLeft, Download, Search, Grid, List, 
  ChevronLeft, ChevronRight, Maximize, Scissors, 
  ImageIcon, Sparkles, Copy, CheckCircle, Check,
  X, Crop, Loader2, Zap
} from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/utils'
import { ExtractedImage, ExtractionStats } from '@/App'

interface ResultsScreenProps {
  images: ExtractedImage[];
  stats: ExtractionStats;
  onBack: () => void;
}

const API_URL = 'http://localhost:4000';
const ITEMS_PER_PAGE = 40;

type SortOption = 'size' | 'width' | 'height' | 'name';
type ViewMode = 'grid' | 'list';
type ProcessingTool = 'resize' | 'whiteBg' | 'enhance' | 'removeBg' | 'crop' | null;

const RESIZE_PRESETS = [
  { id: 'amazon', name: 'Amazon', size: '1000×1000' },
  { id: 'shopify', name: 'Shopify', size: '2048×2048' },
  { id: 'ebay', name: 'eBay', size: '1600×1600' },
  { id: 'etsy', name: 'Etsy', size: '2000×2000' },
  { id: 'instagram', name: 'Instagram', size: '1080×1080' },
  { id: 'thumbnail', name: 'Thumbnail', size: '500×500' },
];

export const ResultsScreen: React.FC<ResultsScreenProps> = ({ images: propImages, stats, onBack }) => {
  // State
  const [images, setImages] = useState(propImages)
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState<SortOption>('size')
  const [sortDesc, setSortDesc] = useState(true)
  const [viewMode, setViewMode] = useState<ViewMode>('grid')
  const [selectedTypes, setSelectedTypes] = useState<Set<string>>(new Set())
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [currentPage, setCurrentPage] = useState(1)
  const [isDownloading, setIsDownloading] = useState(false)
  const [invertBg, setInvertBg] = useState(false)
  const [copiedUrls, setCopiedUrls] = useState(false)
  
  // Processing state
  const [activeTool, setActiveTool] = useState<ProcessingTool>(null)
  const [isProcessing, setIsProcessing] = useState(false)
  const [processingProgress, setProcessingProgress] = useState('')
  const [selectedPreset, setSelectedPreset] = useState('shopify')

  // Get type counts
  const typeCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    images.forEach(img => {
      const format = img.format || 'UNKNOWN';
      counts[format] = (counts[format] || 0) + 1;
    });
    return counts;
  }, [images]);

  // Filter and sort images
  const filteredImages = useMemo(() => {
    let result = [...images];
    
    // Search filter
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(img => 
        img.filename.toLowerCase().includes(q) || 
        img.url.toLowerCase().includes(q)
      );
    }
    
    // Type filter
    if (selectedTypes.size > 0) {
      result = result.filter(img => selectedTypes.has(img.format || 'UNKNOWN'));
    }
    
    // Sort
    result.sort((a, b) => {
      let cmp = 0;
      switch (sortBy) {
        case 'size': cmp = a.size - b.size; break;
        case 'width': cmp = a.width - b.width; break;
        case 'height': cmp = a.height - b.height; break;
        case 'name': cmp = a.filename.localeCompare(b.filename); break;
      }
      return sortDesc ? -cmp : cmp;
    });
    
    return result;
  }, [images, searchQuery, selectedTypes, sortBy, sortDesc]);

  // Pagination
  const totalPages = Math.ceil(filteredImages.length / ITEMS_PER_PAGE);
  const paginatedImages = filteredImages.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE
  );

  // Selection handlers
  const toggleSelection = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => setSelectedIds(new Set(filteredImages.map(img => img.id)));
  const clearSelection = () => setSelectedIds(new Set());
  const isSelected = (id: string) => selectedIds.has(id);

  // Type filter toggle
  const toggleType = (type: string) => {
    setSelectedTypes(prev => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });
    setCurrentPage(1);
  };

  // Download handler
  const handleDownload = async () => {
    if (selectedIds.size === 0) return;
    setIsDownloading(true);
    try {
      const selectedImages = images.filter(img => selectedIds.has(img.id));
      const response = await fetch(`${API_URL}/api/download`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ images: selectedImages, projectName: 'aura-images' }),
      });
      if (!response.ok) throw new Error('Download failed');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'aura-images.zip';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Download error:', err);
    } finally {
      setIsDownloading(false);
    }
  };

  // Download single image
  const downloadSingle = (img: ExtractedImage) => {
    const link = document.createElement('a');
    link.href = `data:${img.contentType};base64,${img.content}`;
    link.download = img.filename;
    link.click();
  };

  // Get selected images for processing
  const getSelectedImages = () => {
    return images.filter(img => selectedIds.has(img.id));
  };

  // Process images with API
  const processImages = async (endpoint: string, options: Record<string, unknown> = {}) => {
    const selected = getSelectedImages();
    if (selected.length === 0) {
      alert('Please select images first');
      return;
    }

    setIsProcessing(true);
    setProcessingProgress(`Processing ${selected.length} images...`);

    try {
      const response = await fetch(`${API_URL}/api/process/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ images: selected, ...options }),
      });

      if (!response.ok) throw new Error('Processing failed');
      
      const data = await response.json();
      
      if (data.success && data.images) {
        // Update images with processed versions
        setImages(prev => {
          const updated = [...prev];
          data.images.forEach((processed: ExtractedImage & { success: boolean }) => {
            if (processed.success) {
              const idx = updated.findIndex(img => img.id === processed.id);
              if (idx !== -1) {
                updated[idx] = { ...updated[idx], ...processed };
              }
            }
          });
          return updated;
        });
        
        const successCount = data.images.filter((img: { success: boolean }) => img.success).length;
        setProcessingProgress(`✓ Processed ${successCount}/${selected.length} images`);
        setTimeout(() => setProcessingProgress(''), 3000);
      }
    } catch (err) {
      console.error('Processing error:', err);
      setProcessingProgress('Processing failed');
      setTimeout(() => setProcessingProgress(''), 3000);
    } finally {
      setIsProcessing(false);
      setActiveTool(null);
    }
  };

  // Tool handlers
  const handleResize = () => processImages('resize', { preset: selectedPreset });
  const handleWhiteBg = () => processImages('white-background');
  const handleEnhance = () => processImages('enhance');
  const handleRemoveBg = () => processImages('remove-background');
  const handleAutoCrop = () => processImages('auto-crop');

  // Copy URLs
  const copyUrls = () => {
    const urls = images
      .filter(img => selectedIds.has(img.id))
      .map(img => img.url)
      .join('\n');
    navigator.clipboard.writeText(urls);
    setCopiedUrls(true);
    setTimeout(() => setCopiedUrls(false), 2000);
  };

  // Format size
  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="min-h-screen flex" style={{ background: 'linear-gradient(145deg, #0f1729 0%, #1e293b 50%, #0f172a 100%)' }}>
      {/* Left Sidebar - Cleaner */}
      <aside className="w-64 glass-panel border-r border-white/10 p-5 pt-12 flex flex-col gap-5 sticky top-0 h-screen overflow-y-auto">
        {/* Header - with space for traffic lights */}
        <div className="flex items-center justify-between">
          <button onClick={onBack} className="flex items-center gap-2 text-white/60 hover:text-white transition-colors group">
            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
            <span className="text-sm font-medium">Back</span>
          </button>
          <span className="text-xs text-white/40">{filteredImages.length} images</span>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
          <input
            type="text"
            placeholder="Search images..."
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
            className="w-full glass-input rounded-xl pl-10 pr-3 py-2.5 text-white text-sm placeholder:text-white/30"
          />
        </div>

        {/* Sort */}
        <div className="space-y-2">
          <label className="text-xs font-medium text-white/50 uppercase tracking-wide">Sort by</label>
          <select 
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="w-full glass-input rounded-xl px-3 py-2.5 text-white text-sm appearance-none cursor-pointer"
          >
            <option value="size">File Size</option>
            <option value="width">Width</option>
            <option value="height">Height</option>
            <option value="name">Name</option>
          </select>
          <button 
            onClick={() => setSortDesc(!sortDesc)}
            className="text-xs text-white/40 hover:text-white/70 transition-colors"
          >
            {sortDesc ? '↓ Largest first' : '↑ Smallest first'}
          </button>
        </div>

        {/* Type filters */}
        <div className="space-y-2">
          <label className="text-xs font-medium text-white/50 uppercase tracking-wide">Filter by type</label>
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(typeCounts).map(([type, count]) => (
              <button
                key={type}
                onClick={() => toggleType(type)}
                className={cn(
                  "px-2.5 py-1 rounded-lg text-xs font-medium transition-all",
                  selectedTypes.has(type) 
                    ? "bg-blue-500/30 text-blue-300 border border-blue-400/30" 
                    : "glass-button text-white/60"
                )}
              >
                {type} <span className="text-white/40">({count})</span>
              </button>
            ))}
          </div>
        </div>

        {/* Options */}
        <label className="flex items-center gap-2.5 cursor-pointer py-1">
          <input 
            type="checkbox" 
            checked={invertBg}
            onChange={(e) => setInvertBg(e.target.checked)}
            className="w-4 h-4 rounded border-white/20 bg-white/5 text-blue-500 focus:ring-blue-500/30"
          />
          <span className="text-sm text-white/60">White background</span>
        </label>

        {/* Divider */}
        <div className="h-px bg-white/10" />

        {/* Selection */}
        <div className="space-y-3">
          <div className="flex gap-2">
            <button 
              onClick={selectAll}
              className={cn(
                "flex-1 py-2 rounded-lg text-xs font-medium transition-all",
                selectedIds.size === filteredImages.length 
                  ? "bg-blue-500/30 text-blue-300" 
                  : "glass-button text-white/60"
              )}
            >
              Select all
            </button>
            <button 
              onClick={clearSelection}
              className="flex-1 py-2 rounded-lg text-xs font-medium glass-button text-white/60"
            >
              Clear
            </button>
          </div>

          <Button 
            variant="primary" 
            size="md"
            leftIcon={<Download className="w-4 h-4" />}
            onClick={handleDownload}
            disabled={selectedIds.size === 0 || isDownloading}
            isLoading={isDownloading}
            className="w-full"
          >
            Download ({selectedIds.size})
          </Button>

          <button 
            onClick={copyUrls}
            disabled={selectedIds.size === 0}
            className="w-full py-2.5 rounded-xl text-xs font-medium glass-button text-white/60 flex items-center justify-center gap-2 disabled:opacity-40"
          >
            {copiedUrls ? <CheckCircle className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedUrls ? 'Copied!' : 'Copy URLs'}
          </button>
        </div>

        {/* Image Tools */}
        <div className="h-px bg-white/10" />
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-white/50 uppercase tracking-wide">Image Tools</label>
            {isProcessing && <Loader2 className="w-3 h-3 animate-spin text-blue-400" />}
          </div>
          
          {/* Processing status */}
          {processingProgress && (
            <div className="text-xs text-center py-1.5 rounded-lg bg-blue-500/10 text-blue-300">
              {processingProgress}
            </div>
          )}
          
          <div className="grid grid-cols-2 gap-2">
            <button 
              onClick={() => setActiveTool('resize')}
              disabled={selectedIds.size === 0 || isProcessing}
              className="glass-button rounded-xl p-2.5 text-center hover:border-blue-400/30 transition-all group disabled:opacity-40"
            >
              <Maximize className="w-4 h-4 mx-auto mb-1 text-white/50 group-hover:text-blue-400" />
              <span className="text-[10px] text-white/60">Resize</span>
            </button>
            <button 
              onClick={handleWhiteBg}
              disabled={selectedIds.size === 0 || isProcessing}
              className="glass-button rounded-xl p-2.5 text-center hover:border-orange-400/30 transition-all group disabled:opacity-40"
            >
              <ImageIcon className="w-4 h-4 mx-auto mb-1 text-white/50 group-hover:text-orange-400" />
              <span className="text-[10px] text-white/60">White BG</span>
            </button>
            <button 
              onClick={handleEnhance}
              disabled={selectedIds.size === 0 || isProcessing}
              className="glass-button rounded-xl p-2.5 text-center hover:border-green-400/30 transition-all group disabled:opacity-40"
            >
              <Sparkles className="w-4 h-4 mx-auto mb-1 text-white/50 group-hover:text-green-400" />
              <span className="text-[10px] text-white/60">Enhance</span>
            </button>
            <button 
              onClick={handleAutoCrop}
              disabled={selectedIds.size === 0 || isProcessing}
              className="glass-button rounded-xl p-2.5 text-center hover:border-purple-400/30 transition-all group disabled:opacity-40"
            >
              <Crop className="w-4 h-4 mx-auto mb-1 text-white/50 group-hover:text-purple-400" />
              <span className="text-[10px] text-white/60">Auto Crop</span>
            </button>
          </div>
          
          {/* More tools */}
          <button 
            onClick={handleRemoveBg}
            disabled={selectedIds.size === 0 || isProcessing}
            className="w-full glass-button rounded-xl p-2.5 hover:border-pink-400/30 transition-all group disabled:opacity-40 flex items-center justify-center gap-2"
          >
            <Scissors className="w-4 h-4 text-white/50 group-hover:text-pink-400" />
            <span className="text-[10px] text-white/60">Remove Background</span>
          </button>
          
          <p className="text-[10px] text-white/30 text-center">Select images to enable tools</p>
        </div>
      </aside>
      
      {/* Resize Modal */}
      <AnimatePresence>
        {activeTool === 'resize' && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center"
            onClick={() => setActiveTool(null)}
          >
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="glass-panel rounded-2xl p-6 w-full max-w-md mx-4"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-white">Resize Images</h3>
                <button onClick={() => setActiveTool(null)} className="p-1 hover:bg-white/10 rounded-lg">
                  <X className="w-5 h-5 text-white/60" />
                </button>
              </div>
              
              <p className="text-sm text-white/60 mb-4">
                Resize {selectedIds.size} selected image{selectedIds.size > 1 ? 's' : ''} to platform preset
              </p>
              
              <div className="grid grid-cols-2 gap-2 mb-6">
                {RESIZE_PRESETS.map(preset => (
                  <button
                    key={preset.id}
                    onClick={() => setSelectedPreset(preset.id)}
                    className={cn(
                      "p-3 rounded-xl text-left transition-all",
                      selectedPreset === preset.id 
                        ? "bg-blue-500/20 border border-blue-400/40" 
                        : "glass-button"
                    )}
                  >
                    <div className="font-medium text-white text-sm">{preset.name}</div>
                    <div className="text-xs text-white/50">{preset.size}</div>
                  </button>
                ))}
              </div>
              
              <div className="flex gap-3">
                <button 
                  onClick={() => setActiveTool(null)}
                  className="flex-1 py-2.5 rounded-xl glass-button text-white/70 text-sm"
                >
                  Cancel
                </button>
                <button 
                  onClick={handleResize}
                  disabled={isProcessing}
                  className="flex-1 py-2.5 rounded-xl bg-blue-500 hover:bg-blue-600 text-white text-sm font-medium flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                  Resize
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="flex-1 p-6 overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-3">
            <div className="text-sm text-white/70">
              <span className="text-white font-semibold">{filteredImages.length}</span> images found
            </div>
            {selectedIds.size > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-blue-500/20 text-blue-300 text-xs">
                {selectedIds.size} selected
              </span>
            )}
          </div>

          <div className="flex items-center gap-4">
            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center gap-2">
                <button 
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="p-1 hover:bg-white/10 rounded disabled:opacity-30"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  let page = i + 1;
                  if (totalPages > 5) {
                    if (currentPage > 3) page = currentPage - 2 + i;
                    if (currentPage > totalPages - 2) page = totalPages - 4 + i;
                  }
                  return (
                    <button
                      key={page}
                      onClick={() => setCurrentPage(page)}
                      className={cn(
                        "w-8 h-8 rounded text-sm font-medium transition-all",
                        currentPage === page ? "bg-primary text-white" : "hover:bg-white/10 text-text-70"
                      )}
                    >
                      {page}
                    </button>
                  );
                })}
                {totalPages > 5 && currentPage < totalPages - 2 && (
                  <>
                    <span className="text-text-40">...</span>
                    <button
                      onClick={() => setCurrentPage(totalPages)}
                      className="w-8 h-8 rounded text-sm font-medium hover:bg-white/10 text-text-70"
                    >
                      {totalPages}
                    </button>
                  </>
                )}
                <button 
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="p-1 hover:bg-white/10 rounded disabled:opacity-30"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            )}

            {/* View toggle */}
            <div className="flex items-center gap-1 glass-button rounded-lg p-1">
              <button 
                onClick={() => setViewMode('grid')}
                className={cn("p-2 rounded-md transition-all", viewMode === 'grid' ? "bg-blue-500 text-white" : "text-white/50 hover:text-white")}
              >
                <Grid className="w-4 h-4" />
              </button>
              <button 
                onClick={() => setViewMode('list')}
                className={cn("p-2 rounded-md transition-all", viewMode === 'list' ? "bg-blue-500 text-white" : "text-white/50 hover:text-white")}
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Image Grid/List */}
        <AnimatePresence mode="wait">
          {viewMode === 'grid' ? (
            <motion.div 
              key="grid"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3"
            >
              {paginatedImages.map((img, i) => (
                <motion.div
                  key={img.id}
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: i * 0.015 }}
                  className={cn(
                    "group relative glass-card rounded-2xl overflow-hidden cursor-pointer",
                    isSelected(img.id) && "ring-2 ring-blue-400 ring-offset-2 ring-offset-transparent"
                  )}
                  onClick={() => toggleSelection(img.id)}
                >
                  {/* Top bar */}
                  <div className="absolute top-0 left-0 right-0 p-2 flex justify-between items-start z-10">
                    {/* Selection */}
                    <div className={cn(
                      "w-5 h-5 rounded-md flex items-center justify-center transition-all",
                      isSelected(img.id) ? "bg-blue-500" : "bg-black/30 backdrop-blur-sm opacity-0 group-hover:opacity-100"
                    )}>
                      {isSelected(img.id) && <Check className="w-3 h-3 text-white" />}
                    </div>
                    
                    {/* Dimensions */}
                    <div className="bg-black/40 backdrop-blur-sm px-1.5 py-0.5 rounded text-[10px] text-white/80 font-medium">
                      {img.width}×{img.height}
                    </div>
                  </div>

                  {/* Image */}
                  <div className={cn("aspect-square", invertBg ? "bg-white" : "bg-white/5")}>
                    <img 
                      src={`data:${img.contentType};base64,${img.content}`}
                      alt={img.filename}
                      className="w-full h-full object-contain p-1"
                    />
                  </div>

                  {/* Info */}
                  <div className="p-2.5 space-y-1.5">
                    <p className="text-xs text-white/90 truncate font-medium">{img.filename}</p>
                    <div className="flex items-center gap-1.5">
                      <span className="px-1.5 py-0.5 bg-blue-500/20 text-blue-300 text-[10px] rounded font-medium">
                        {img.format || 'IMG'}
                      </span>
                      <span className="text-[10px] text-white/40">{formatSize(img.size)}</span>
                      <div className="flex-1" />
                      <button 
                        onClick={(e) => { e.stopPropagation(); downloadSingle(img); }}
                        className="p-1 hover:bg-white/10 rounded text-white/40 hover:text-white transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </motion.div>
              ))}
            </motion.div>
          ) : (
            <motion.div 
              key="list"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-1.5"
            >
              {paginatedImages.map((img, i) => (
                <motion.div
                  key={img.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: i * 0.01 }}
                  className={cn(
                    "flex items-center gap-3 p-2.5 glass-card rounded-xl cursor-pointer",
                    isSelected(img.id) && "ring-2 ring-blue-400"
                  )}
                  onClick={() => toggleSelection(img.id)}
                >
                  <div className={cn(
                    "w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0 transition-all",
                    isSelected(img.id) ? "bg-blue-500" : "bg-white/10"
                  )}>
                    {isSelected(img.id) && <Check className="w-3 h-3 text-white" />}
                  </div>
                  <div className={cn("w-12 h-12 rounded-lg overflow-hidden flex-shrink-0", invertBg ? "bg-white" : "bg-white/5")}>
                    <img 
                      src={`data:${img.contentType};base64,${img.content}`}
                      alt={img.filename}
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-white/90 font-medium truncate">{img.filename}</p>
                    <p className="text-xs text-white/40">{img.width} × {img.height}</p>
                  </div>
                  <span className="px-2 py-0.5 bg-blue-500/20 text-blue-300 text-xs rounded font-medium">
                    {img.format || 'IMG'}
                  </span>
                  <span className="text-xs text-white/40 w-16 text-right">{formatSize(img.size)}</span>
                  <button 
                    onClick={(e) => { e.stopPropagation(); downloadSingle(img); }}
                    className="p-2 hover:bg-white/10 rounded-lg text-white/40 hover:text-white transition-colors"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                </motion.div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Empty state */}
        {filteredImages.length === 0 && (
          <div className="text-center py-20">
            <ImageIcon className="w-12 h-12 mx-auto mb-3 text-white/20" />
            <p className="text-white/50 text-lg">No images found</p>
            <p className="text-white/30 text-sm mt-1">Try adjusting your filters</p>
          </div>
        )}
      </main>
    </div>
  )
}

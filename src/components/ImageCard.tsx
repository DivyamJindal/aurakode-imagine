import { motion } from 'framer-motion'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface ImageData {
  id: string;
  url: string;
  filename: string;
  dimensions: string;
  size: string;
  content?: string;
  contentType?: string;
}

interface ImageCardProps {
  image: ImageData;
  isSelected: boolean;
  onToggle: (id: string) => void;
}

export const ImageCard: React.FC<ImageCardProps> = ({ image, isSelected, onToggle }) => {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ 
        opacity: 1, 
        scale: isSelected ? 0.97 : 1,
      }}
      transition={{ duration: 0.2 }}
      className="relative group aspect-square rounded-2xl overflow-hidden cursor-pointer"
      onClick={() => onToggle(image.id)}
    >
      {/* Image */}
      <img 
        src={image.url} 
        alt={image.filename}
        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
      />
      
      {/* Selected Ring */}
      <div className={cn(
        "absolute inset-0 border-[3px] rounded-2xl transition-colors duration-200 pointer-events-none z-10",
        isSelected ? "border-primary shadow-neon" : "border-transparent group-hover:border-primary/30"
      )} />

      {/* Selection Badge */}
      <div className={cn(
        "absolute top-3 right-3 w-6 h-6 rounded-full flex items-center justify-center glass-panel transition-all duration-200 z-20",
        isSelected ? "bg-primary border-primary text-white" : "opacity-0 group-hover:opacity-100"
      )}>
        {isSelected && <Check className="w-3.5 h-3.5" />}
      </div>

      {/* Hover Overlay */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex flex-col justify-end p-4 z-10">
        <div className="transform translate-y-4 group-hover:translate-y-0 transition-transform duration-200">
          <p className="text-white font-medium text-sm truncate">{image.filename}</p>
          <div className="flex items-center justify-between text-xs text-text-70 mt-1">
            <span>{image.dimensions}</span>
            <span>{image.size}</span>
          </div>
        </div>
      </div>
      
      {/* Click Feedback Overlay */}
      <div className="absolute inset-0 bg-primary/20 opacity-0 active:opacity-100 transition-opacity duration-100 pointer-events-none z-30" />
    </motion.div>
  )
}

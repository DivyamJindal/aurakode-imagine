import * as React from "react"
import { cn } from "@/lib/utils"
import { Loader2 } from "lucide-react"

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  leftIcon?: React.ReactNode;
  isLoading?: boolean;
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, leftIcon, isLoading, type, ...props }, ref) => {
    return (
      <div className="relative w-full group">
        {leftIcon && (
          <div className="absolute left-4 top-1/2 -translate-y-1/2 text-text-40 group-focus-within:text-primary transition-colors duration-200">
            {leftIcon}
          </div>
        )}
        
        <input
          type={type}
          className={cn(
            "flex h-14 w-full rounded-full bg-[#0f172a] border border-transparent px-4 py-2 text-base ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-text-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 transition-all duration-200",
            "hover:bg-[#1e293b] focus:bg-[#0f172a] focus:shadow-neon focus:-translate-y-[2px]",
            leftIcon && "pl-12",
            isLoading && "pr-12",
            className
          )}
          ref={ref}
          {...props}
        />

        {isLoading && (
          <div className="absolute right-4 top-1/2 -translate-y-1/2 text-primary">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        )}
      </div>
    )
  }
)
Input.displayName = "Input"

export { Input }

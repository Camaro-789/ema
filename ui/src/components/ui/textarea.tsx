import * as React from "react"
import { cn } from "@/lib/utils"

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {}

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, ...props }, ref) => {
    return (
      <textarea
        className={cn(
          "flex min-h-[64px] w-full border border-[#cbd5e1] bg-white px-2.5 py-1.5 text-xs text-[#141414] shadow-2xs transition-colors placeholder:text-[#94a3b8] hover:border-[#94a3b8] focus-visible:border-[#0085c8] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#0085c8] disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        ref={ref}
        {...props}
      />
    )
  }
)
Textarea.displayName = "Textarea"

export { Textarea }

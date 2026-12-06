import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-none text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#0085c8] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-3.5 [&_svg]:shrink-0 cursor-pointer select-none",
  {
    variants: {
      variant: {
        default:
          "bg-[#0085c8] text-white border border-transparent hover:bg-[#006fa8] active:bg-[#005a87]",
        destructive:
          "bg-red-600 text-white border border-transparent hover:bg-red-700",
        outline:
          "border border-[#cbd5e1] bg-white text-[#141414] hover:bg-[#f1f5f9] hover:border-[#94a3b8]",
        secondary:
          "bg-[#f1f5f9] text-[#141414] border border-[#cbd5e1] hover:bg-[#e2e8f0]",
        ghost:
          "border border-transparent bg-transparent hover:bg-[#f1f5f9] hover:text-[#141414]",
        link: "text-[#0085c8] underline-offset-4 hover:underline",
        telecom:
          "bg-[#141414] text-white border border-transparent hover:bg-black",
      },
      size: {
        default: "h-8 px-3.5 py-1.5",
        sm: "h-8 px-3 text-xs",
        lg: "h-9 px-5 text-xs",
        icon: "h-8 w-8",
        iconSm: "h-7 w-7",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }

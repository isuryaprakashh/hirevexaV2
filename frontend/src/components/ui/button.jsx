import { forwardRef } from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium transition-colors outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-emerald-700 text-white shadow-[0_8px_24px_-12px_rgba(4,120,87,0.6)] hover:bg-emerald-800",
        destructive: "bg-rose-600 text-white shadow-[0_8px_24px_-14px_rgba(225,29,72,0.6)] hover:bg-rose-700",
        outline: "border border-gray-200 bg-white text-gray-900 shadow-[0_1px_2px_rgba(0,0,0,0.04)] hover:border-gray-300 hover:bg-gray-50",
        secondary: "border border-gray-200 bg-white text-gray-900 shadow-[0_1px_2px_rgba(0,0,0,0.04)] hover:border-gray-900",
        ghost: "text-gray-700 hover:bg-gray-100 hover:text-gray-900",
        link: "text-emerald-700 underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4",
        sm: "h-8 px-3 text-[13px]",
        lg: "h-11 px-6 text-[15px]",
        icon: "size-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Spinner({ className }) {
  return (
    <span
      aria-hidden="true"
      className={cn("size-4 animate-spin rounded-full border-2 border-current border-t-transparent", className)}
    />
  )
}

/**
 * `loading` disables the button and shows a spinner beside its label.
 * forwardRef so Radix triggers (asChild) can attach their ref on React 18.
 */
const Button = forwardRef(function Button(
  { className, variant, size, asChild = false, loading = false, disabled, children, type, ...props },
  ref
) {
  if (asChild) {
    return (
      <Slot ref={ref} className={cn(buttonVariants({ variant, size, className }))} {...props}>
        {children}
      </Slot>
    )
  }
  return (
    <button
      ref={ref}
      type={type ?? "button"}
      className={cn(buttonVariants({ variant, size, className }))}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && <Spinner />}
      {children}
    </button>
  )
})

export { Button, Spinner }

import { forwardRef } from "react"
import { ChevronDown } from "lucide-react"

import { cn } from "@/lib/utils"

/** Shared look for text inputs, textareas and selects. */
const controlClass =
  "w-full min-w-0 rounded-xl border border-gray-200 bg-white px-3.5 text-[15px] font-normal text-gray-900 outline-none transition-colors placeholder:text-gray-400 focus-visible:border-emerald-600 focus-visible:ring-2 focus-visible:ring-emerald-600/20 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-500 aria-invalid:border-rose-500 aria-invalid:ring-rose-500/20 sm:text-sm"

const Input = forwardRef(function Input({ className, type = "text", ...props }, ref) {
  return <input ref={ref} type={type} className={cn(controlClass, "h-10", className)} {...props} />
})

const Textarea = forwardRef(function Textarea({ className, ...props }, ref) {
  return <textarea ref={ref} className={cn(controlClass, "min-h-24 py-2.5 leading-relaxed", className)} {...props} />
})

/** Native select: accessible and comfortable on touch screens without extra code. */
const Select = forwardRef(function Select({ className, children, ...props }, ref) {
  return (
    <span className={cn("relative block", className)}>
      <select ref={ref} className={cn(controlClass, "h-10 appearance-none pr-9")} {...props}>
        {children}
      </select>
      <ChevronDown aria-hidden="true" className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-gray-600" />
    </span>
  )
})

export { Input, Textarea, Select }

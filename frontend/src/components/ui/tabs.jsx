import * as TabsPrimitive from "@radix-ui/react-tabs"

import { cn } from "@/lib/utils"

const Tabs = TabsPrimitive.Root

/**
 * Underlined tabs on a hairline; scrolls sideways when they do not fit.
 * The hairline is an inset shadow so the active tab's underline can sit on
 * top of it without a negative margin (which would add a vertical scrollbar).
 */
function TabsList({ className, ...props }) {
  return (
    <TabsPrimitive.List
      className={cn("-mx-4 flex gap-6 overflow-x-auto px-4 shadow-[inset_0_-1px_0_var(--color-gray-200)] sm:mx-0 sm:px-0", className)}
      {...props}
    />
  )
}

function TabsTrigger({ className, ...props }) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        "shrink-0 border-b-2 border-transparent pt-1 pb-3 text-sm font-medium whitespace-nowrap text-gray-500 outline-none transition-colors hover:text-gray-900 focus-visible:text-gray-900 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-emerald-600 data-[state=active]:border-emerald-600 data-[state=active]:text-gray-900",
        className
      )}
      {...props}
    />
  )
}

function TabsContent({ className, ...props }) {
  return <TabsPrimitive.Content className={cn("pt-8 outline-none", className)} {...props} />
}

export { Tabs, TabsList, TabsTrigger, TabsContent }

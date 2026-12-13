import { Toaster as Sonner } from "sonner"

/** App-wide toast outlet. */
function Toaster(props) {
  return (
    <Sonner
      theme="light"
      position="bottom-right"
      toastOptions={{
        classNames: {
          toast: "!rounded-2xl !border-gray-200/70 !text-gray-900 !shadow-[0_12px_32px_-16px_rgba(0,0,0,0.2)] !font-sans",
          description: "!text-gray-600",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }

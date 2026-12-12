import { Toaster as Sonner } from "sonner"

/** App-wide toast outlet. */
function Toaster(props) {
  return (
    <Sonner
      theme="light"
      position="bottom-right"
      toastOptions={{
        classNames: {
          toast: "!rounded-xl !border-gray-200 !text-gray-900 !shadow-lg !font-sans",
          description: "!text-gray-600",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }

import { cloneElement, useId } from "react"

import { cn } from "@/lib/utils"

function Label({ className, ...props }) {
  return <label className={cn("block text-sm font-medium text-gray-900", className)} {...props} />
}

/**
 * A labelled form control with optional hint and inline error.
 * Wires `id`, `aria-invalid` and `aria-describedby` onto its single child.
 */
function Field({ label, hint, error, optional = false, className, children }) {
  const id = useId()
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id}>
        {label}
        {optional && <span className="ml-1.5 font-normal text-gray-600">Optional</span>}
      </Label>
      {cloneElement(children, { id, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy })}
      {hint && !error && <p id={`${id}-hint`} className="text-[13px] text-gray-600">{hint}</p>}
      {error && <p id={`${id}-error`} className="text-[13px] text-rose-700">{error}</p>}
    </div>
  )
}

/** On/off control with a visible text label. */
function Switch({ checked, onCheckedChange, label, disabled, className }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "group inline-flex items-center gap-2.5 rounded-full text-sm font-medium text-gray-900 outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-600 disabled:opacity-50",
        className
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "relative h-5 w-9 rounded-full transition-colors",
          checked ? "bg-emerald-600" : "bg-gray-300"
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 left-0.5 size-4 rounded-full bg-white transition-transform",
            checked && "translate-x-4"
          )}
        />
      </span>
      {label}
    </button>
  )
}

export { Field, Label, Switch }

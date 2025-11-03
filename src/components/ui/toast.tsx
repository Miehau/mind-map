import * as React from "react"
import { cn } from "@/lib/utils"
import { X } from "lucide-react"

interface ToastProps {
  message: string
  onClose: () => void
}

export function Toast({ message, onClose }: ToastProps) {
  React.useEffect(() => {
    const timer = setTimeout(() => {
      onClose()
    }, 5000)

    return () => clearTimeout(timer)
  }, [onClose])

  return (
    <div className="fixed bottom-4 right-4 bg-red-600 text-white px-4 py-3 rounded-md shadow-2xl flex items-center gap-2 max-w-md z-[9999] border-2 border-red-400">
      <div className="flex-1 text-sm font-medium">{message}</div>
      <button
        onClick={onClose}
        className="hover:bg-red-700 rounded p-1"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}

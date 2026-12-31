'use client'

import { useState, type MouseEvent } from 'react'
import { Check, Copy } from 'lucide-react'
import { copyText } from '@/lib/clipboard'

export function CopyCodeButton({
  code,
  label = 'Salin kode kartu',
  withText = false,
  className = '',
}: {
  code: string
  label?: string
  withText?: boolean
  className?: string
}) {
  const [copied, setCopied] = useState(false)

  const copy = async (event: MouseEvent) => {
    event.stopPropagation()
    event.preventDefault()
    if (!code || !(await copyText(code))) return
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={copied ? 'Kode kartu tersalin' : label}
      title={copied ? 'Tersalin' : label}
      className={`inline-flex flex-shrink-0 items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-semibold text-muted-foreground transition hover:bg-primary/10 hover:text-primary ${className}`}
    >
      {copied ? <Check className="size-3 text-emerald-600" /> : <Copy className="size-3" />}
      {withText && <span>{copied ? 'Tersalin' : 'Salin'}</span>}
    </button>
  )
}

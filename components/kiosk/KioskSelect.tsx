// components/kiosk/KioskSelect.tsx
// Custom portal-based dropdown matching the Security modal's input height,
// rounded theme surface, and teal accent without clipping inside scroll areas.

'use client'

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown } from 'lucide-react'

export type KioskSelectOption = {
  value: string
  label: string
}

export function KioskSelect({
  id,
  value,
  options,
  onChange,
  placeholder,
  emptyMessage = 'Belum ada daftar pilihan',
  disabled = false,
  ariaLabel,
}: {
  id?: string
  value: string
  options: KioskSelectOption[]
  onChange: (next: string) => void
  placeholder: string
  emptyMessage?: string
  disabled?: boolean
  ariaLabel: string
}) {
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [coords, setCoords] = useState<{ top: number; left: number; width: number; maxHeight: number; openUp: boolean } | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)

  const selectedIndex = options.findIndex((opt) => opt.value === value)
  const selected = selectedIndex >= 0 ? options[selectedIndex] : null

  const openMenu = () => {
    if (disabled) return
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0)
    setCoords(null)
    setOpen(true)
  }

  const pick = (next: string) => {
    onChange(next)
    setOpen(false)
    triggerRef.current?.focus()
  }

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return
      setOpen(false)
    }
    const onWindowKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
      triggerRef.current?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onWindowKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onWindowKeyDown, true)
    }
  }, [open])

  useLayoutEffect(() => {
    if (!open) return
    const updatePosition = () => {
      const trigger = triggerRef.current
      if (!trigger) return
      const rect = trigger.getBoundingClientRect()
      const gap = 6
      const margin = 12
      const spaceBelow = window.innerHeight - rect.bottom - margin
      const spaceAbove = rect.top - margin
      const openUp = spaceBelow < 200 && spaceAbove > spaceBelow
      const available = Math.max(140, Math.min(256, (openUp ? spaceAbove : spaceBelow) - gap))
      const menuHeight = menuRef.current?.offsetHeight ?? available
      const top = openUp
        ? Math.max(margin, rect.top - Math.min(menuHeight, available) - gap)
        : rect.bottom + gap
      const width = Math.min(rect.width, window.innerWidth - margin * 2)
      const left = Math.min(Math.max(margin, rect.left), Math.max(margin, window.innerWidth - width - margin))
      setCoords({ top, left, width, maxHeight: available, openUp })
    }
    updatePosition()
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [open, options.length])

  useEffect(() => {
    if (!open) return
    const active = listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)
    active?.scrollIntoView({ block: 'nearest' })
  }, [open, activeIndex])

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (!open) openMenu()
      else setActiveIndex((i) => Math.min(i + 1, Math.max(0, options.length - 1)))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) openMenu()
      else setActiveIndex((i) => Math.max(i - 1, 0))
    } else if (event.key === 'Home' && open) {
      event.preventDefault()
      setActiveIndex(0)
    } else if (event.key === 'End' && open && options.length > 0) {
      event.preventDefault()
      setActiveIndex(options.length - 1)
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (!open) openMenu()
      else if (options[activeIndex]) pick(options[activeIndex].value)
    } else if (event.key === 'Tab' && open) {
      setOpen(false)
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={handleKeyDown}
        className={`flex h-10 w-full items-center justify-between gap-2 rounded-xl border bg-card px-3 text-left text-sm outline-none transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
          open
            ? 'border-ring ring-4 ring-ring/15'
            : 'border-input hover:border-primary/50 focus-visible:border-ring focus-visible:ring-4 focus-visible:ring-ring/15'
        }`}
      >
        <span className={`min-w-0 flex-1 truncate ${selected ? 'text-foreground' : 'text-muted-foreground'}`}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown className={`size-4 shrink-0 text-muted-foreground transition-transform duration-200 ${open ? 'rotate-180 text-primary' : ''}`} />
      </button>

      {open && typeof document !== 'undefined' && createPortal(
        <div
          ref={menuRef}
          style={{
            top: coords?.top ?? -9999,
            left: coords?.left ?? -9999,
            width: coords?.width ?? 'auto',
          }}
          className={`fixed z-[90] overflow-hidden rounded-2xl border border-border bg-card p-1.5 text-foreground shadow-2xl shadow-black/15 transition-opacity duration-150 ${
            coords ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <ul
            ref={listRef}
            role="listbox"
            aria-label={ariaLabel}
            style={{ maxHeight: coords?.maxHeight ?? 240 }}
            className="space-y-0.5 overflow-y-auto overscroll-contain pr-0.5"
          >
            {options.length === 0 ? (
              <li className="px-3 py-2.5 text-xs text-muted-foreground">{emptyMessage}</li>
            ) : (
              options.map((option, index) => {
                const isSelected = option.value === value
                const isActive = index === activeIndex
                return (
                  <li
                    key={`${option.value}-${index}`}
                    role="option"
                    aria-selected={isSelected}
                    data-index={index}
                    onMouseEnter={() => setActiveIndex(index)}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => pick(option.value)}
                    className={`flex cursor-pointer items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-sm transition-colors ${
                      isSelected
                        ? 'bg-primary/12 font-semibold text-primary'
                        : isActive
                          ? 'bg-primary/10 text-primary'
                          : 'text-foreground hover:bg-primary/10 hover:text-primary'
                    }`}
                  >
                    <span className="min-w-0 flex-1 break-words">{option.label}</span>
                    {isSelected && <Check className="size-4 shrink-0 text-primary" />}
                  </li>
                )
              })
            )}
          </ul>
        </div>,
        document.body,
      )}
    </>
  )
}


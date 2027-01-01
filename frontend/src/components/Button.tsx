import type { ComponentProps } from 'react'

const LOOKS = {
  main: 'bg-green font-semibold text-midnight hover:bg-green-strong',
  quiet: 'bg-well font-medium hover:bg-mist',
  danger: 'bg-raspberry-deep font-semibold text-white hover:bg-raspberry-strong',
}

interface Props extends ComponentProps<'button'> {
  look?: keyof typeof LOOKS
}

/** One main button per area of the screen. */
export function Button({ look = 'quiet', className = '', type = 'button', ...props }: Props) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-control px-4 py-2.5 whitespace-nowrap transition-colors disabled:opacity-60 ${LOOKS[look]} ${className}`}
      {...props}
    />
  )
}

interface IconButtonProps extends ComponentProps<'button'> {
  /** What it does, for the tooltip and for screen readers. */
  label: string
}

export function IconButton({ label, className = '', ...props }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`grid size-7 place-items-center rounded-lg text-quiet transition-colors hover:bg-mist hover:text-ink ${className}`}
      {...props}
    />
  )
}

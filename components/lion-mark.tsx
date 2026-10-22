import { cn } from '@/lib/utils'

export function LionMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('inline-block shrink-0 bg-accent', className)}
      style={{
        maskImage: 'url(/images/simba-icon.png)',
        WebkitMaskImage: 'url(/images/simba-icon.png)',
        maskSize: 'contain',
        WebkitMaskSize: 'contain',
        maskRepeat: 'no-repeat',
        WebkitMaskRepeat: 'no-repeat',
        maskPosition: 'center',
        WebkitMaskPosition: 'center',
      }}
    />
  )
}

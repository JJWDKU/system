import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

/** Tailwind 클래스 합치기 (shadcn/ui 부품이 쓴다) */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

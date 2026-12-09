import type { FC, ButtonHTMLAttributes } from 'react';
import clsx from 'clsx';
import { type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'outline' | 'ghost' | 'danger' | 'secondary';
  size?: 'sm' | 'md' | 'lg' | 'icon';
  isLoading?: boolean;
}

const Button: FC<ButtonProps> = ({ 
  children, 
  className, 
  variant = 'outline', 
  size = 'md', 
  isLoading, 
  disabled,
  ...props 
}) => {
  const baseStyles = "inline-flex items-center justify-center rounded-lg font-semibold transition-all duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.96] motion-reduce:transition-none motion-reduce:transform-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary-hex)]/50 disabled:pointer-events-none cursor-pointer select-none";
  
  const variants = {
    primary: "btn-spell-primary bg-[var(--color-primary-hex)] text-[var(--color-primary-text,white)] hover:opacity-95 shadow-sm active:shadow-none border border-black/5 dark:border-white/10 disabled:bg-[var(--color-surface-2)] disabled:text-[var(--color-text-muted)] disabled:border-[var(--color-border)] disabled:shadow-none",
    outline: "bg-[var(--color-surface)] border border-[var(--color-divider)] text-[var(--color-text)] hover:bg-[var(--color-surface-2)] shadow-2xs active:bg-[var(--color-surface-offset)] disabled:opacity-55",
    secondary: "bg-[var(--color-surface-2)] border border-[var(--color-divider)] text-[var(--color-text)] hover:bg-[var(--color-surface-offset)] shadow-2xs active:bg-[var(--color-surface-2)]/80 disabled:opacity-55",
    ghost: "bg-transparent text-[var(--color-text-muted)] hover:bg-[var(--color-surface-2)] hover:text-[var(--color-text)] disabled:opacity-55",
    danger: "bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 active:bg-rose-500/25 disabled:opacity-55",
  };

  const sizes = {
    sm: "px-3 py-2 sm:py-1.5 min-h-[44px] sm:min-h-[32px] text-xs gap-1.5",
    md: "px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-[38px] text-sm gap-2",
    lg: "px-6 py-3 sm:py-2.5 min-h-[48px] sm:min-h-[44px] text-base gap-2.5",
    icon: "p-2 min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center",
  };

  return (
    <button 
      className={clsx(
        cn(baseStyles, variants[variant], sizes[size], className)
      )}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? (
        <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full motion-safe:animate-spin" />
      ) : children}
    </button>
  );
};

export default Button;

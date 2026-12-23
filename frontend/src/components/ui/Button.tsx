import * as React from 'react';
import { cn } from '../../lib/cn';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
};

const variantClasses: Record<Variant, string> = {
  primary: 'h-btn-primary',
  secondary: 'h-btn-ghost',
  ghost: 'h-btn-ghost',
  danger: 'h-btn-danger',
};

const sizeClasses: Record<Size, string> = {
  sm: 'h-btn-sm',
  md: '',
  lg: 'h-btn-lg',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = 'secondary', size = 'md', type, ...props },
  ref
) {
  return (
    <button
      ref={ref}
      type={type ?? 'button'}
      className={cn('h-btn', variantClasses[variant], sizeClasses[size], className)}
      {...props}
    />
  );
});

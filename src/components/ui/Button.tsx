import React from 'react';
import { cn } from './utils';

const buttonVariants = {
    variant: {
      default: "bg-primary text-primary-foreground hover:bg-primary/90",
      destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
      outline: "border border-input bg-background hover:bg-accent hover:text-accent-foreground",
      secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
      ghost: "hover:bg-accent hover:text-accent-foreground",
      link: "text-primary underline-offset-4 hover:underline",
    },
    // A finger needs 40 px, also where a smaller size is asked for
    size: {
      default: "h-10 no-hover:min-h-10 px-4 py-2 [&>svg]:h-4 [&>svg]:w-4",
      sm: "h-9 no-hover:min-h-10 rounded-lg px-3 [&>svg]:h-4 [&>svg]:w-4",
      lg: "h-11 rounded-lg px-8",
      icon: "h-10 w-10 no-hover:min-h-10 no-hover:min-w-10",
    },
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: keyof typeof buttonVariants.variant;
    size?: keyof typeof buttonVariants.size;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
    ({ className, variant = 'default', size = 'default', children, ...props }, ref) => {
        
        const baseClasses = 'inline-flex items-center justify-center whitespace-nowrap rounded-lg text-sm font-medium transition-colors ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 gap-2 flex-shrink-0 enabled:active:scale-[0.97] [transition-property:color,background-color,border-color,scale,transform]';
        const variantClasses = buttonVariants.variant[variant];
        const sizeClasses = buttonVariants.size[size];

        return (
            <button
                ref={ref}
                className={cn(baseClasses, variantClasses, sizeClasses, className)}
                {...props}
            >
                {children}
            </button>
        );
    }
);
Button.displayName = "Button";

export { Button, buttonVariants };
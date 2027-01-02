import { ComponentProps, FC } from 'react';
import { cn, inputClasses, textareaClasses } from './utils';

export const Input: FC<ComponentProps<'input'>> = ({ className, ...props }) => <input className={cn(inputClasses, className)} {...props} />;
export const Textarea: FC<ComponentProps<'textarea'>> = ({ className, ...props }) => <textarea className={cn(textareaClasses, className)} {...props} />;

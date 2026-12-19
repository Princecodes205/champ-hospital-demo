import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Input } from './Input';
import { Button } from './Button';

interface PasswordInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  label?: string;
  value: string;
  onValueChange: (value: string) => void;
  error?: string;
  className?: string;
  disabled?: boolean;
  required?: boolean;
}

// Shared password input with a show/hide eye toggle.
// Reused on every password field in the app (login, create staff, reset password).
// Never changes login logic or error messages.
export const PasswordInput = ({
  label,
  value,
  onValueChange,
  error,
  className = '',
  disabled,
  required,
  ...props
}: PasswordInputProps) => {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div className="relative w-full flex flex-col gap-1.5">
      {label && (
        <label className="text-sm font-medium text-foreground/80">{label}</label>
      )}
      <Input
        label=" "
        type={showPassword ? 'text' : 'password'}
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        error={error}
        required={required}
        disabled={disabled}
        className={`pr-10 ${className}`}
        {...props}
      />
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => setShowPassword(!showPassword)}
        disabled={disabled}
        className="absolute right-3 top-9 p-1 px-2 opacity-60 hover:opacity-100 disabled:opacity-50"
        aria-label={showPassword ? 'Hide password' : 'Show password'}
      >
        {showPassword ? (
          <EyeOff strokeWidth={1.5} className="w-4 h-4 shrink-0" />
        ) : (
          <Eye strokeWidth={1.5} className="w-4 h-4 shrink-0" />
        )}
      </Button>
    </div>
  );
};

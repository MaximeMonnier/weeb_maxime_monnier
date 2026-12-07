import React from "react";
import { buttonClasses, type ButtonStyle } from "./buttonClasses";

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> &
  ButtonStyle & { ref?: React.Ref<HTMLButtonElement> };

export default function Button({
  variant,
  size,
  fullWidth,
  rond,
  className,
  ...props
}: ButtonProps) {
  return (
    <button
      className={buttonClasses({ variant, size, fullWidth, rond, className })}
      {...props}
    />
  );
}

import { Link, type LinkProps } from "react-router-dom";
import { cx } from "../../../lib/cx";

export default function TextLink({ className, ...props }: LinkProps) {
  return (
    <Link
      className={cx("text-accent hover:underline rounded", className)}
      {...props}
    />
  );
}

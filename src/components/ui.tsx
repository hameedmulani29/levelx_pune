import Link from "next/link";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { APP_NAME } from "@/lib/config";
import { Icon, type IconName } from "./icons";
import { STAGE_TEXT } from "@/lib/orderSim";
import type { OrderStatus } from "@/lib/types";

/* -------------------------------------------------------------------------- */
/*                                  Branding                                  */
/* -------------------------------------------------------------------------- */

export function BrandMark({ size = "md", showWordmark = true }: { size?: "sm" | "md" | "lg"; showWordmark?: boolean }) {
  const heightClass = size === "lg" ? "h-12" : size === "sm" ? "h-7" : "h-8";
  const markSize = size === "lg" ? "h-12 w-12" : size === "sm" ? "h-7 w-7" : "h-9 w-9";

  return (
    <span className="inline-flex shrink-0 items-center">
      {showWordmark ? (
        // eslint-disable-next-line @next/next/no-img-element -- local trimmed logo PNG preserves exact crisp aspect ratio
        <img
          src="/zuno-logo.png"
          alt={APP_NAME}
          width={452}
          height={120}
          className={`${heightClass} w-auto object-contain`}
        />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- local trimmed icon PNG for compact mobile/card slots
        <img
          src="/zuno-mark.png"
          alt={APP_NAME}
          width={128}
          height={128}
          className={`${markSize} object-contain`}
        />
      )}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/*                                  Buttons                                   */
/* -------------------------------------------------------------------------- */

export type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "destructive" | "ai" | "icon";
export type ButtonSize = "sm" | "md" | "lg";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-forest text-white hover:bg-deep shadow-xs active:scale-[0.99]",
  secondary: "bg-mint text-deep border border-brand-200 hover:bg-brand-100",
  outline: "border border-line-strong bg-white text-ink hover:border-forest hover:bg-mint/40",
  ghost: "bg-transparent text-ink-secondary hover:bg-surface-sunk hover:text-ink",
  destructive: "bg-danger text-white hover:bg-danger-hover shadow-xs",
  ai: "border border-lavender-200 bg-lavender-50 text-lavender-700 hover:border-lavender hover:bg-lavender-200/40",
  icon: "border border-line bg-white text-ink hover:bg-surface-sunk",
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: "h-9 px-3 text-[13px] rounded-xl",
  md: "h-12 px-5 text-[14px] rounded-xl", // 48px target (within 46–50px spec)
  lg: "h-[50px] px-6 text-[15px] rounded-xl",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  disabled,
  type = "button",
  className = "",
  children,
  ...rest
}: ButtonProps) {
  const isIcon = variant === "icon";
  const sizeClass = isIcon
    ? size === "sm"
      ? "h-9 w-9 rounded-xl"
      : size === "lg"
        ? "h-[50px] w-[50px] rounded-xl"
        : "h-11 w-11 rounded-xl"
    : BUTTON_SIZES[size];

  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex shrink-0 items-center justify-center gap-2 font-bold transition duration-150 disabled:cursor-not-allowed disabled:opacity-55 ${BUTTON_VARIANTS[variant]} ${sizeClass} ${className}`}
      {...rest}
    >
      {loading && (
        <span
          className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
          aria-hidden
        />
      )}
      {children}
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/*                               Form Controls                                */
/* -------------------------------------------------------------------------- */

const CONTROL_BASE =
  "w-full rounded-xl border border-line bg-surface px-3.5 text-[14px] text-ink placeholder:text-ink-subtle outline-none transition duration-150 focus:border-forest focus:ring-2 focus:ring-forest/15 disabled:cursor-not-allowed disabled:bg-surface-sunk disabled:opacity-65";

export function Input({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`h-12 ${CONTROL_BASE} ${className}`} {...props} />;
}

export function Textarea({ className = "", ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`min-h-24 py-3 ${CONTROL_BASE} ${className}`} {...props} />;
}

export function Select({ className = "", children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={`h-12 ${CONTROL_BASE} pr-8 ${className}`} {...props}>
      {children}
    </select>
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
  className = "",
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string | null;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      <label htmlFor={htmlFor} className="block text-[13px] font-bold text-ink">
        {label}
      </label>
      {hint && <p className="text-[12px] text-ink-muted">{hint}</p>}
      {children}
      {error && (
        <p role="alert" className="text-[12px] font-semibold text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function Checkbox({
  label,
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode }) {
  return (
    <label className={`inline-flex min-h-10 cursor-pointer items-center gap-2.5 text-[14px] text-ink ${className}`}>
      <input type="checkbox" className="h-4 w-4 rounded accent-forest" {...props} />
      <span>{label}</span>
    </label>
  );
}

export function Radio({
  label,
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode }) {
  return (
    <label className={`inline-flex min-h-10 cursor-pointer items-center gap-2.5 text-[14px] text-ink ${className}`}>
      <input type="radio" className="h-4 w-4 accent-forest" {...props} />
      <span>{label}</span>
    </label>
  );
}

/* -------------------------------------------------------------------------- */
/*                                 Surfaces                                   */
/* -------------------------------------------------------------------------- */

export function Card({
  variant = "default",
  className = "",
  children,
}: {
  variant?: "default" | "soft" | "mint" | "ai";
  className?: string;
  children: ReactNode;
}) {
  const styles = {
    default: "border-line bg-surface shadow-[var(--shadow-card)]",
    soft: "border-line bg-surface-sunk",
    mint: "border-brand-200 bg-mint",
    ai: "border-lavender-200 bg-lavender-50",
  };
  return <div className={`rounded-2xl border p-4 sm:p-5 ${styles[variant]} ${className}`}>{children}</div>;
}

export function SectionCard({
  title,
  subtitle,
  action,
  children,
  className = "",
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-3xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6 ${className}`}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-section-title text-ink">{title}</h2>
          {subtitle && <p className="text-supporting mt-0.5">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Divider({ className = "" }: { className?: string }) {
  return <hr className={`border-t border-line ${className}`} />;
}

export function Skeleton({ className = "h-12 w-full rounded-xl" }: { className?: string }) {
  return <div className={`skeleton ${className}`} aria-hidden />;
}

export type BadgeTone = "neutral" | "brand" | "lime" | "coral" | "sun" | "ai" | "success" | "warning" | "danger" | "info";

const BADGE_STYLES: Record<BadgeTone, string> = {
  neutral: "border-line bg-surface-sunk text-ink-secondary",
  brand: "border-brand-200 bg-mint text-deep",
  lime: "border-transparent bg-lime text-deep",
  coral: "border-coral-200 bg-coral-50 text-coral-700",
  sun: "border-sun-200 bg-sun-50 text-sun-700",
  ai: "border-lavender-200 bg-lavender-50 text-lavender-700",
  success: "border-success-200 bg-success-50 text-deep",
  warning: "border-warning-200 bg-warning-50 text-warning",
  danger: "border-danger-200 bg-danger-50 text-danger",
  info: "border-info-200 bg-info-50 text-info",
};

export function Badge({
  tone = "neutral",
  children,
  className = "",
}: {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold tracking-wide ${BADGE_STYLES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/*                            Feedback & States                               */
/* -------------------------------------------------------------------------- */

type NoticeTone = "info" | "success" | "warning" | "danger" | "ai";

const NOTICE_STYLES: Record<NoticeTone, string> = {
  info: "border-info-200 bg-info-50 text-info",
  success: "border-success-200 bg-success-50 text-deep",
  warning: "border-warning-200 bg-warning-50 text-warning",
  danger: "border-danger-200 bg-danger-50 text-danger",
  ai: "border-lavender-200 bg-lavender-50 text-lavender-700",
};

export function Notice({
  tone = "info",
  children,
  className = "",
  role,
}: {
  tone?: NoticeTone;
  children: ReactNode;
  className?: string;
  role?: "alert" | "status";
}) {
  return (
    <div
      role={role ?? (tone === "danger" ? "alert" : "status")}
      className={`rounded-xl border px-3.5 py-2.5 text-[14px] font-medium leading-5 ${NOTICE_STYLES[tone]} ${className}`}
    >
      {children}
    </div>
  );
}

const ORDER_STATUS_STYLES: Record<OrderStatus, string> = {
  placed: "border-info-200 bg-info-50 text-info",
  confirmed: "border-info-200 bg-info-50 text-info",
  packing: "border-sun-200 bg-sun-50 text-sun-700",
  out_for_delivery: "border-sun-200 bg-sun-50 text-sun-700",
  arrived: "border-brand-200 bg-mint text-deep",
  delivered: "border-success-200 bg-success-50 text-deep",
  cancelled: "border-line bg-surface-sunk text-ink-secondary",
};

export function OrderStatusPill({ status }: { status: OrderStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold tracking-wide ${ORDER_STATUS_STYLES[status]}`}
    >
      {STAGE_TEXT[status]}
    </span>
  );
}

export function EmptyState({
  icon = "package",
  title,
  description,
  action,
}: {
  icon?: IconName;
  title: string;
  description: string;
  action?: { label: string; href?: string; onClick?: () => void };
}) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-2.5 rounded-2xl border border-dashed border-line-strong bg-white px-8 py-12 text-center">
      <span
        className="mb-1 flex h-12 w-12 items-center justify-center rounded-xl border border-line bg-surface-sunk text-forest"
        aria-hidden
      >
        <Icon name={icon} className="h-5 w-5" />
      </span>
      <h2 className="text-card-title text-ink">{title}</h2>
      <p className="max-w-xs text-[14px] leading-6 text-ink-muted">{description}</p>
      {action?.href ? (
        <Link
          href={action.href}
          className="mt-3 inline-flex h-12 items-center justify-center rounded-xl bg-forest px-6 text-[14px] font-bold text-white shadow-xs transition duration-150 hover:bg-deep"
        >
          {action.label}
        </Link>
      ) : action?.onClick ? (
        <button
          type="button"
          onClick={action.onClick}
          className="mt-3 inline-flex h-12 items-center justify-center rounded-xl bg-forest px-6 text-[14px] font-bold text-white shadow-xs transition duration-150 hover:bg-deep"
        >
          {action.label}
        </button>
      ) : null}
    </div>
  );
}

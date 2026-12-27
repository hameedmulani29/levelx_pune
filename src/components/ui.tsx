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

export type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "destructive" | "ai" | "ai-solid" | "lime" | "icon";
export type ButtonSize = "sm" | "md" | "lg";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-forest text-white shadow-xs hover:bg-deep",
  secondary: "border border-brand-200 bg-mint text-deep hover:bg-brand-100",
  outline: "border border-line-strong bg-white text-ink hover:border-forest hover:bg-mint/40",
  ghost: "bg-transparent text-ink-secondary hover:bg-surface-sunk hover:text-ink",
  destructive: "bg-danger text-white shadow-xs hover:bg-danger-hover",
  ai: "border border-lavender-200 bg-lavender-50 text-lavender-700 hover:border-lavender hover:bg-lavender-200/40",
  "ai-solid": "bg-lavender text-ink shadow-xs hover:brightness-95",
  lime: "bg-lime text-deep shadow-xs hover:bg-lime-hover",
  icon: "border border-line bg-white text-ink hover:bg-surface-sunk",
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: "h-9 px-3.5 text-[13px] rounded-xl",
  md: "h-12 px-5 text-[14px] rounded-xl", // 48px target (within 46–50px spec)
  lg: "h-[50px] px-6 text-[15px] rounded-xl",
};

const BUTTON_BASE =
  "inline-flex shrink-0 touch-manipulation select-none items-center justify-center gap-2 font-bold transition duration-[var(--duration-fast)] ease-[var(--ease-standard)] active:scale-[0.97] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-55";

/** Shared button class builder, so links and buttons share identical styling. */
export function buttonClassName(variant: ButtonVariant = "primary", size: ButtonSize = "md", className = ""): string {
  const sizeClass =
    variant === "icon"
      ? size === "sm"
        ? "h-9 w-9 rounded-xl"
        : size === "lg"
          ? "h-[50px] w-[50px] rounded-xl"
          : "h-11 w-11 rounded-xl"
      : BUTTON_SIZES[size];
  return `${BUTTON_BASE} ${BUTTON_VARIANTS[variant]} ${sizeClass} ${className}`;
}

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
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClassName(variant, size, className)}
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
  "w-full rounded-xl border border-line bg-surface px-3.5 text-[14px] font-medium text-ink placeholder:text-ink-subtle outline-none transition duration-[var(--duration-fast)] focus:border-forest focus:ring-2 focus:ring-forest/15 aria-[invalid=true]:border-danger disabled:cursor-not-allowed disabled:border-line disabled:bg-surface-sunk disabled:text-ink-muted disabled:opacity-70";

/** Shared control class builder for native inputs used in client-only widgets. */
export function inputClassName(className = ""): string {
  return `h-12 ${CONTROL_BASE} ${className}`;
}

export function Input({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={inputClassName(className)} {...props} />;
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

const CHOICE_BASE =
  "h-[18px] w-[18px] shrink-0 cursor-pointer border-line accent-forest disabled:cursor-not-allowed disabled:opacity-55";

export function Checkbox({
  label,
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode }) {
  return (
    <label className={`inline-flex min-h-10 cursor-pointer items-center gap-2.5 text-[14px] text-ink ${className}`}>
      <input type="checkbox" className={`${CHOICE_BASE} rounded`} {...props} />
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
      <input type="radio" className={CHOICE_BASE} {...props} />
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
    <section className={`rounded-panel border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6 ${className}`}>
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

export function PageHeader({
  title,
  description,
  eyebrow,
  actions,
  align = "start",
  className = "",
}: {
  title: string;
  description?: ReactNode;
  eyebrow?: ReactNode;
  actions?: ReactNode;
  align?: "start" | "center";
  className?: string;
}) {
  return (
    <header
      className={`flex flex-wrap gap-3 ${
        align === "center" ? "flex-col items-center text-center" : "items-end justify-between"
      } ${className}`}
    >
      <div className={align === "center" ? "flex flex-col items-center" : "min-w-0"}>
        {eyebrow && <div className="mb-2">{eyebrow}</div>}
        <h1 className="text-page-title text-deep">{title}</h1>
        {description && (
          <p className={`text-supporting mt-1 text-[14px] ${align === "center" ? "max-w-xl" : "max-w-2xl"}`}>{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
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
/*                         Progress & status indicators                       */
/* -------------------------------------------------------------------------- */

const PROGRESS_TONES = {
  brand: "bg-forest",
  lime: "bg-lime",
  warning: "bg-warning-solid",
  danger: "bg-danger",
} as const;

const PROGRESS_SIZES = {
  sm: "h-2",
  md: "h-2.5",
  lg: "h-3",
} as const;

export function ProgressBar({
  value,
  label,
  tone = "brand",
  size = "md",
  className = "",
}: {
  value: number;
  label: string;
  tone?: keyof typeof PROGRESS_TONES;
  size?: keyof typeof PROGRESS_SIZES;
  className?: string;
}) {
  const pct = Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0));
  return (
    <div
      className={`w-full overflow-hidden rounded-full bg-surface-sunk ${PROGRESS_SIZES[size]} ${className}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
    >
      <div
        className={`h-full rounded-full transition-all duration-300 ${PROGRESS_TONES[tone]}`}
        style={{ width: `${pct}%` }}
      />
    </div>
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

const NOTICE_ICONS: Record<NoticeTone, IconName> = {
  info: "info",
  success: "check-circle",
  warning: "alert",
  danger: "alert",
  ai: "sparkles",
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
      className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-[14px] font-medium leading-5 ${NOTICE_STYLES[tone]} ${className}`}
    >
      <Icon name={NOTICE_ICONS[tone]} className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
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
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold tracking-wide ${ORDER_STATUS_STYLES[status]}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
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
  const ctaClass = buttonClassName("primary", "md", "mt-3");
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-2.5 rounded-panel border border-dashed border-line-strong bg-white px-8 py-12 text-center">
      <span
        className="mb-1 flex h-12 w-12 items-center justify-center rounded-xl border border-line bg-surface-sunk text-forest"
        aria-hidden
      >
        <Icon name={icon} className="h-5 w-5" />
      </span>
      <h2 className="text-card-title text-ink">{title}</h2>
      <p className="max-w-xs text-[14px] leading-6 text-ink-muted">{description}</p>
      {action?.href ? (
        <Link href={action.href} className={ctaClass}>
          {action.label}
        </Link>
      ) : action?.onClick ? (
        <button type="button" onClick={action.onClick} className={ctaClass}>
          {action.label}
        </button>
      ) : null}
    </div>
  );
}

export function ErrorState({
  title,
  description,
  icon = "alert",
  children,
  className = "",
}: {
  title: string;
  description: string;
  icon?: IconName;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={`mx-auto my-14 flex max-w-md flex-col items-center gap-2.5 rounded-panel border border-line bg-surface p-10 text-center shadow-[var(--shadow-card)] ${className}`}
    >
      <span
        className="mb-1 flex h-12 w-12 items-center justify-center rounded-xl border border-danger-200 bg-danger-50 text-danger"
        aria-hidden
      >
        <Icon name={icon} className="h-5 w-5" />
      </span>
      <h1 className="text-card-title text-ink">{title}</h1>
      <p className="max-w-xs text-[14px] leading-6 text-ink-muted">{description}</p>
      {children && <div className="mt-4 flex flex-wrap justify-center gap-3">{children}</div>}
    </div>
  );
}

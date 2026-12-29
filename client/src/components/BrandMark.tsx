import { cn } from "cn";

// The helpdesk's mark: an inbox tray with one message sorted into it.
export default function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground",
        className,
      )}
    >
      <svg viewBox="0 0 20 20" fill="none" className="size-[60%]">
        <path
          d="M2.5 11.5h4l1.25 2h4.5l1.25-2h4V16a1.5 1.5 0 0 1-1.5 1.5h-12A1.5 1.5 0 0 1 2.5 16v-4.5Z"
          fill="currentColor"
        />
        <rect x="5.5" y="2.5" width="9" height="6.5" rx="1" fill="var(--ai)" />
      </svg>
    </span>
  );
}

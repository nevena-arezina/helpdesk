import type { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  description: string;
  /** Buttons for the page's main action, set to the right of the title. */
  actions?: ReactNode;
}

// The title block every top-level page opens with.
export default function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="space-y-1">
        <h1 className="font-display text-[1.75rem] leading-tight">{title}</h1>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {actions}
    </div>
  );
}

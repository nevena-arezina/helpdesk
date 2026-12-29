import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatDateTime, formatRelative } from "@/lib/format";

interface RelativeTimeProps {
  /** ISO timestamp. */
  date: string;
  className?: string;
}

// "2 hours ago", with the exact date and time on hover. Times a week old or
// more already show the date, so they get no tooltip.
export default function RelativeTime({ date, className }: RelativeTimeProps) {
  const relative = formatRelative(date);
  const absolute = formatDateTime(date);

  if (relative === absolute) {
    return (
      <time dateTime={date} className={className}>
        {absolute}
      </time>
    );
  }

  return (
    <Tooltip>
      <TooltipTrigger render={<time dateTime={date} className={className} />}>
        {relative}
      </TooltipTrigger>
      <TooltipContent>{absolute}</TooltipContent>
    </Tooltip>
  );
}

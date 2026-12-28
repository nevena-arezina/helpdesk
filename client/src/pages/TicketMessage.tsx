import { useLayoutEffect, useRef, useState } from "react";
import DOMPurify from "dompurify";
import { senderTypeLabel, type SenderType } from "core/constants/sender-type.ts";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { cn } from "cn";
import { formatDateTime, initials } from "@/lib/format";

interface TicketMessageProps {
  name: string;
  /** Shown under the name, e.g. the sender's email address. */
  description?: string;
  senderType: SenderType;
  createdAt: string;
  body: string;
  /** The email's HTML part, if it had one. Shown instead of body, sanitized. */
  bodyHtml?: string | null;
  /** Cut bodies longer than 8 lines short, with a "Show more" button. */
  collapsible?: boolean;
}

// One message in a ticket's conversation: the original email or a reply.
// Agent messages are tinted so the two sides are easy to tell apart.
export default function TicketMessage({
  name,
  description,
  senderType,
  createdAt,
  body,
  bodyHtml,
  collapsible = false,
}: TicketMessageProps) {
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const collapsed = collapsible && !expanded;

  // Whether the body is cut short depends on how it wraps at the current
  // width, so measure the clamped text, and again whenever its size changes.
  // While expanded nothing is clamped, so the last measurement stands.
  useLayoutEffect(() => {
    const el = bodyRef.current;
    if (!collapsed || !el) return;
    const measure = () => setOverflows(el.scrollHeight > el.clientHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [collapsed, body, bodyHtml]);

  return (
    <Card className={cn(senderType === "agent" && "bg-muted/50")}>
      <CardHeader className="flex flex-row items-center gap-3">
        <Avatar>
          <AvatarFallback
            className={cn(
              "text-xs font-medium",
              senderType === "agent" && "bg-primary text-primary-foreground",
            )}
          >
            {initials(name)}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          {/* Wraps rather than cutting the name off on narrow screens. */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <CardTitle className="break-words">{name}</CardTitle>
            <Badge variant="outline">{senderTypeLabel[senderType]}</Badge>
          </div>
          {description && <CardDescription className="truncate">{description}</CardDescription>}
        </div>
        <time dateTime={createdAt} className="shrink-0 text-xs text-muted-foreground">
          {formatDateTime(createdAt)}
        </time>
      </CardHeader>
      <Separator />
      <CardContent>
        {bodyHtml ? (
          // Email HTML comes from outside senders: sanitize it to prevent XSS.
          <div
            ref={bodyRef}
            className={cn("text-sm leading-relaxed break-words", collapsed && "line-clamp-8")}
            dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(bodyHtml) }}
          />
        ) : (
          <div
            ref={bodyRef}
            className={cn(
              "text-sm leading-relaxed whitespace-pre-wrap break-words",
              collapsed && "line-clamp-8",
            )}
          >
            {body}
          </div>
        )}
        {collapsible && overflows && (
          <Button
            variant="link"
            size="sm"
            className="mt-1 h-auto px-0"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? "Show less" : "Show more"}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

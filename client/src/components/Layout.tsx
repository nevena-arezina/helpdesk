import { Link, NavLink, Outlet, useNavigate } from "react-router";
import { Inbox, LayoutDashboard, LogOut, type LucideIcon, Users } from "lucide-react";
import { Role } from "core/constants/role.ts";
import { signOut, useSession } from "@/lib/auth-client";
import { initials } from "@/lib/format";
import { useTicketStats } from "@/hooks/use-ticket-stats";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { cn } from "cn";
import BrandMark from "./BrandMark";

interface NavItemProps {
  to: string;
  icon: LucideIcon;
  label: string;
  /** A number shown at the end of the item, e.g. how many tickets are open. */
  count?: number;
  countLabel?: string;
}

function NavItem({ to, icon: Icon, label, count, countLabel }: NavItemProps) {
  return (
    <NavLink
      to={to}
      end={to === "/"}
      className={({ isActive }) =>
        cn(
          "flex h-8 shrink-0 items-center gap-2.5 rounded-md px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          isActive && "bg-background text-foreground shadow-xs ring-1 ring-border hover:bg-background",
        )
      }
    >
      <Icon className="size-4" aria-hidden />
      {label}
      {/* Keeps the link's name readable: "Tickets 14 open". */}
      {count !== undefined && " "}
      {count !== undefined && (
        <span className="ml-auto pl-2 text-xs text-muted-foreground tabular-nums">
          {count.toLocaleString("en")}
          <span className="sr-only"> {countLabel}</span>
        </span>
      )}
    </NavLink>
  );
}

export default function Layout() {
  const { data: session } = useSession();
  const { data: stats } = useTicketStats();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate("/login", { replace: true });
  };

  const user = session?.user;

  return (
    <div className="min-h-screen bg-canvas">
      {/* A column down the left on large screens; a bar across the top below that. */}
      {/* Small screens: brand and user on one row, the nav under them. */}
      <aside className="flex flex-wrap items-center gap-x-2 gap-y-3 border-b px-3 py-3 lg:fixed lg:inset-y-0 lg:w-60 lg:flex-col lg:flex-nowrap lg:items-stretch lg:gap-6 lg:border-b-0 lg:py-5">
        <div className="flex flex-1 items-center px-1.5 lg:flex-none">
          <Link
            to="/"
            className="flex items-center gap-2.5 rounded-md text-[0.9375rem] font-semibold tracking-tight focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <BrandMark />
            Helpdesk
          </Link>
        </div>

        <nav aria-label="Main" className="order-last flex w-full gap-1 overflow-x-auto lg:order-none lg:flex-col">
          <NavItem to="/" icon={LayoutDashboard} label="Dashboard" />
          <NavItem
            to="/tickets"
            icon={Inbox}
            label="Tickets"
            count={stats?.openTickets}
            countLabel="open"
          />
          {user?.role === Role.admin && <NavItem to="/users" icon={Users} label="Users" />}
        </nav>

        <div className="flex items-center gap-2.5 lg:mt-auto lg:border-t lg:px-1.5 lg:pt-3">
          <Avatar>
            <AvatarFallback className="bg-agent-soft text-xs font-medium text-primary">
              {user ? initials(user.name) : null}
            </AvatarFallback>
          </Avatar>
          <div className="hidden min-w-0 flex-1 leading-tight lg:block">
            <p className="truncate text-sm font-medium">{user?.name}</p>
            <p className="truncate text-xs text-muted-foreground capitalize">{user?.role}</p>
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Sign out"
            title="Sign out"
            className="text-muted-foreground"
            onClick={handleSignOut}
          >
            <LogOut />
          </Button>
        </div>
      </aside>

      <div className="lg:py-2 lg:pr-2 lg:pl-60">
        <main className="min-h-screen bg-background lg:min-h-[calc(100vh-1rem)] lg:rounded-xl lg:border lg:shadow-xs">
          <div className="mx-auto w-full max-w-[1200px] px-5 pt-6 pb-8 lg:px-10 lg:pt-6 lg:pb-10">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

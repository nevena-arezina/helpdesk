import { Link, NavLink, Outlet, useNavigate } from "react-router";
import { Role } from "core/constants/role.ts";
import { signOut, useSession } from "@/lib/auth-client";
import { Button, buttonVariants } from "@/components/ui/button";

export default function Layout() {
  const { data: session } = useSession();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate("/login", { replace: true });
  };

  return (
    <div className="min-h-screen flex flex-col">
      <nav className="flex items-center justify-between bg-background text-foreground border-b px-6 h-14">
        <div className="flex items-center gap-6">
          <Link to="/" className="text-lg font-bold">
            Helpdesk
          </Link>
          <NavLink
            to="/tickets"
            className={({ isActive }) =>
              buttonVariants({ variant: isActive ? "secondary" : "ghost" })
            }
          >
            Tickets
          </NavLink>
          {session?.user.role === Role.admin && (
            <NavLink
              to="/users"
              className={({ isActive }) =>
                buttonVariants({ variant: isActive ? "secondary" : "ghost" })
              }
            >
              Users
            </NavLink>
          )}
        </div>
        <div className="flex items-center gap-4">
          <span className="text-sm text-muted-foreground">{session?.user?.name}</span>
          <Button variant="outline" onClick={handleSignOut}>
            Sign out
          </Button>
        </div>
      </nav>
      <main className="flex-1 p-8 max-w-[1200px] w-full mx-auto">
        <Outlet />
      </main>
    </div>
  );
}

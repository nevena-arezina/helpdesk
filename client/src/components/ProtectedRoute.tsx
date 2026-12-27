import { Navigate, Outlet } from "react-router";
import { useSession } from "@/lib/auth-client";
import PageLoader from "@/components/PageLoader";

export default function ProtectedRoute() {
  const { data: session, isPending } = useSession();

  if (isPending) {
    return <PageLoader />;
  }

  if (!session) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}

import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import type { AdminRole } from "../api/accounts";
import { useAdminAuth } from "../context/AdminAuthContext";

interface ProtectedAdminRouteProps {
  children: ReactNode;
  allowedRoles?: AdminRole[];
}

export function ProtectedAdminRoute({ children, allowedRoles }: ProtectedAdminRouteProps) {
  const { isAuthenticated, isLoading, user } = useAdminAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <main className="auth-page" aria-busy="true">
        <section className="auth-card" style={{ textAlign: "center" }}>
          <h1 className="card-title">Verifying Admin Session</h1>
          <p className="card-subtitle">Checking your 3-layer authenticated session...</p>
        </section>
      </main>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <section className="card" role="alert">
        <h2 className="card-title">Insufficient Role Privileges</h2>
        <p className="card-subtitle">
          Your current role (<strong>{user.role}</strong>) does not have access to this administrative section.
        </p>
      </section>
    );
  }

  return <>{children}</>;
}

import React from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import styles from "./AdminLayout.module.css";
import { useAppSelector } from "@/store";
import { UserRole } from "@/types";
import { ROUTES } from "@/constants/routes";
import { Sidebar } from "../Sidebar";
import { AppHeader } from "../AppHeader";
import { BottomNav } from "../BottomNav";

const INTERVIEWER_PATHS = /^\/(workspaces\/[^/]+\/assessments(\/|$)|profile$|$)/;

export function AdminLayout() {
  const { isAuthenticated, user } = useAppSelector((s) => s.auth);
  const { pathname } = useLocation();

  if (!isAuthenticated) return <Navigate to={ROUTES.ADMIN.LOGIN} replace />;

  // Explicit allowlist — only admin/super_admin may enter. Any other role
  // (candidate, undefined, unknown) is rejected to prevent privilege escalation.
  const isAdmin =
    user?.role === UserRole.ADMIN ||
    user?.role === UserRole.SUPER_ADMIN ||
    user?.role === UserRole.INTERVIEWER;
  if (user?.role === UserRole.CANDIDATE) return <Navigate to={ROUTES.ADMIN.NO_ACCESS} replace />;
  else if (!isAdmin) return <Navigate to={ROUTES.ADMIN.LOGIN} replace />;

  // Interviewers are limited to the assessments area (list, detail, candidate view) and profile.
  if (user?.role === UserRole.INTERVIEWER && !INTERVIEWER_PATHS.test(pathname)) {
    return <Navigate to={ROUTES.ROOT} replace />;
  }

  return (
    <div className={styles.layout}>
      <Sidebar />
      <div className={styles.main}>
        <AppHeader />
        <main className={styles.content}>
          <Outlet />
        </main>
      </div>
      <BottomNav />
    </div>
  );
}

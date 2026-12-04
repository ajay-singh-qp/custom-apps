"use client";

import type { IOauthUser } from "@npm-questionpro/questionpro-global-oauth";
import {
  WuAppHeader,
  WuFooter,
  WuSidebar,
  WuSidebarContent,
  WuSidebarGroup,
  WuSidebarItem,
  WuSidebarMenu,
} from "@npm-questionpro/wick-ui-lib";
import Link from "next/link";
import React from "react";

import classes from "./AppShell.module.css";
import { LogoutForm } from "./LogoutForm";

const PRODUCT_NAME = "My App";
const HOME_LINK = "/";
const FOOTER_TEXT = "My App • Built with Custom Apps";

export interface IAppShellProps {
  children: React.ReactNode;
  // Absent while OAuth is off: the header then shows no account menu/logout.
  user?: IOauthUser;
}

function toHeaderAccount(user: IOauthUser) {
  return {
    profile: {
      title: `${user.firstName} ${user.lastName}`,
      subtitle: user.email,
      initials:
        user.initials || `${user.firstName[0] ?? ""}${user.lastName[0] ?? ""}`,
    },
  };
}

const SidebarNav: React.FC = () => (
  <WuSidebarContent>
    <WuSidebarGroup label="Navigation">
      <WuSidebarMenu>
        {/* Replace with your own navigation items. */}
        <WuSidebarItem Icon={<i className="wm-home" aria-hidden />} isActive>
          <Link href={HOME_LINK} className={classes.sidebarNavLink}>
            Home
          </Link>
        </WuSidebarItem>
      </WuSidebarMenu>
    </WuSidebarGroup>
  </WuSidebarContent>
);

export const AppShell: React.FC<IAppShellProps> = ({ children, user }) => (
  <LogoutForm>
    {(handleLogout) => (
      <div className={classes.appLayout}>
        <WuAppHeader
          productName={PRODUCT_NAME}
          homeLink={HOME_LINK}
          categories={[]}
          user={user ? toHeaderAccount(user) : undefined}
          onLogout={user ? handleLogout : undefined}
        >
          {/* Theme toggle rendered into the header's center area */}
          <div className="app-theme-toggle" data-testid="theme-toggle">
            <ThemeToggle />
          </div>
        </WuAppHeader>
        <div className={classes.appLayoutBody}>
          <WuSidebar
            Sidebar={<SidebarNav />}
            className={classes.appLayoutSidebar}
          >
            <main className={classes.appLayoutContent}>{children}</main>
          </WuSidebar>
        </div>
        <WuFooter className={classes.appLayoutFooter}>{FOOTER_TEXT}</WuFooter>
      </div>
      )}
    </LogoutForm>
);

// Client-only theme toggle component. Keeps state in localStorage and respects
// prefers-color-scheme when no explicit preference is saved.
function ThemeToggle() {
  const [theme, setTheme] = React.useState<"light" | "dark">(() => {
    if (typeof window === "undefined") return "light";
    try {
      const stored = window.localStorage.getItem("theme");
      if (stored === "light" || stored === "dark") return stored;
      return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    } catch (_e) {
      return "light";
    }
  });

  React.useEffect(() => {
    try {
      if (theme === "dark") document.documentElement.classList.add("dark");
      else document.documentElement.classList.remove("dark");
      window.localStorage.setItem("theme", theme);
    } catch (_e) {
      // ignore storage errors
    }
  }, [theme]);

  const toggle = () => setTheme((t) => (t === "dark" ? "light" : "dark"));

  return (
    <button
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      title={theme === "dark" ? "Light mode" : "Dark mode"}
      onClick={toggle}
    >
      {theme === "dark" ? "☀️" : "🌙"}
    </button>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  LayoutDashboard,
  Sprout,
  Users,
  Wallet,
  HandCoins,
  FlaskConical,
  UserCog,
  Settings,
  LogOut,
  Menu,
  CalendarCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/actions/auth";
import { clearUserOfflineData } from "@/lib/offline/db";
import { useOfflineStore } from "@/lib/offline/store";

const menuItems = [
  { href: "/", key: "dashboard" as const, icon: LayoutDashboard },
  { href: "/farms", key: "farm" as const, icon: Sprout },
  { href: "/labour", key: "labour" as const, icon: Users },
  { href: "/accounts", key: "accounts" as const, icon: Wallet },
  { href: "/payroll", key: "payroll" as const, icon: HandCoins },
  { href: "/fertiliser", key: "fertiliser" as const, icon: FlaskConical },
  { href: "/users", key: "users" as const, icon: UserCog },
  { href: "/settings", key: "setting" as const, icon: Settings },
];

const bottomItems = [
  { href: "/", key: "dashboard" as const, icon: LayoutDashboard },
  { href: "/attendance", key: "attendance" as const, icon: CalendarCheck },
  { href: "/labour", key: "labour" as const, icon: Users },
  { href: "/accounts", key: "accounts" as const, icon: Wallet },
];

export function DesktopSidebar() {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const router = useRouter();
  const queueCount = useOfflineStore((s) => s.queueCount);

  const handleLogout = async () => {
    if (queueCount > 0) {
      const ok = window.confirm(t("logoutUnsynced"));
      if (!ok) return;
    }
    await clearUserOfflineData();
    await signOut();
    router.push("/login");
    router.refresh();
  };

  return (
    <aside className="hidden lg:flex w-56 flex-col border-r border-border bg-card min-h-screen sticky top-0">
      <div className="p-4 font-bold text-lg text-primary">{t("appBrand")}</div>
      <nav className="flex-1 px-2 space-y-1">
        {menuItems.map(({ href, key, icon: Icon }) => {
          const active =
            href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-3 px-3 py-3 rounded-lg min-h-12 text-sm font-medium",
                active ? "bg-primary text-white" : "text-foreground hover:bg-background"
              )}
            >
              <Icon className="h-5 w-5" />
              {t(key)}
            </Link>
          );
        })}
      </nav>
      <button
        onClick={handleLogout}
        className="m-2 flex items-center gap-3 px-3 py-3 rounded-lg min-h-12 text-sm font-medium text-danger hover:bg-danger/5"
      >
        <LogOut className="h-5 w-5" />
        {t("logout")}
      </button>
    </aside>
  );
}

export function MobileMenu() {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const queueCount = useOfflineStore((s) => s.queueCount);

  const handleLogout = async () => {
    if (queueCount > 0) {
      const ok = window.confirm(t("logoutUnsynced"));
      if (!ok) return;
    }
    await clearUserOfflineData();
    await signOut();
    router.push("/login");
    router.refresh();
  };

  return (
    <>
      <Button
        size="icon"
        variant="ghost"
        className="lg:hidden"
        onClick={() => setOpen(true)}
        aria-label={t("menu")}
      >
        <Menu className="h-6 w-6" />
      </Button>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 w-[80%] max-w-xs bg-card p-4 overflow-y-auto">
            <p className="font-bold text-lg mb-4">{t("menu")}</p>
            {menuItems.map(({ href, key, icon: Icon }) => {
              const active =
                href === "/" ? pathname === "/" : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "flex items-center gap-3 px-3 py-3 rounded-lg min-h-12 mb-1",
                    active ? "bg-primary text-white" : "text-foreground"
                  )}
                >
                  <Icon className="h-5 w-5" />
                  {t(key)}
                </Link>
              );
            })}
            <button
              onClick={handleLogout}
              className="flex w-full items-center gap-3 px-3 py-3 rounded-lg min-h-12 text-danger mt-4"
            >
              <LogOut className="h-5 w-5" />
              {t("logout")}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function BottomNav() {
  const pathname = usePathname();
  const t = useTranslations("nav");

  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 bg-card border-t border-border lg:hidden">
      <div className="flex items-stretch justify-around max-w-lg mx-auto">
        {bottomItems.map(({ href, icon: Icon, key }) => {
          const isActive =
            href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex flex-col items-center justify-center gap-1 py-2 px-3 min-h-[56px] min-w-[72px] flex-1",
                isActive ? "text-primary" : "text-muted"
              )}
            >
              <Icon className="h-6 w-6" strokeWidth={isActive ? 2.5 : 2} />
              <span className="text-xs font-medium">{t(key)}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

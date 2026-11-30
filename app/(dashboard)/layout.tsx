import { BottomNav, DesktopSidebar } from "@/components/shared/AppNav";
import { PinLockProvider } from "@/components/shared/PinLock";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <PinLockProvider>
      <div className="min-h-screen bg-background flex">
        <DesktopSidebar />
        <div className="flex-1 min-w-0 pb-20 lg:pb-0">{children}</div>
      </div>
      <BottomNav />
    </PinLockProvider>
  );
}

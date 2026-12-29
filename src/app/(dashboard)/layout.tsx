import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { Moldura } from "@/components/layout/Moldura";
import { Toaster } from "sonner";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();

  if (!session) {
    redirect("/login");
  }

  const userName = session.user.name;
  const userRole = session.user.role;

  return (
    <div className="min-h-screen bg-surface-secondary">
      <Moldura userName={userName} userRole={userRole}>{children}</Moldura>

      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            fontFamily: "'Inter', sans-serif",
          },
          className: "border border-border",
        }}
        richColors
        closeButton
      />
    </div>
  );
}

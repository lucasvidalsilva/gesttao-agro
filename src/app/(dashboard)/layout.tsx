import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { Moldura } from "@/components/layout/Moldura";
import { COOKIE_TEMA, lerTema } from "@/lib/tema";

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

  const tema = lerTema((await cookies()).get(COOKIE_TEMA)?.value);

  return (
    <Moldura userName={userName} userRole={userRole} temaInicial={tema}>
      {children}
    </Moldura>
  );
}

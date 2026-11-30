import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getSessionContext } from "@/lib/auth/session";
import { listMembers, listInvitations } from "@/lib/actions/auth";
import { UsersClient } from "@/components/users/UsersClient";

export default async function UsersPage() {
  const ctx = await getSessionContext();
  if (!ctx) redirect("/login");
  if (ctx.role !== "owner") redirect("/");
  const t = await getTranslations("nav");
  const [members, invitations] = await Promise.all([
    listMembers(),
    listInvitations(),
  ]);
  return (
    <UsersClient
      title={t("users")}
      members={members}
      invitations={invitations}
    />
  );
}

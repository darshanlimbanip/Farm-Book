"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { TopBar } from "@/components/shared/TopBar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import {
  inviteMember,
  revokeMembership,
  cancelInvitation,
} from "@/lib/actions/auth";
import type { MembershipRole } from "@/lib/auth/roles";

export function UsersClient({
  title,
  members,
  invitations,
}: {
  title: string;
  members: Array<{
    id: string;
    user_id: string;
    role: string;
    status: string;
  }>;
  invitations: Array<{ id: string; email: string; role: string }>;
}) {
  const t = useTranslations("users");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<MembershipRole>("manager");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const invite = async () => {
    if (loading || !email.trim()) return;
    setLoading(true);
    setError("");
    const result = await inviteMember({ email, role });
    setLoading(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setEmail("");
    router.refresh();
  };

  return (
    <>
      <TopBar title={title} />
      <div className="px-4 py-4 space-y-6">
        <section>
          <h2 className="font-bold mb-2">{t("members")}</h2>
          {members.map((m) => (
            <Card key={m.id} className="mb-2">
              <CardContent className="p-4 flex justify-between items-center gap-2">
                <div>
                  <p className="font-medium text-sm truncate">{m.user_id}</p>
                  <p className="text-sm text-muted">
                    {t(`role_${m.role}`)} · {m.status}
                  </p>
                </div>
                {m.status === "active" && (
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={async () => {
                      if (!confirm(t("revokeConfirm"))) return;
                      const r = await revokeMembership(m.id);
                      if (r.error) alert(r.error);
                      router.refresh();
                    }}
                  >
                    {t("revoke")}
                  </Button>
                )}
              </CardContent>
            </Card>
          ))}
        </section>

        <section>
          <h2 className="font-bold mb-2">{t("invitations")}</h2>
          {invitations.map((i) => (
            <Card key={i.id} className="mb-2">
              <CardContent className="p-4 flex justify-between items-center">
                <div>
                  <p className="font-medium">{i.email}</p>
                  <p className="text-sm text-muted">{t(`role_${i.role}`)}</p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    await cancelInvitation(i.id);
                    router.refresh();
                  }}
                >
                  {tCommon("cancel")}
                </Button>
              </CardContent>
            </Card>
          ))}
          <div className="space-y-2 mt-3">
            <Input
              type="email"
              placeholder={t("emailPlaceholder")}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <div className="flex gap-2">
              {(["manager", "accountant", "owner"] as MembershipRole[]).map(
                (r) => (
                  <Button
                    key={r}
                    size="sm"
                    variant={role === r ? "default" : "outline"}
                    onClick={() => setRole(r)}
                  >
                    {t(`role_${r}`)}
                  </Button>
                )
              )}
            </div>
            {error && <p className="text-danger text-sm">{error}</p>}
            <Button className="w-full" onClick={invite} disabled={loading}>
              {t("invite")}
            </Button>
          </div>
        </section>
      </div>
    </>
  );
}

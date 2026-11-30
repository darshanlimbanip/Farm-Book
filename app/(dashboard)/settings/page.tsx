"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { TopBar } from "@/components/shared/TopBar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createClient } from "@/lib/supabase/client";
import {
  updateProfile,
  updatePassword,
  requestPasswordReset,
} from "@/lib/actions/auth";
import { saveLocalPin, clearLocalPin } from "@/components/shared/PinLock";
import { useOfflineStore } from "@/lib/offline/store";
import { flushOfflineQueue } from "@/lib/offline/sync";

export default function SettingsPage() {
  const t = useTranslations("settings");
  const tAuth = useTranslations("auth");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const { queueCount, isOnline } = useOfflineStore();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [userId, setUserId] = useState("");
  const [pin, setPin] = useState("");
  const [msg, setMsg] = useState("");
  const [password, setPassword] = useState("");

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return;
      setUserId(data.user.id);
      setEmail(data.user.email ?? "");
      const { data: owner } = await supabase
        .from("owners")
        .select("name, phone")
        .eq("id", data.user.id)
        .maybeSingle();
      if (owner) {
        setName(owner.name ?? "");
        setPhone(owner.phone ?? "");
      }
    });
  }, []);

  return (
    <>
      <TopBar title={t("title")} />
      <div className="px-4 py-4 space-y-6 max-w-lg">
        <section className="space-y-3">
          <h2 className="font-bold">{t("profile")}</h2>
          <div>
            <Label>{tAuth("nameLabel")}</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-2"
            />
          </div>
          <div>
            <Label>{tCommon("phone")}</Label>
            <Input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-2"
            />
          </div>
          <p className="text-sm text-muted">{email}</p>
          <Button
            onClick={async () => {
              const r = await updateProfile({ name, phone });
              setMsg(r.error ?? tCommon("success"));
              router.refresh();
            }}
          >
            {tCommon("save")}
          </Button>
        </section>

        <section className="space-y-3">
          <h2 className="font-bold">{t("password")}</h2>
          <Input
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={tAuth("passwordLabel")}
          />
          <Button
            variant="outline"
            onClick={async () => {
              const r = await updatePassword(password);
              setMsg(r.error ?? tCommon("success"));
            }}
          >
            {tAuth("savePassword")}
          </Button>
          <Button
            variant="ghost"
            onClick={async () => {
              if (!email) return;
              await requestPasswordReset(email);
              setMsg(tAuth("checkEmail"));
            }}
          >
            {tAuth("forgotPassword")}
          </Button>
        </section>

        <section className="space-y-3">
          <h2 className="font-bold">{t("pin")}</h2>
          <Input
            type="password"
            inputMode="numeric"
            maxLength={4}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
          />
          <div className="flex gap-2">
            <Button
              onClick={async () => {
                if (!userId || pin.length !== 4) return;
                await saveLocalPin(userId, pin);
                setMsg(tCommon("success"));
              }}
            >
              {t("setPin")}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                if (!userId) return;
                clearLocalPin(userId);
                setMsg(t("pinCleared"));
              }}
            >
              {t("clearPin")}
            </Button>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="font-bold">{t("sync")}</h2>
          <p className="text-sm text-muted">
            {isOnline ? tCommon("synced") : tCommon("offline")} · {queueCount}{" "}
            {t("pending")}
          </p>
          <Button variant="outline" onClick={() => flushOfflineQueue()}>
            {t("retrySync")}
          </Button>
        </section>

        {msg && <p className="text-sm text-primary">{msg}</p>}
      </div>
    </>
  );
}

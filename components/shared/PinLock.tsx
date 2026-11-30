"use client";

import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Lock } from "lucide-react";

async function hashPin(pin: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(pin);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

function pinKey(userId: string) {
  return `farmbook_pin_${userId}`;
}

export function PinLockScreen({
  userId,
  onUnlock,
}: {
  userId: string;
  onUnlock: () => void;
}) {
  const t = useTranslations("auth");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");

  const handleUnlock = async () => {
    const storedHash = localStorage.getItem(pinKey(userId));
    if (!storedHash) {
      onUnlock();
      return;
    }
    const hash = await hashPin(pin);
    if (hash === storedHash) {
      onUnlock();
    } else {
      setError(t("pinWrong"));
      setPin("");
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-background flex flex-col items-center justify-center px-6">
      <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-6">
        <Lock className="h-8 w-8 text-primary" />
      </div>
      <h1 className="text-2xl font-bold mb-8">{t("pinUnlock")}</h1>
      <div className="w-full max-w-sm space-y-4">
        <Input
          type="password"
          inputMode="numeric"
          maxLength={4}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
          className="text-2xl text-center tracking-[0.5em]"
          autoFocus
        />
        {error && <p className="text-danger text-sm text-center">{error}</p>}
        <Button
          className="w-full"
          size="lg"
          onClick={handleUnlock}
          disabled={pin.length !== 4}
        >
          {t("pinUnlock")}
        </Button>
      </div>
    </div>
  );
}

export function PinLockProvider({ children }: { children: React.ReactNode }) {
  const [locked, setLocked] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [hasPin, setHasPin] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => {
      const id = data.user?.id ?? null;
      setUserId(id);
      if (!id) {
        setHasPin(false);
        setLocked(false);
        return;
      }
      const pinHash = localStorage.getItem(pinKey(id));
      setHasPin(!!pinHash);
      setLocked(!!pinHash);
    });
  }, []);

  if (hasPin && locked && userId) {
    return (
      <PinLockScreen userId={userId} onUnlock={() => setLocked(false)} />
    );
  }

  return <>{children}</>;
}

export async function saveLocalPin(userId: string, pin: string) {
  const hash = await hashPin(pin);
  localStorage.setItem(pinKey(userId), hash);
}

export function clearLocalPin(userId: string) {
  localStorage.removeItem(pinKey(userId));
}

"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { BankDetailsInput } from "@/lib/actions/workers";

export function BankDetailsDialog({
  open,
  onClose,
  initial,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  initial?: BankDetailsInput;
  onSave: (data: BankDetailsInput) => void;
}) {
  const t = useTranslations("bank");
  const tCommon = useTranslations("common");
  const [form, setForm] = useState<BankDetailsInput>(initial ?? {});
  const [error, setError] = useState("");
  const [savedHint, setSavedHint] = useState(false);

  useEffect(() => {
    if (open) {
      setForm(initial ?? {});
      setError("");
      setSavedHint(false);
    }
  }, [open, initial]);

  const save = () => {
    if (form.bank_account && !/^\d+$/.test(form.bank_account.replace(/\s/g, ""))) {
      setError(t("invalidAccount"));
      return;
    }
    onSave(form);
    setSavedHint(true);
    onClose();
  };

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>{t("title")}</SheetTitle>
        </SheetHeader>
        <div className="space-y-3 mt-4">
          {(
            [
              ["bank_holder_name", t("holder")],
              ["bank_account", t("accountNo")],
              ["bank_ifsc", t("ifsc")],
              ["bank_name", t("bankName")],
              ["bank_address", t("bankAddress")],
              ["upi_id", t("upi")],
            ] as const
          ).map(([key, label]) => (
            <div key={key}>
              <Label>{label}</Label>
              <Input
                className="mt-1"
                inputMode={key === "bank_account" ? "numeric" : "text"}
                value={form[key] ?? ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, [key]: e.target.value }))
                }
              />
            </div>
          ))}
          {error && <p className="text-danger text-sm">{error}</p>}
          {savedHint && (
            <p className="text-success text-sm">{t("savedToForm")}</p>
          )}
          <Button className="w-full" onClick={save}>
            {tCommon("save")}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

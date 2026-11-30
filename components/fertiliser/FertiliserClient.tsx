"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { TopBar } from "@/components/shared/TopBar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { createFertiliserApplication } from "@/lib/actions/fertiliser";
import { compressImage, formatDate, toISODate } from "@/lib/utils";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";

export function FertiliserClient({
  title,
  items,
  farms,
}: {
  title: string;
  items: Array<{
    id: string;
    applied_on: string;
    product_name?: string | null;
    note?: string | null;
    photo_path?: string | null;
    farms?: { name?: string } | null;
  }>;
  farms: Array<{ id: string; name: string }>;
}) {
  const t = useTranslations("fertiliser");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [farmId, setFarmId] = useState(farms[0]?.id ?? "");
  const [date, setDate] = useState(toISODate(new Date()));
  const [product, setProduct] = useState("");
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<
    "idle" | "compressing" | "preview" | "uploading" | "saved"
  >("idle");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [error, setError] = useState("");

  const onFile = async (file: File | null) => {
    if (!file) return;
    setError("");
    setStatus("compressing");
    try {
      const compressed = await compressImage(file, 500);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      const url = URL.createObjectURL(compressed);
      setBlob(compressed);
      setPreviewUrl(url);
      setStatus("preview");
    } catch {
      setStatus("idle");
      setError(t("compressFailed"));
      setBlob(null);
      setPreviewUrl(null);
    }
  };

  const save = async () => {
    if (!farmId || !blob || status === "uploading") return;
    setStatus("uploading");
    const fd = new FormData();
    fd.set("farm_id", farmId);
    fd.set("applied_on", date);
    fd.set("product_name", product);
    fd.set("note", note);
    fd.set("photo", new File([blob], "fertiliser.jpg", { type: "image/jpeg" }));
    const result = await createFertiliserApplication(fd);
    if (result.error) {
      setError(result.error);
      setStatus("preview");
      return;
    }
    setStatus("saved");
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setOpen(false);
    setBlob(null);
    setPreviewUrl(null);
    setProduct("");
    setNote("");
    setStatus("idle");
    router.refresh();
  };

  return (
    <>
      <TopBar
        title={title}
        rightAction={
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" />
            {t("add")}
          </Button>
        }
      />
      <div className="px-4 py-4 space-y-3">
        {items.length === 0 && (
          <p className="text-muted text-center py-8">{t("empty")}</p>
        )}
        {items.map((item) => (
          <Card key={item.id}>
            <CardContent className="p-4">
              <p className="font-bold">{item.farms?.name}</p>
              <p className="text-sm text-muted">
                {formatDate(item.applied_on, locale)}
                {item.product_name ? ` · ${item.product_name}` : ""}
              </p>
              {item.note && <p className="text-sm mt-1">{item.note}</p>}
              {item.photo_path && (
                <p className="text-xs text-muted mt-1">{t("photoSaved")}</p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>{t("add")}</SheetTitle>
          </SheetHeader>
          <div className="space-y-4 mt-4">
            <div>
              <Label>{tCommon("farm")}</Label>
              <div className="flex flex-wrap gap-2 mt-2">
                {farms.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFarmId(f.id)}
                    className={cn(
                      "px-3 py-2 rounded-full text-sm border min-h-10",
                      farmId === f.id
                        ? "bg-primary text-white"
                        : "border-border"
                    )}
                  >
                    {f.name}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <Label>{tCommon("date")}</Label>
              <Input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-2"
              />
            </div>
            <div>
              <Label>{t("product")}</Label>
              <Input
                value={product}
                onChange={(e) => setProduct(e.target.value)}
                className="mt-2"
              />
            </div>
            <div>
              <Label>{t("photo")}</Label>
              <Input
                type="file"
                accept="image/*"
                capture="environment"
                className="mt-2"
                onChange={(e) => onFile(e.target.files?.[0] ?? null)}
              />
              {status === "compressing" && (
                <p className="text-sm text-muted mt-2">{t("compressing")}</p>
              )}
              {previewUrl && status === "preview" && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewUrl}
                  alt={t("preview")}
                  className="mt-2 rounded-lg max-h-48 object-contain border border-border"
                />
              )}
            </div>
            <div>
              <Label>{tCommon("note")}</Label>
              <Input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="mt-2"
              />
            </div>
            {error && <p className="text-danger text-sm">{error}</p>}
            <Button
              className="w-full"
              size="lg"
              disabled={!blob || status === "uploading" || !farmId}
              onClick={save}
            >
              {status === "uploading" ? t("uploading") : tCommon("save")}
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

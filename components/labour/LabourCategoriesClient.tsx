"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  createLabourCategory,
  archiveLabourCategory,
} from "@/lib/actions/workers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus } from "lucide-react";

type Cat = { id: string; name: string; is_archived: boolean };

export function LabourCategoriesClient({
  categories,
}: {
  categories: Cat[];
  ownerId: string;
}) {
  const t = useTranslations("labour");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);

  const active = categories.filter((c) => !c.is_archived);

  const add = async () => {
    if (!name.trim() || loading) return;
    setLoading(true);
    await createLabourCategory(name.trim());
    setName("");
    setLoading(false);
    router.refresh();
  };

  return (
    <div className="mb-6">
      <h2 className="font-bold mb-2">{t("categoriesTitle")}</h2>
      <div className="flex flex-wrap gap-2 mb-3">
        {active.map((c) => (
          <span
            key={c.id}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-full border border-border text-sm min-h-10"
          >
            {c.name}
            <button
              type="button"
              className="text-danger text-xs"
              onClick={async () => {
                await archiveLabourCategory(c.id);
                router.refresh();
              }}
            >
              {tCommon("delete")}
            </button>
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("categoryPlaceholder")}
        />
        <Button onClick={add} disabled={loading}>
          <Plus className="h-4 w-4" />
          {tCommon("add")}
        </Button>
      </div>
    </div>
  );
}

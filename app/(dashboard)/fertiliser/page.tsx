import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getSessionContext } from "@/lib/auth/session";
import { getFertiliserApplications } from "@/lib/actions/fertiliser";
import { getFarms } from "@/lib/actions/farms";
import { FertiliserClient } from "@/components/fertiliser/FertiliserClient";

export default async function FertiliserPage() {
  const ctx = await getSessionContext();
  if (!ctx) redirect("/login");
  const t = await getTranslations("nav");
  const [items, farms] = await Promise.all([
    getFertiliserApplications(),
    getFarms(false),
  ]);
  return (
    <FertiliserClient
      title={t("fertiliser")}
      items={items}
      farms={farms}
    />
  );
}

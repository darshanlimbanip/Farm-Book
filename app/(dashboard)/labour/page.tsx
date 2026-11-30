import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getSessionContext } from "@/lib/auth/session";
import { getWorkers, getLabourCategories } from "@/lib/actions/workers";
import { getFarms } from "@/lib/actions/farms";
import { WorkersClient } from "@/components/workers/WorkersClient";
import { TopBar } from "@/components/shared/TopBar";
import { LabourCategoriesClient } from "@/components/labour/LabourCategoriesClient";

export default async function LabourPage() {
  const ctx = await getSessionContext();
  if (!ctx) redirect("/login");
  const t = await getTranslations("nav");

  const [workers, farms, categories] = await Promise.all([
    getWorkers(true),
    getFarms(false),
    getLabourCategories(true),
  ]);

  return (
    <>
      <TopBar title={t("labour")} />
      <div className="px-4 pt-4">
        <LabourCategoriesClient
          categories={categories}
          ownerId={ctx.businessId}
        />
      </div>
      <WorkersClient
        workers={workers}
        farms={farms}
        ownerId={ctx.businessId}
      />
    </>
  );
}

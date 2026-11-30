import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getSessionContext } from "@/lib/auth/session";
import { getAccounts, getFinancialCategories } from "@/lib/actions/accounts";
import { getTransactions } from "@/lib/actions/transactions";
import { getFarms } from "@/lib/actions/farms";
import { AccountsClient } from "@/components/accounts/AccountsClient";

export default async function AccountsPage() {
  const ctx = await getSessionContext();
  if (!ctx) redirect("/login");
  const t = await getTranslations("nav");

  const [accounts, incomeCats, expenseCats, transactions, farms] =
    await Promise.all([
      getAccounts(true),
      getFinancialCategories("income", true),
      getFinancialCategories("expense", true),
      getTransactions({}),
      getFarms(false),
    ]);

  return (
    <AccountsClient
      title={t("accounts")}
      accounts={accounts}
      incomeCategories={incomeCats}
      expenseCategories={expenseCats}
      transactions={transactions}
      farms={farms}
      businessId={ctx.businessId}
    />
  );
}

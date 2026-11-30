"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { TopBar } from "@/components/shared/TopBar";
import { BigNumberStat } from "@/components/shared/BigNumberStat";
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
import { createTransaction } from "@/lib/actions/transactions";
import {
  createAccount,
  createFinancialCategory,
} from "@/lib/actions/accounts";
import { formatCurrency, formatDate, toISODate } from "@/lib/utils";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";

type Tab = "transactions" | "accounts" | "categories";

export function AccountsClient({
  title,
  accounts,
  incomeCategories,
  expenseCategories,
  transactions,
  farms,
  businessId,
}: {
  title: string;
  accounts: Array<{
    id: string;
    name: string;
    is_archived: boolean;
    is_legacy_unassigned?: boolean;
  }>;
  incomeCategories: Array<{ id: string; name: string; is_archived: boolean }>;
  expenseCategories: Array<{ id: string; name: string; is_archived: boolean }>;
  transactions: Array<Record<string, unknown> & {
    id: string;
    date: string;
    type: string;
    amount: number;
    note?: string | null;
    payroll_kind?: string | null;
    financial_categories?: { name?: string } | null;
    accounts?: { name?: string; is_legacy_unassigned?: boolean } | null;
    farms?: { name?: string } | null;
  }>;
  farms: Array<{ id: string; name: string }>;
  businessId: string;
}) {
  const t = useTranslations("accounts");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("transactions");
  const [sheet, setSheet] = useState<"income" | "expense" | null>(null);
  const [amount, setAmount] = useState("");
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [categoryId, setCategoryId] = useState("");
  const [farmId, setFarmId] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(toISODate(new Date()));
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [newAccount, setNewAccount] = useState("");
  const [newCat, setNewCat] = useState("");
  const [newCatKind, setNewCatKind] = useState<"income" | "expense">("expense");

  const activeAccounts = accounts.filter((a) => !a.is_archived);
  const cats = sheet === "income" ? incomeCategories : expenseCategories;

  const filtered = useMemo(() => {
    if (!search) return transactions;
    const q = search.toLowerCase();
    return transactions.filter(
      (r) =>
        String(r.note ?? "").toLowerCase().includes(q) ||
        String(r.financial_categories?.name ?? "")
          .toLowerCase()
          .includes(q)
    );
  }, [transactions, search]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const r of filtered) {
      if (r.type === "income") income += Number(r.amount);
      else if (r.type === "expense" && !r.payroll_kind)
        expense += Number(r.amount);
    }
    return { income, expense, net: income - expense };
  }, [filtered]);

  const submitTxn = async () => {
    if (loading || !sheet || !accountId || !categoryId) return;
    setLoading(true);
    await createTransaction({
      date,
      type: sheet,
      amount: Number(amount),
      account_id: accountId,
      category_id: categoryId,
      farm_id: farmId || undefined,
      note,
      operation_id: crypto.randomUUID(),
    });
    setLoading(false);
    setSheet(null);
    setAmount("");
    setNote("");
    router.refresh();
  };

  return (
    <>
      <TopBar
        title={title}
        rightAction={
          <div className="flex gap-1">
            <Button size="sm" onClick={() => setSheet("income")}>
              <Plus className="h-4 w-4" />
              {t("addIncome")}
            </Button>
            <Button size="sm" variant="outline" onClick={() => setSheet("expense")}>
              <Plus className="h-4 w-4" />
              {t("addExpense")}
            </Button>
          </div>
        }
      />

      <div className="px-4 py-3 flex gap-2 overflow-x-auto">
        {(["transactions", "accounts", "categories"] as Tab[]).map((k) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={cn(
              "px-4 py-2 rounded-full text-sm border min-h-10 whitespace-nowrap",
              tab === k ? "bg-primary text-white border-primary" : "border-border"
            )}
          >
            {t(`tab_${k}`)}
          </button>
        ))}
      </div>

      {tab === "transactions" && (
        <div className="px-4 pb-6 space-y-4">
          <Input
            placeholder={tCommon("search")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="grid grid-cols-3 gap-2">
            <BigNumberStat
              label={t("totalIncome")}
              value={formatCurrency(totals.income, locale)}
              variant="success"
            />
            <BigNumberStat
              label={t("totalExpense")}
              value={formatCurrency(totals.expense, locale)}
              variant="danger"
            />
            <BigNumberStat
              label={t("net")}
              value={formatCurrency(totals.net, locale)}
            />
          </div>
          {filtered.map((row) => (
            <Card key={row.id} className="mb-2">
              <CardContent className="p-4 flex justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium truncate">
                    {row.financial_categories?.name ?? row.note ?? row.type}
                  </p>
                  <p className="text-xs text-muted">
                    {formatDate(row.date, locale)}
                    {row.accounts?.name ? ` · ${row.accounts.name}` : ""}
                    {row.farms?.name ? ` · ${row.farms.name}` : ""}
                    {row.accounts?.is_legacy_unassigned ||
                    row.accounts?.name === "Unassigned legacy account"
                      ? ` · ${t("legacyAccount")}`
                      : ""}
                  </p>
                </div>
                <p
                  className={cn(
                    "font-bold",
                    row.type === "income" ? "text-success" : "text-danger"
                  )}
                >
                  {formatCurrency(Number(row.amount), locale)}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {tab === "accounts" && (
        <div className="px-4 pb-6 space-y-3">
          {activeAccounts.map((a) => (
            <Card key={a.id}>
              <CardContent className="p-4 font-medium">
                {a.name}
                {a.is_legacy_unassigned ? ` (${t("legacyAccount")})` : ""}
              </CardContent>
            </Card>
          ))}
          <div className="flex gap-2">
            <Input
              value={newAccount}
              onChange={(e) => setNewAccount(e.target.value)}
              placeholder={t("accountName")}
            />
            <Button
              onClick={async () => {
                if (!newAccount.trim()) return;
                await createAccount({ name: newAccount.trim() });
                setNewAccount("");
                router.refresh();
              }}
            >
              {tCommon("add")}
            </Button>
          </div>
        </div>
      )}

      {tab === "categories" && (
        <div className="px-4 pb-6 space-y-4">
          <div className="flex gap-2">
            <Button
              size="sm"
              variant={newCatKind === "income" ? "default" : "outline"}
              onClick={() => setNewCatKind("income")}
            >
              {t("incomeCats")}
            </Button>
            <Button
              size="sm"
              variant={newCatKind === "expense" ? "default" : "outline"}
              onClick={() => setNewCatKind("expense")}
            >
              {t("expenseCats")}
            </Button>
          </div>
          {(newCatKind === "income" ? incomeCategories : expenseCategories)
            .filter((c) => !c.is_archived)
            .map((c) => (
              <Card key={c.id}>
                <CardContent className="p-3">{c.name}</CardContent>
              </Card>
            ))}
          <div className="flex gap-2">
            <Input
              value={newCat}
              onChange={(e) => setNewCat(e.target.value)}
              placeholder={t("categoryName")}
            />
            <Button
              onClick={async () => {
                if (!newCat.trim()) return;
                await createFinancialCategory({
                  kind: newCatKind,
                  name: newCat.trim(),
                });
                setNewCat("");
                router.refresh();
              }}
            >
              {tCommon("add")}
            </Button>
          </div>
        </div>
      )}

      <Sheet open={!!sheet} onOpenChange={(o) => !o && setSheet(null)}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>
              {sheet === "income" ? t("addIncome") : t("addExpense")}
            </SheetTitle>
          </SheetHeader>
          <div className="space-y-4 mt-4">
            <div>
              <Label>{tCommon("amount")}</Label>
              <Input
                inputMode="numeric"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="mt-2 text-2xl text-center font-bold"
              />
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
              <Label>{t("account")}</Label>
              <div className="flex flex-wrap gap-2 mt-2">
                {activeAccounts.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setAccountId(a.id)}
                    className={cn(
                      "px-3 py-2 rounded-full text-sm border min-h-10",
                      accountId === a.id
                        ? "bg-primary text-white"
                        : "border-border"
                    )}
                  >
                    {a.name}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <Label>{tCommon("category")}</Label>
              <div className="flex flex-wrap gap-2 mt-2">
                {cats
                  .filter((c) => !c.is_archived)
                  .map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCategoryId(c.id)}
                      className={cn(
                        "px-3 py-2 rounded-full text-sm border min-h-10",
                        categoryId === c.id
                          ? "bg-primary text-white"
                          : "border-border"
                      )}
                    >
                      {c.name}
                    </button>
                  ))}
              </div>
            </div>
            {farms.length > 0 && (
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
            )}
            <div>
              <Label>{tCommon("note")}</Label>
              <Input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="mt-2"
              />
            </div>
            <Button
              className="w-full"
              size="lg"
              disabled={loading}
              onClick={submitTxn}
            >
              {tCommon("save")}
            </Button>
            <p className="sr-only">{businessId}</p>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

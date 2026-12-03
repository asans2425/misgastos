import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  Landmark,
  ReceiptText,
} from "lucide-react";
import { MonthPickerCard } from "@/components/dashboard/MonthPickerCard";
import { MonthlySnapshot } from "@/components/dashboard/MonthlySnapshot";
import { QuickActionsPanel } from "@/components/dashboard/QuickActionsPanel";
import { InvestmentToggle } from "@/components/analysis/InvestmentToggle";
import { DeleteTransactionButton } from "@/components/transactions/DeleteTransactionButton";
import {
  calculateMonthlySummary,
  formatMoney,
  formatShortMonthLabel,
} from "@/lib/finance";
import { requireCurrentUser } from "@/lib/auth/currentUser";
import { loadAppHomeData } from "@/lib/dashboard/homeData";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils/cn";

type AppHomePageProps = {
  searchParams: Promise<{
    created?: string;
    investment?: string;
    month?: string;
  }>;
};

type TransactionView = {
  amount: number;
  categoryName: string;
  date: string;
  description: string | null;
  id: string;
  is_investment: boolean;
  is_reimbursement: boolean;
  is_travel_income: boolean;
  reimburses_transaction_id: string | null;
  status: "confirmed" | "edited" | "pending";
  subcategoryName: string;
  type: "expense" | "income" | "transfer";
};

function formatDisplayDate(value: string) {
  const date = new Date(`${value}T00:00:00`);

  return new Intl.DateTimeFormat("es-ES", {
    day: "numeric",
    month: "short",
  }).format(date);
}

function formatRangeDate(value: string) {
  return new Intl.DateTimeFormat("es-ES", {
    day: "numeric",
    month: "short",
  }).format(new Date(`${value}T00:00:00`));
}

function getSignedAmountLabel(
  amount: number,
  type: "expense" | "income" | "transfer",
) {
  if (type === "expense") {
    return `-${formatMoney(amount)}`;
  }

  if (type === "income") {
    return `+${formatMoney(amount)}`;
  }

  return formatMoney(amount);
}

function getAmountTone(type: "expense" | "income" | "transfer") {
  if (type === "expense") {
    return "text-rose-700";
  }

  if (type === "income") {
    return "text-emerald-700";
  }

  return "text-slate-900";
}

function getPrimaryLabel(transaction: TransactionView) {
  if (transaction.description?.trim()) {
    return transaction.description.trim();
  }

  if (transaction.subcategoryName !== "Sin subcategoria") {
    return transaction.subcategoryName;
  }

  return transaction.categoryName;
}

export default async function AppHomePage({ searchParams }: AppHomePageProps) {
  const user = await requireCurrentUser();
  const supabase = await createSupabaseServerClient();
  const params = await searchParams;
  const {
    accounts,
    bucketRows,
    categories,
    monthRange,
    quickActions,
    selectedMonth,
    subcategories,
    transactionRows,
  } = await loadAppHomeData({
    selectedMonthParam: params.month,
    supabase,
    userId: user.id,
  });
  const monthDate = new Date(`${selectedMonth}-01T00:00:00`);
  const includeInvestment = params.investment === "1";

  const categoriesById = new Map(categories.map((category) => [category.id, category]));
  const subcategoriesById = new Map(
    subcategories.map((subcategory) => [subcategory.id, subcategory]),
  );
  const defaultAccountId =
    accounts.find((account) => account.name === "Cuenta normal")?.id ??
    accounts[0]?.id ??
    "";
  const primaryAccount =
    accounts.find((account) => account.name === "Cuenta normal") ??
    accounts[0] ??
    null;
  const bucketTotal = bucketRows.reduce(
    (total, bucket) => total + bucket.current_balance,
    0,
  );
  const netWorth = (primaryAccount?.current_balance ?? 0) + bucketTotal;
  const today = new Date().toISOString().slice(0, 10);

  const summaryInput = transactionRows.map((transaction) => ({
    amount: transaction.amount,
    categoryId: transaction.category_id,
    categoryName:
      categoriesById.get(transaction.category_id ?? "")?.name ?? "Sin categoria",
    id: transaction.id,
    is_investment: transaction.is_investment,
    is_reimbursement: transaction.is_reimbursement,
    is_travel_income: transaction.is_travel_income,
    reimburses_transaction_id: transaction.reimburses_transaction_id,
    subcategoryId: transaction.subcategory_id,
    subcategoryName:
      subcategoriesById.get(transaction.subcategory_id ?? "")?.name ??
      "Sin subcategoria",
    type: transaction.type,
  }));
  const summary = calculateMonthlySummary(summaryInput);
  const latestTransactions: TransactionView[] = transactionRows
    .slice(0, 5)
    .map((transaction) => ({
      amount: transaction.amount,
      categoryName:
        categoriesById.get(transaction.category_id ?? "")?.name ?? "Sin categoria",
      date: transaction.date,
      description: transaction.description,
      id: transaction.id,
      is_investment: transaction.is_investment,
      is_reimbursement: transaction.is_reimbursement,
      is_travel_income: transaction.is_travel_income,
      reimburses_transaction_id: transaction.reimburses_transaction_id,
      status: transaction.status,
      subcategoryName:
        subcategoriesById.get(transaction.subcategory_id ?? "")?.name ??
        "Sin subcategoria",
      type: transaction.type,
    }));
  const quickActionItems = quickActions.map((action) => ({
    accountId: defaultAccountId,
    categoryName:
      categoriesById.get(action.category_id ?? "")?.name ?? "Sin categoria",
    date: today,
    id: action.id,
    label: action.label,
    subcategoryName:
      subcategoriesById.get(action.subcategory_id ?? "")?.name ?? null,
  }));
  const expenseOptions = categories.map((category) => ({
    categoryId: category.id,
    categoryName: category.name,
    subcategories: subcategories
      .filter((subcategory) => subcategory.category_id === category.id)
      .map((subcategory) => ({
        id: subcategory.id,
        name: subcategory.name,
      })),
  }));

  return (
    <div className="space-y-4 sm:space-y-6">
      {params.created === "1" ? (
        <section className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-medium text-teal-800 shadow-sm">
          Movimiento guardado correctamente.
        </section>
      ) : null}

      <Link
        className="block rounded-lg border border-border-soft bg-surface px-3 py-2.5 shadow-sm transition hover:border-brand/40 hover:shadow-md sm:px-4"
        href={`/app/transactions?month=${selectedMonth}`}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-brand/10 text-brand">
              <Landmark aria-hidden="true" size={18} />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase text-slate-400">
                Cuenta
              </p>
              <p className="truncate text-xl font-semibold tracking-tight text-slate-950">
                {formatMoney(primaryAccount?.current_balance ?? 0)}
              </p>
            </div>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-[11px] font-semibold uppercase text-slate-400">
              Patrimonio
            </p>
            <p className="text-sm font-semibold text-slate-600">
              {formatMoney(netWorth)}
            </p>
          </div>
        </div>
      </Link>

      <MonthPickerCard
        monthLabel={formatShortMonthLabel(monthDate)}
        rangeLabel={`${formatRangeDate(monthRange.start)} - ${formatRangeDate(monthRange.end)}`}
        selectedMonth={selectedMonth}
      />

      <div className="flex justify-end">
        <InvestmentToggle checked={includeInvestment} />
      </div>

      <MonthlySnapshot
        availableAfterLivingExpenses={summary.availableAfterLivingExpenses}
        expandedBalance={summary.expandedBalance}
        includeInvestment={includeInvestment}
        investment={summary.investment}
        livingExpenses={summary.livingExpenses}
        normalIncome={summary.normalIncome}
        travelIncome={summary.travelIncome}
        totalExpenses={summary.totalExpenses}
      />

      <QuickActionsPanel
        accountId={defaultAccountId}
        actions={quickActionItems}
        expenseOptions={expenseOptions}
        today={today}
      />

      <section className="rounded-lg border border-border-soft bg-surface p-4 shadow-sm">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-950">
              Ultimos movimientos
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Los cinco movimientos mas recientes del mes seleccionado.
            </p>
          </div>
          <Link
            className="inline-flex items-center gap-2 text-sm font-semibold text-brand transition hover:text-brand-strong"
            href={`/app/transactions?month=${selectedMonth}`}
          >
            Ver todos
            <ArrowRight aria-hidden="true" size={16} />
          </Link>
        </div>

        {latestTransactions.length === 0 ? (
          <div className="rounded-md border border-dashed border-border-soft px-4 py-6 text-center">
            <p className="text-sm font-medium text-slate-600">
              Todavía no tienes movimientos este mes.
            </p>
            <p className="mt-2 text-sm text-slate-500">
              Añade tu primer gasto.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {latestTransactions.map((transaction) => (
              <article
                className="relative rounded-md border border-border-soft bg-white px-3 py-3 transition hover:border-brand/40 hover:shadow-sm"
                key={transaction.id}
              >
                <Link
                  aria-label={`Editar ${getPrimaryLabel(transaction)}`}
                  className="absolute inset-0 z-0 rounded-md"
                  href={`/app/transactions?month=${selectedMonth}&transaction=${transaction.id}`}
                />
                <div className="relative z-10 flex items-start justify-between gap-3 pointer-events-none">
                  <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-slate-400">
                    <CalendarDays aria-hidden="true" size={14} />
                    {formatDisplayDate(transaction.date)}
                  </div>
                  <p className="mt-2 text-sm font-semibold text-slate-900">
                    {getPrimaryLabel(transaction)}
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    {transaction.categoryName}
                  </p>
                  </div>
                  <div className="shrink-0 text-right">
                  <p
                    className={cn(
                      "text-sm font-semibold",
                      getAmountTone(transaction.type),
                    )}
                  >
                    {getSignedAmountLabel(transaction.amount, transaction.type)}
                  </p>
                  <p className="mt-1 text-xs font-medium uppercase tracking-wide text-slate-400">
                    {transaction.type === "expense"
                      ? "Gasto"
                      : transaction.type === "income"
                        ? "Ingreso"
                        : "Transferencia"}
                  </p>
                  </div>
                </div>
                <div className="relative z-10 mt-2 flex items-center justify-between gap-2 pointer-events-none">
                  <div className="flex flex-wrap gap-2">
                    {transaction.is_travel_income ? (
                      <span className="rounded-full bg-sky-100 px-2.5 py-1 text-xs font-semibold text-sky-900">
                        VIAJES
                      </span>
                    ) : null}
                    {transaction.is_reimbursement ? (
                      <span className="rounded-full bg-violet-100 px-2.5 py-1 text-xs font-semibold text-violet-900">
                        Reembolso
                      </span>
                    ) : null}
                    {transaction.is_investment ? (
                      <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900">
                        Inversion
                      </span>
                    ) : null}
                    {transaction.status === "pending" ? (
                      <span className="rounded-full bg-orange-100 px-2.5 py-1 text-xs font-semibold text-orange-900">
                        Pendiente
                      </span>
                    ) : (
                      <span className="rounded-full bg-teal-100 px-2.5 py-1 text-xs font-semibold text-teal-900">
                        Confirmado
                      </span>
                    )}
                  </div>
                  <div className="pointer-events-auto relative z-20 shrink-0">
                    <DeleteTransactionButton
                      returnTo={`/app?month=${selectedMonth}`}
                      transactionId={transaction.id}
                    />
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-lg border border-border-soft bg-surface p-4 shadow-sm">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-950">Huchas</h2>
            <p className="mt-1 text-sm text-slate-500">
              Dinero apartado sin contar como gasto.
            </p>
          </div>
          <Link
            className="inline-flex items-center gap-2 text-sm font-semibold text-brand transition hover:text-brand-strong"
            href="/app/settings/buckets"
          >
            Gestionar
            <ArrowRight aria-hidden="true" size={16} />
          </Link>
        </div>

        {bucketRows.length === 0 ? (
          <p className="text-sm text-slate-500">
            Crea tu primera hucha para separar objetivos como ahorros, viajes o
            coche.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {bucketRows.map((bucket) => (
              <Link
                className="block rounded-md border border-border-soft bg-white p-3 transition hover:border-brand/40 hover:shadow-sm"
                href="/app/settings/buckets"
                key={bucket.id}
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {bucket.name}
                  </p>
                  <span
                    aria-hidden="true"
                    className="size-5 shrink-0 rounded-full border border-border-soft"
                    style={{ backgroundColor: bucket.color ?? "#e2e8f0" }}
                  />
                </div>
                <p className="mt-2 text-xl font-semibold text-slate-950">
                  {formatMoney(bucket.current_balance)}
                </p>
                {bucket.target_amount ? (
                  <p className="mt-1 text-xs font-medium text-slate-500">
                    Objetivo {formatMoney(bucket.target_amount)}
                  </p>
                ) : null}
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-lg border border-border-soft bg-surface p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <ReceiptText
            aria-hidden="true"
            size={18}
            className="text-slate-400"
          />
          <h2 className="text-lg font-semibold text-slate-950">
            Lectura rapida del mes
          </h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <div className="rounded-md bg-surface-muted p-3">
            <p className="text-sm font-medium text-slate-500">Gasto total</p>
            <p className="mt-2 text-xl font-semibold text-slate-950">
              {formatMoney(summary.totalExpenses)}
            </p>
          </div>
          <div className="rounded-md bg-surface-muted p-3">
            <p className="text-sm font-medium text-slate-500">
              Movimientos del mes
            </p>
            <p className="mt-2 text-xl font-semibold text-slate-950">
              {transactionRows.length}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

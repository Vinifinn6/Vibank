import { getPaymentMethodLabel } from "@/lib/format";
import type { Card, Category, Transaction } from "@/types/database";

/**
 * Formata data ISO (YYYY-MM-DD) para DD/MM/AAAA (padrao brasileiro Excel / Sheets).
 */
function formatDateBR(isoDate: string): string {
  const [y, m, d] = isoDate.split("-");
  if (!y || !m || !d) return isoDate;
  return `${d.padStart(2, "0")}/${m.padStart(2, "0")}/${y}`;
}

/**
 * Formata numero decimal com virgula (padrao pt-BR) para soma direta no Excel/Sheets.
 */
function formatDecimalBR(value: number): string {
  return value.toFixed(2).replace(".", ",");
}

/**
 * Escapa celula CSV com separador ponto-e-virgula e protege contra formula injection.
 */
function escapeCsvCell(raw: string): string {
  let value = raw.replace(/\r?\n/g, " ").trim();
  if (/^[=+\-@\t\r]/.test(value)) {
    value = `'${value}`;
  }
  if (value.includes(";") || value.includes('"')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function getTransactionKindLabel(tx: Transaction): string {
  if (tx.type === "income") {
    return tx.is_recurring ? "Receita recorrente" : "Receita";
  }
  if (tx.is_installment && tx.total_installments > 1) {
    return "Parcelado";
  }
  if (tx.is_recurring) {
    return "Recorrente";
  }
  return "À vista";
}

export function buildTransactionsCsv(params: {
  transactions: Transaction[];
  categories: Category[];
  cards: Card[];
}): string {
  const { transactions, categories, cards } = params;
  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const cardMap = new Map(cards.map((c) => [c.id, c]));

  const headers = [
    "Data",
    "Descrição",
    "Categoria",
    "Natureza",
    "Tipo",
    "Forma de Pagamento",
    "Cartão",
    "Parcelas",
    "Valor (R$)",
    "Notas",
  ];

  const lines: string[] = [headers.map(escapeCsvCell).join(";")];

  for (const tx of transactions) {
    const category = tx.category_id ? categoryMap.get(tx.category_id) : null;
    const card = tx.card_id ? cardMap.get(tx.card_id) : null;
    const signedAmount =
      tx.type === "income"
        ? Number(tx.total_amount)
        : -Math.abs(Number(tx.total_amount));

    const row = [
      formatDateBR(tx.purchase_date),
      tx.description,
      category?.name ?? "Sem categoria",
      tx.type === "income" ? "Receita" : "Despesa",
      getTransactionKindLabel(tx),
      getPaymentMethodLabel(tx.payment_method),
      card?.name ?? "",
      tx.is_installment && tx.total_installments > 1
        ? `${tx.total_installments}x`
        : "1x",
      formatDecimalBR(signedAmount),
      tx.notes ?? "",
    ];

    lines.push(row.map(escapeCsvCell).join(";"));
  }

  // BOM UTF-8 (\uFEFF) garante abertura perfeita de acentos no Excel em portugues
  return `\uFEFF${lines.join("\r\n")}`;
}

export function downloadCsvFile(csvContent: string, filename: string): void {
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

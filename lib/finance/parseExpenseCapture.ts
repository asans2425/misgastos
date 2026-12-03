export type ExpenseCategoryOption = {
  categoryId: string;
  categoryName: string;
  subcategories: Array<{
    id: string;
    name: string;
  }>;
};

export type ParsedExpenseCapture = {
  amount: number | null;
  categoryId: string | null;
  categoryName: string | null;
  date: string;
  description: string;
  subcategoryId: string | null;
  subcategoryName: string | null;
  confidence: "high" | "medium" | "low";
};

const synonymGroups = [
  ["pelu", "peluqueria", "barberia", "barbero", "corte de pelo"],
  ["gasolina", "gasolinera", "repsol", "diesel", "diésel"],
  ["super", "supermercado", "compra del super"],
  ["padel", "pádel"],
  ["gimnasio", "gym"],
  ["restaurante", "comida", "cena", "comer"],
  ["cafe", "café"],
] as const;

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function matchesSynonymGroup(text: string, candidate: string) {
  const normalizedText = normalize(text);
  const normalizedCandidate = normalize(candidate);

  return synonymGroups.some((group) => {
    const textMatches = group.some((term) => normalizedText.includes(normalize(term)));
    const candidateMatches = group.some((term) =>
      normalizedCandidate.includes(normalize(term)),
    );

    return textMatches && candidateMatches;
  });
}

function scoreCandidate(text: string, candidate: string) {
  const normalizedText = normalize(text);
  const normalizedCandidate = normalize(candidate);

  if (!normalizedCandidate) {
    return 0;
  }

  if (normalizedText.includes(normalizedCandidate)) {
    return 100;
  }

  if (matchesSynonymGroup(normalizedText, normalizedCandidate)) {
    return 88;
  }

  const textTokens = new Set(normalizedText.split(" ").filter(Boolean));
  const candidateTokens = normalizedCandidate.split(" ").filter(Boolean);
  const matchingTokens = candidateTokens.filter((token) =>
    Array.from(textTokens).some(
      (textToken) => textToken.startsWith(token) || token.startsWith(textToken),
    ),
  ).length;

  return candidateTokens.length > 0
    ? (matchingTokens / candidateTokens.length) * 70
    : 0;
}

function parseAmount(text: string) {
  const match = text.match(/(?:^|\s)(\d+(?:[.,]\d{1,2})?)(?:\s*€|\s*euros?)?/i);

  if (!match) {
    return null;
  }

  const amount = Number(match[1].replace(",", "."));

  return Number.isFinite(amount) ? amount : null;
}

const monthNumbers: Record<string, number> = {
  enero: 0,
  febrero: 1,
  marzo: 2,
  abril: 3,
  mayo: 4,
  junio: 5,
  julio: 6,
  agosto: 7,
  septiembre: 8,
  setiembre: 8,
  octubre: 9,
  noviembre: 10,
  diciembre: 11,
};

const weekdayNumbers: Record<string, number> = {
  domingo: 0,
  lunes: 1,
  martes: 2,
  miercoles: 3,
  jueves: 4,
  viernes: 5,
  sabado: 6,
};

function formatDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getCaptureDate(text: string, now = new Date()) {
  const date = new Date(now);
  const normalizedText = normalize(text);

  if (normalizedText.includes("anteayer")) {
    date.setDate(date.getDate() - 2);
  } else if (normalizedText.includes("ayer")) {
    date.setDate(date.getDate() - 1);
  }

  const numericDate = normalizedText.match(
    /(?:el\s+)?(?:dia\s+)?(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{4}))?/i,
  );
  const monthNameDate = normalizedText.match(
    /(?:el\s+)?(?:dia\s+)?(\d{1,2})\s+de\s+([a-z]+)(?:\s+de\s+(\d{4}))?/i,
  );

  if (numericDate) {
    const day = Number(numericDate[1]);
    const month = Number(numericDate[2]) - 1;
    const year = numericDate[3] ? Number(numericDate[3]) : date.getFullYear();
    const explicitDate = new Date(year, month, day);

    if (
      explicitDate.getFullYear() === year &&
      explicitDate.getMonth() === month &&
      explicitDate.getDate() === day
    ) {
      return formatDateKey(explicitDate);
    }
  }

  if (monthNameDate) {
    const day = Number(monthNameDate[1]);
    const month = monthNumbers[monthNameDate[2]];
    const year = monthNameDate[3] ? Number(monthNameDate[3]) : date.getFullYear();

    if (month !== undefined) {
      const explicitDate = new Date(year, month, day);

      if (
        explicitDate.getFullYear() === year &&
        explicitDate.getMonth() === month &&
        explicitDate.getDate() === day
      ) {
        return formatDateKey(explicitDate);
      }
    }
  }

  const weekday = Object.entries(weekdayNumbers).find(([name]) =>
    new RegExp(`(?:el\\s+)?${name}\\b`, "i").test(normalizedText),
  );

  if (weekday) {
    const daysSinceWeekday = (date.getDay() - weekday[1] + 7) % 7;
    date.setDate(date.getDate() - daysSinceWeekday);
  }

  return formatDateKey(date);
}

export function parseExpenseCapture(
  text: string,
  options: readonly ExpenseCategoryOption[],
  now?: Date,
): ParsedExpenseCapture {
  const candidates = options.flatMap((category) =>
    category.subcategories.map((subcategory) => ({
      category,
      score: scoreCandidate(text, `${category.categoryName} ${subcategory.name}`),
      subcategory,
    })),
  );
  const bestSubcategory = [...candidates].sort((a, b) => b.score - a.score)[0];
  const bestCategory = [...options]
    .map((category) => ({
      category,
      score: scoreCandidate(text, category.categoryName),
    }))
    .sort((a, b) => b.score - a.score)[0];
  const useSubcategory = bestSubcategory && bestSubcategory.score >= 40;
  const category = useSubcategory
    ? bestSubcategory.category
    : bestCategory && bestCategory.score >= 40
      ? bestCategory.category
      : null;
  const subcategory = useSubcategory ? bestSubcategory.subcategory : null;
  const score = useSubcategory
    ? bestSubcategory.score
    : bestCategory?.score ?? 0;

  return {
    amount: parseAmount(text),
    categoryId: category?.categoryId ?? null,
    categoryName: category?.categoryName ?? null,
    date: getCaptureDate(text, now),
    description: subcategory?.name ?? category?.categoryName ?? "Gasto",
    subcategoryId: subcategory?.id ?? null,
    subcategoryName: subcategory?.name ?? null,
    confidence: score >= 80 ? "high" : score >= 40 ? "medium" : "low",
  };
}

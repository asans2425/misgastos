import assert from "node:assert/strict";
import test from "node:test";
import {
  parseExpenseCapture,
  type ExpenseCategoryOption,
} from "../lib/finance/parseExpenseCapture.ts";

const options: ExpenseCategoryOption[] = [
  {
    categoryId: "car",
    categoryName: "Coche",
    subcategories: [{ id: "fuel", name: "Gasolina" }],
  },
  {
    categoryId: "personal",
    categoryName: "Cuidado personal",
    subcategories: [{ id: "hair", name: "Barbería" }],
  },
];

test("extrae importe y gasolina con coma decimal", () => {
  const result = parseExpenseCapture(
    "Añade un gasto de 13,99 a gasolina",
    options,
    new Date("2026-12-03T12:00:00"),
  );

  assert.equal(result.amount, 13.99);
  assert.equal(result.categoryId, "car");
  assert.equal(result.subcategoryId, "fuel");
  assert.equal(result.confidence, "high");
});

test("entiende una abreviatura de peluquería y ayer", () => {
  const result = parseExpenseCapture(
    "Ayer pagué 5 euros en pelu",
    options,
    new Date("2026-12-03T12:00:00"),
  );

  assert.equal(result.amount, 5);
  assert.equal(result.categoryId, "personal");
  assert.equal(result.subcategoryId, "hair");
  assert.equal(result.date, "2026-12-02");
});

test("entiende una fecha hablada con mes", () => {
  const result = parseExpenseCapture(
    "Añade 22 euros de gasolina del 3 de noviembre",
    options,
    new Date("2026-12-03T12:00:00"),
  );

  assert.equal(result.date, "2026-11-03");
});

test("usa hoy cuando no se indica una fecha y acepta el día de la semana", () => {
  const today = parseExpenseCapture(
    "Añade 8 euros de gasolina",
    options,
    new Date("2026-12-03T12:00:00"),
  );
  const monday = parseExpenseCapture(
    "Añade 8 euros de gasolina el lunes",
    options,
    new Date("2026-12-03T12:00:00"),
  );

  assert.equal(today.date, "2026-12-03");
  assert.equal(monday.date, "2026-11-30");
});

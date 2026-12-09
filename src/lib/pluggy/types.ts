/**
 * Tipos mínimos da API Pluggy. Serão refinados na Fase 1 com os dados reais;
 * por isso os objetos mantêm campos extras (`[key: string]: unknown`).
 */

export type PageResponse<T> = {
  total: number;
  totalPages: number;
  page: number;
  results: T[];
};

/** Endpoints /v2: paginação por cursor. `next` é a próxima query ou null. */
export type CursorResponse<T> = {
  results: T[];
  next: string | null;
};

export type PluggyItem = {
  id: string;
  status: string;
  connector?: { id: number; name: string };
  lastUpdatedAt?: string | null;
  [key: string]: unknown;
};

export type PluggyAccount = {
  id: string;
  itemId: string;
  type: "BANK" | "CREDIT" | string;
  subtype?: string;
  name: string;
  balance: number;
  currencyCode?: string;
  [key: string]: unknown;
};

export type PluggyTransaction = {
  id: string;
  accountId: string;
  date: string;
  description: string;
  amount: number;
  type: "DEBIT" | "CREDIT";
  categoryId?: string | null;
  category?: string | null;
  [key: string]: unknown;
};

export type PluggyInvestment = {
  id: string;
  itemId: string;
  type: string;
  name: string;
  balance: number;
  [key: string]: unknown;
};

export type PluggyCategory = {
  id: string;
  description: string;
  parentId?: string | null;
  [key: string]: unknown;
};

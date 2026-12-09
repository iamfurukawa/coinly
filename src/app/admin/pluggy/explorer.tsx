"use client";

import { useMemo, useState, useTransition } from "react";
import {
  CUSTOM_PRESET_ID,
  inferShape,
  nextCursor,
  PRESETS,
  type ExplorerInput,
  type ShapeReport,
} from "@/lib/pluggy/explorer";
import { runPluggyRequest, type ExplorerResult } from "./actions";

type HistoryEntry = {
  id: number;
  at: string;
  label: string;
  input: ExplorerInput;
  status?: number;
  error?: string;
};

type Tab = "json" | "fields";

/** Presets agrupados por recurso, na ordem em que aparecem. */
const GROUPS = [...new Set(PRESETS.map((p) => p.group))].map((group) => ({
  group,
  presets: PRESETS.filter((p) => p.group === group),
}));

const inputClass =
  "w-full rounded-md border border-zinc-300 bg-transparent px-2.5 py-1.5 text-sm dark:border-zinc-700";

export function PluggyExplorer() {
  const [presetId, setPresetId] = useState(PRESETS[0].id);
  // Valores compartilhados entre endpoints: o accountId digitado em um vale nos outros.
  const [values, setValues] = useState<Record<string, string>>({});
  const [customPath, setCustomPath] = useState("/");
  const [result, setResult] = useState<ExplorerResult | null>(null);
  const [tab, setTab] = useState<Tab>("json");
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  // Entrada que gerou o resultado atual (base para "Próxima página").
  const [lastInput, setLastInput] = useState<ExplorerInput | null>(null);
  const [pending, startTransition] = useTransition();

  const preset = PRESETS.find((p) => p.id === presetId);
  const isCustom = presetId === CUSTOM_PRESET_ID;

  const send = (input: ExplorerInput, label: string) => {
    startTransition(async () => {
      const res = await runPluggyRequest(input);
      setResult(res);
      setLastInput(input);
      setHistory((h) =>
        [
          {
            id: Date.now(),
            at: new Date().toLocaleTimeString("pt-BR"),
            label: res.ok ? res.url : label,
            input,
            status: res.ok ? res.status : undefined,
            error: res.ok ? undefined : res.error,
          },
          ...h,
        ].slice(0, 20),
      );
    });
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    send(
      { presetId, values, customPath: isCustom ? customPath : undefined },
      preset?.path ?? customPath,
    );
  };

  /** Endpoints /v2: reenvia a última consulta com o cursor `after` da resposta. */
  const cursor = result?.ok ? nextCursor(result.body) : null;
  const goNext = () => {
    if (!cursor || !lastInput) return;
    if (lastInput.presetId === CUSTOM_PRESET_ID) {
      const url = new URL(lastInput.customPath ?? "/", "https://x.invalid");
      url.searchParams.set("after", cursor);
      const path = url.pathname + url.search;
      setCustomPath(path);
      send({ ...lastInput, customPath: path }, path);
    } else {
      const nextValues = { ...lastInput.values, after: cursor };
      setValues((v) => ({ ...v, after: cursor }));
      send({ ...lastInput, values: nextValues }, "próxima página");
    }
  };

  const setParam = (name: string, value: string) =>
    // Mudou um filtro? Descarta o cursor para recomeçar da primeira página.
    setValues((v) => ({ ...v, [name]: value, ...(name === "after" ? {} : { after: "" }) }));

  const restore = (entry: HistoryEntry) => {
    setPresetId(entry.input.presetId);
    setValues((v) => ({ ...v, ...entry.input.values }));
    if (entry.input.customPath) setCustomPath(entry.input.customPath);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
      <aside className="flex min-w-0 flex-col gap-6">
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Endpoint
            <select
              value={presetId}
              onChange={(e) => setPresetId(e.target.value)}
              className={inputClass}
            >
              {GROUPS.map(({ group, presets }) => (
                <optgroup key={group} label={group}>
                  {presets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label} — GET {p.path}
                    </option>
                  ))}
                </optgroup>
              ))}
              <optgroup label="Outros">
                <option value={CUSTOM_PRESET_ID}>Caminho livre (GET)</option>
              </optgroup>
            </select>
          </label>

          {preset?.description && (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">{preset.description}</p>
          )}

          {isCustom ? (
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Caminho
              <input
                value={customPath}
                onChange={(e) => setCustomPath(e.target.value)}
                placeholder="/transactions?accountId=...&pageSize=10"
                className={`${inputClass} font-mono`}
                spellCheck={false}
              />
            </label>
          ) : (
            preset?.params.map((param) => (
              <label key={param.name} className="flex flex-col gap-1.5 text-sm font-medium">
                <span>
                  {param.name}
                  {param.required && <span className="text-red-600"> *</span>}
                  <span className="ml-2 text-xs font-normal text-zinc-500">
                    {param.in === "path" ? "path" : "query"}
                  </span>
                </span>
                <input
                  value={values[param.name] ?? ""}
                  onChange={(e) => setParam(param.name, e.target.value)}
                  placeholder={param.placeholder ?? param.hint}
                  className={`${inputClass} font-mono`}
                  spellCheck={false}
                />
                {param.hint && param.placeholder && (
                  <span className="text-xs font-normal text-zinc-500">{param.hint}</span>
                )}
              </label>
            ))
          )}

          <button
            type="submit"
            disabled={pending}
            className="rounded-md bg-foreground px-3 py-2 text-sm font-medium text-background disabled:opacity-60"
          >
            {pending ? "Enviando…" : "Enviar GET"}
          </button>
          <p className="text-xs text-zinc-500">
            Somente leitura: o explorador só faz GET na API da Pluggy.
          </p>
        </form>

        {history.length > 0 && (
          <section className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold">Histórico</h2>
            <ul className="flex flex-col gap-1">
              {history.map((h) => (
                <li key={h.id}>
                  <button
                    type="button"
                    onClick={() => restore(h)}
                    className="flex w-full items-center gap-2 rounded px-1.5 py-1 text-left text-xs hover:bg-zinc-100 dark:hover:bg-zinc-900"
                    title="Restaurar parâmetros"
                  >
                    <StatusBadge status={h.status} />
                    <span className="truncate font-mono">{h.label}</span>
                    <span className="ml-auto shrink-0 text-zinc-500">{h.at}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </aside>

      <section className="flex min-w-0 flex-col gap-3">
        {!result && (
          <p className="rounded-md border border-dashed border-zinc-300 p-6 text-sm text-zinc-500 dark:border-zinc-700">
            Escolha um endpoint e envie. Dica: comece por <strong>Item</strong> e{" "}
            <strong>Contas do item</strong> para descobrir os IDs.
          </p>
        )}
        {result && !result.ok && (
          <p
            role="alert"
            className="rounded-md border border-red-300 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
          >
            {result.error}
          </p>
        )}
        {result?.ok && (
          <ResultView
            result={result}
            tab={tab}
            onTab={setTab}
            onNext={cursor ? goNext : undefined}
            pending={pending}
          />
        )}
      </section>
    </div>
  );
}

function ResultView({
  result,
  tab,
  onTab,
  onNext,
  pending,
}: {
  result: Extract<ExplorerResult, { ok: true }>;
  tab: Tab;
  onTab: (t: Tab) => void;
  /** Presente quando a resposta /v2 tem próxima página. */
  onNext?: () => void;
  pending: boolean;
}) {
  const json = useMemo(() => JSON.stringify(result.body, null, 2), [result.body]);
  const shape = useMemo(() => inferShape(result.body), [result.body]);
  const [copied, setCopied] = useState(false);
  const pageInfo = pagination(result.body);

  const copy = async () => {
    await navigator.clipboard.writeText(json);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const download = () => {
    const name = `pluggy${result.url.split("?")[0].replaceAll("/", "_")}-${Date.now()}.json`;
    const href = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const a = Object.assign(document.createElement("a"), { href, download: name });
    a.click();
    URL.revokeObjectURL(href);
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <StatusBadge status={result.status} />
        <code className="min-w-0 break-all font-mono">GET {result.url}</code>
        <span className="text-zinc-500">{result.durationMs} ms</span>
        {pageInfo?.kind === "page" && (
          <span className="text-zinc-500">
            página {pageInfo.page}/{pageInfo.totalPages} · {pageInfo.total} no total
          </span>
        )}
        {pageInfo?.kind === "cursor" && (
          <span className="text-zinc-500">
            {pageInfo.count} nesta página · {pageInfo.hasNext ? "há mais páginas" : "última página"}
          </span>
        )}
        {onNext && (
          <button
            type="button"
            onClick={onNext}
            disabled={pending}
            className="rounded-md border border-zinc-300 px-2.5 py-1 text-xs font-medium disabled:opacity-60 dark:border-zinc-700"
          >
            {pending ? "Carregando…" : "Próxima página →"}
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 dark:border-zinc-800">
        <TabButton active={tab === "json"} onClick={() => onTab("json")}>
          JSON
        </TabButton>
        <TabButton active={tab === "fields"} onClick={() => onTab("fields")}>
          Campos ({shape.fields.length})
        </TabButton>
        <div className="ml-auto flex gap-2 pb-1">
          <button type="button" onClick={copy} className="text-xs underline underline-offset-4">
            {copied ? "Copiado!" : "Copiar"}
          </button>
          <button type="button" onClick={download} className="text-xs underline underline-offset-4">
            Baixar .json
          </button>
        </div>
      </div>

      {tab === "json" ? (
        <pre className="max-h-[70vh] overflow-auto rounded-md bg-zinc-100 p-4 font-mono text-xs leading-relaxed dark:bg-zinc-900">
          {json}
        </pre>
      ) : (
        <FieldsTable shape={shape} />
      )}
    </>
  );
}

function FieldsTable({ shape }: { shape: ShapeReport }) {
  const sourceLabel =
    shape.source === "results" ? "itens de results" : shape.source === "array" ? "itens" : "objeto";
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-zinc-500">
        {shape.records} {sourceLabel} analisados. &quot;Presença&quot; = em quantos registros o
        campo aparece; campos que faltam em alguns registros são opcionais.
      </p>
      <div className="max-h-[70vh] overflow-auto rounded-md border border-zinc-200 dark:border-zinc-800">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 bg-zinc-100 dark:bg-zinc-900">
            <tr>
              <th className="px-3 py-2 font-semibold">Campo</th>
              <th className="px-3 py-2 font-semibold">Tipo(s)</th>
              <th className="px-3 py-2 text-right font-semibold">Presença</th>
              <th className="px-3 py-2 text-right font-semibold">Nulls</th>
              <th className="px-3 py-2 font-semibold">Exemplo</th>
            </tr>
          </thead>
          <tbody>
            {shape.fields.map((f) => (
              <tr key={f.path} className="border-t border-zinc-200 dark:border-zinc-800">
                <td className="px-3 py-1.5 font-mono">{f.path}</td>
                <td className="px-3 py-1.5">{f.types.join(" | ")}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">
                  {f.present}/{shape.records}
                </td>
                <td className="px-3 py-1.5 text-right tabular-nums">{f.nulls || ""}</td>
                <td className="max-w-[24rem] truncate px-3 py-1.5 font-mono text-zinc-600 dark:text-zinc-400">
                  {f.example}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`-mb-px border-b-2 px-3 py-1.5 text-sm ${
        active ? "border-foreground font-medium" : "border-transparent text-zinc-500"
      }`}
    >
      {children}
    </button>
  );
}

function StatusBadge({ status }: { status?: number }) {
  const ok = status !== undefined && status < 400;
  const color =
    status === undefined
      ? "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
      : ok
        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
        : "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300";
  return (
    <span className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-xs ${color}`}>
      {status ?? "erro"}
    </span>
  );
}

type PageInfo =
  | { kind: "page"; page: number; totalPages: number; total: string }
  | { kind: "cursor"; count: number; hasNext: boolean };

function pagination(body: unknown): PageInfo | null {
  if (typeof body !== "object" || body === null) return null;
  const b = body as Record<string, unknown>;
  if (typeof b.totalPages === "number" && typeof b.page === "number") {
    return { kind: "page", page: b.page, totalPages: b.totalPages, total: String(b.total ?? "?") };
  }
  if ("next" in b && Array.isArray(b.results)) {
    return { kind: "cursor", count: b.results.length, hasNext: Boolean(b.next) };
  }
  return null;
}

"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { Check, Loader2, Mic, MicOff, Save, Trash2, X } from "lucide-react";
import { createTransaction, type CreateTransactionState } from "@/app/app/add/actions";
import {
  parseExpenseCapture,
  type ExpenseCategoryOption,
} from "@/lib/finance/parseExpenseCapture";
import { cn } from "@/lib/utils/cn";
import {
  OPEN_VOICE_CAPTURE_EVENT,
  readVoiceDrafts,
  VOICE_DRAFTS_EVENT,
  type VoiceDraft,
  writeVoiceDrafts,
} from "@/lib/finance/voiceDrafts";

type SpeechResultEvent = {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
};

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  onresult: ((event: SpeechResultEvent) => void) | null;
  start: () => void;
  stop: () => void;
};

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

type SpeechWindow = Window & {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
};

const initialState: CreateTransactionState = {};

export function VoiceExpenseCapture({
  accountId,
  options,
  today,
}: {
  accountId: string;
  options: readonly ExpenseCategoryOption[];
  today: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [manualSelection, setManualSelection] = useState<{
    categoryId: string;
    subcategoryId: string;
  } | null>(null);
  const [manualDate, setManualDate] = useState<string | null>(null);
  const [manualDescription, setManualDescription] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<VoiceDraft[]>(() => {
    return readVoiceDrafts();
  });
  const [message, setMessage] = useState("");
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const listeningTimeoutRef = useRef<number | null>(null);
  const [state, formAction, pending] = useActionState(
    createTransaction,
    initialState,
  );

  const parsed = useMemo(
    () => parseExpenseCapture(transcript, options),
    [options, transcript],
  );
  const resolvedCategoryId = manualSelection
    ? manualSelection.categoryId
    : parsed.categoryId;
  const resolvedSubcategoryId = manualSelection
    ? manualSelection.subcategoryId
    : parsed.subcategoryId || "";
  const selectedCategoryId = manualSelection?.categoryId || parsed.categoryId || "";
  const selectedSubcategoryId =
    manualSelection?.subcategoryId || parsed.subcategoryId || "";
  const selectedCategory = options.find(
    (category) => category.categoryId === selectedCategoryId,
  );
  const availableSubcategories = selectedCategory?.subcategories ?? [];
  const selectedDate = manualDate ?? parsed.date ?? today;
  const resolvedDescription = manualDescription ?? parsed.description;
  const canConfirm = Boolean(accountId && parsed.amount !== null && resolvedCategoryId);

  useEffect(() => {
    const refreshDrafts = () => setDrafts(readVoiceDrafts());
    const openCapture = () => {
      setIsOpen(true);
      setMessage("");
    };

    window.addEventListener(VOICE_DRAFTS_EVENT, refreshDrafts);
    window.addEventListener(OPEN_VOICE_CAPTURE_EVENT, openCapture);

    return () => {
      window.removeEventListener(VOICE_DRAFTS_EVENT, refreshDrafts);
      window.removeEventListener(OPEN_VOICE_CAPTURE_EVENT, openCapture);
      recognitionRef.current?.stop();
      if (listeningTimeoutRef.current !== null) {
        window.clearTimeout(listeningTimeoutRef.current);
      }
    };
  }, []);

  function updateDrafts(nextDrafts: VoiceDraft[]) {
    setDrafts(nextDrafts);
    writeVoiceDrafts(nextDrafts);
  }

  function startListening() {
    if (isListening) {
      return;
    }

    const speechWindow = window as SpeechWindow;
    const Recognition =
      speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;

    if (!Recognition) {
      setMessage(
        "Este navegador no permite dictado directo. Puedes escribir la frase en el campo.",
      );
      return;
    }

    const recognition = new Recognition();
    recognition.lang = "es-ES";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      setManualSelection(null);
      setManualDate(null);
      setManualDescription(null);
      setTranscript(event.results[0]?.[0]?.transcript ?? "");
      recognition.stop();
    };
    recognition.onerror = () => {
      setMessage("No he podido escuchar la frase. Puedes escribirla manualmente.");
      setIsListening(false);
      if (listeningTimeoutRef.current !== null) {
        window.clearTimeout(listeningTimeoutRef.current);
        listeningTimeoutRef.current = null;
      }
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      setIsListening(false);
      if (listeningTimeoutRef.current !== null) {
        window.clearTimeout(listeningTimeoutRef.current);
        listeningTimeoutRef.current = null;
      }
    };
    setMessage("");
    setIsListening(true);
    recognitionRef.current = recognition;
    recognition.start();
    listeningTimeoutRef.current = window.setTimeout(() => {
      recognition.stop();
      setIsListening(false);
      setMessage("He parado el micrófono tras 15 segundos. Puedes volver a intentarlo.");
    }, 15000);
  }

  function stopListening() {
    recognitionRef.current?.stop();
    if (listeningTimeoutRef.current !== null) {
      window.clearTimeout(listeningTimeoutRef.current);
      listeningTimeoutRef.current = null;
    }
    setIsListening(false);
  }

  function saveDraft() {
    if (!transcript.trim()) {
      setMessage("Escribe o dicta un gasto antes de guardarlo como pendiente.");
      return;
    }

    const draft: VoiceDraft = {
      amount: parsed.amount,
      categoryId: manualSelection?.categoryId ?? parsed.categoryId,
      date: selectedDate,
      id: crypto.randomUUID(),
      label: resolvedDescription,
      subcategoryId: manualSelection?.subcategoryId ?? parsed.subcategoryId,
      text: transcript.trim(),
    };

    updateDrafts([draft, ...drafts].slice(0, 20));
    setMessage("Gasto guardado como pendiente en este dispositivo.");
    setManualSelection(null);
    setTranscript("");
  }

  function restoreDraft(draft: VoiceDraft) {
    setTranscript(draft.text);
    setManualDate(draft.date);
    setManualDescription(draft.label);
    setManualSelection({
      categoryId: draft.categoryId ?? "",
      subcategoryId: draft.subcategoryId ?? "",
    });
    setMessage("");
  }

  function removeDraft(id: string) {
    updateDrafts(drafts.filter((draft) => draft.id !== id));
  }

  return (
    <>
      <button
        className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-md border border-brand/30 bg-white px-3 text-xs font-semibold text-brand transition hover:bg-teal-50 sm:h-10 sm:text-sm"
        onClick={() => {
          setIsOpen(true);
          setMessage("");
        }}
        type="button"
      >
        <Mic aria-hidden="true" size={16} />
        <span>Añadir por voz</span>
      </button>

      {isOpen ? (
        <div className="fixed inset-0 z-50 flex items-end bg-slate-950/45 p-0 sm:items-center sm:justify-center sm:p-4">
          <div className="box-border max-h-[92dvh] w-full max-w-full overflow-x-hidden overflow-y-auto rounded-t-xl bg-white p-4 shadow-2xl sm:max-w-lg sm:rounded-xl sm:p-6">
            <div className="mb-5 flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-brand">
                  Captura rápida
                </p>
                <h2 className="mt-1 text-xl font-semibold text-slate-950">
                  ¿Qué has gastado?
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-slate-500">
                  Di o escribe algo como “30 euros de gasolina”.
                </p>
              </div>
              <button
                aria-label="Cerrar captura por voz"
                className="flex size-10 shrink-0 items-center justify-center rounded-md border border-border-soft text-slate-500 hover:bg-surface-muted"
                onClick={() => {
                  stopListening();
                  setIsOpen(false);
                }}
                type="button"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex items-start gap-2">
              <textarea
                className="min-h-24 flex-1 resize-none rounded-lg border border-border-soft px-3 py-3 text-base outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
                onChange={(event) => {
                  setManualSelection(null);
                  setManualDate(null);
                  setManualDescription(null);
                  setTranscript(event.target.value);
                }}
                placeholder="Añade 13,99 euros de gasolina"
                value={transcript}
              />
              <div className="flex shrink-0 flex-col items-center gap-1">
                <button
                  aria-label={isListening ? "Parar dictado" : "Dictar gasto"}
                  className={cn(
                    "flex size-14 items-center justify-center rounded-lg text-white shadow-sm transition",
                    isListening
                      ? "bg-rose-600 ring-4 ring-rose-100 hover:bg-rose-700"
                      : "bg-brand hover:bg-brand-strong",
                  )}
                  onClick={isListening ? stopListening : startListening}
                  type="button"
                >
                  {isListening ? <MicOff size={22} /> : <Mic size={22} />}
                </button>
                <span
                  aria-live="polite"
                  className={cn(
                    "text-[10px] font-bold uppercase tracking-wide",
                    isListening ? "text-rose-700" : "text-slate-400",
                  )}
                >
                  {isListening ? "Parar" : "Hablar"}
                </span>
              </div>
            </div>

            {isListening ? (
              <p className="mt-2 flex items-center gap-2 rounded-md bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                <span className="size-2 animate-pulse rounded-full bg-rose-600" />
                ESCUCHANDO · pulsa el botón rojo para parar
              </p>
            ) : null}

            {transcript ? (
              <div className="mt-4 rounded-lg border border-teal-200 bg-teal-50/70 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-teal-700">
                  He entendido
                </p>
                <p className="mt-2 text-lg font-semibold text-teal-950">
                  {parsed.amount !== null ? `${parsed.amount.toFixed(2).replace(".", ",")} €` : "Importe pendiente"}
                </p>
                <p className="mt-1 text-sm text-teal-900">
                  {parsed.categoryName ?? "Categoría pendiente"}
                  {parsed.subcategoryName ? ` · ${parsed.subcategoryName}` : ""}
                </p>
              </div>
            ) : null}

            {transcript ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <label className="block min-w-0 space-y-1.5">
                  <span className="text-sm font-medium text-slate-700">Fecha</span>
                  <input
                    className="box-border h-11 min-w-0 max-w-full w-full rounded-md border border-border-soft bg-white px-3 text-sm"
                    onChange={(event) => setManualDate(event.target.value)}
                    required
                    type="date"
                    value={selectedDate}
                  />
                </label>
                <label className="block min-w-0 space-y-1.5">
                  <span className="text-sm font-medium text-slate-700">Categoría</span>
                  <select
                    className="h-11 w-full rounded-md border border-border-soft bg-white px-3 text-sm"
                    onChange={(event) => {
                      setManualSelection({
                        categoryId: event.target.value,
                        subcategoryId: "",
                      });
                    }}
                    value={selectedCategoryId}
                  >
                    <option value="">Selecciona una categoría</option>
                    {options.map((category) => (
                      <option key={category.categoryId} value={category.categoryId}>
                        {category.categoryName}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block min-w-0 space-y-1.5">
                  <span className="text-sm font-medium text-slate-700">Subcategoría</span>
                  <select
                    className="h-11 w-full rounded-md border border-border-soft bg-white px-3 text-sm"
                    disabled={!selectedCategoryId}
                    onChange={(event) =>
                      setManualSelection({
                        categoryId: selectedCategoryId,
                        subcategoryId: event.target.value,
                      })
                    }
                    value={selectedSubcategoryId}
                  >
                    <option value="">Sin subcategoría</option>
                    {availableSubcategories.map((subcategory) => (
                      <option key={subcategory.id} value={subcategory.id}>
                        {subcategory.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            ) : null}

            {transcript ? (
              <label className="mt-4 block space-y-1.5">
                <span className="text-sm font-medium text-slate-700">
                  Descripción
                </span>
                <input
                  className="box-border h-11 min-w-0 max-w-full w-full rounded-md border border-border-soft bg-white px-3 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
                  onChange={(event) => setManualDescription(event.target.value)}
                  placeholder="Ej. Compra de gasolina"
                  type="text"
                  value={resolvedDescription}
                />
              </label>
            ) : null}

            {state.error || message ? (
              <p className="mt-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                {state.error ?? message}
              </p>
            ) : null}

            <form action={formAction} className="mt-5 grid gap-2 sm:grid-cols-2">
              <input name="type" type="hidden" value="expense" />
              <input name="amount" type="hidden" value={parsed.amount ?? ""} />
              <input name="date" type="hidden" value={selectedDate} />
              <input name="accountId" type="hidden" value={accountId} />
              <input name="categoryId" type="hidden" value={resolvedCategoryId ?? ""} />
              <input name="subcategoryId" type="hidden" value={resolvedSubcategoryId} />
              <input name="description" type="hidden" value={resolvedDescription} />
              <button
                className="inline-flex h-12 items-center justify-center gap-2 rounded-md border border-border-soft px-4 text-sm font-semibold text-slate-700 hover:bg-surface-muted disabled:opacity-50"
                disabled={!transcript.trim()}
                onClick={saveDraft}
                type="button"
              >
                <Save size={17} />
                Dejar pendiente
              </button>
              <button
                className="inline-flex h-12 items-center justify-center gap-2 rounded-md bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-50"
                disabled={!canConfirm || pending}
                type="submit"
              >
                {pending ? <Loader2 className="animate-spin" size={17} /> : <Check size={17} />}
                Añadir gasto
              </button>
            </form>

            {drafts.length > 0 ? (
              <div className="mt-6 border-t border-border-soft pt-4">
                <p className="text-sm font-semibold text-slate-900">
                  Pendientes en este dispositivo ({drafts.length})
                </p>
                <div className="mt-2 max-h-40 space-y-2 overflow-y-auto">
                  {drafts.map((draft) => (
                    <div className="flex items-center gap-2 rounded-md bg-surface-muted px-3 py-2" key={draft.id}>
                      <button
                        className="min-w-0 flex-1 truncate text-left text-sm text-slate-700 hover:text-brand"
                        onClick={() => restoreDraft(draft)}
                        type="button"
                      >
                        {draft.text}
                      </button>
                      <button
                        aria-label="Eliminar pendiente"
                        className="flex size-8 shrink-0 items-center justify-center text-slate-400 hover:text-rose-600"
                        onClick={() => removeDraft(draft.id)}
                        type="button"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}

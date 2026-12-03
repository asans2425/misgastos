export type VoiceDraft = {
  id: string;
  text: string;
  date: string;
  amount: number | null;
  categoryId: string | null;
  subcategoryId: string | null;
  label: string;
};

export const VOICE_DRAFTS_STORAGE_KEY = "moneyflow-voice-expense-drafts";
export const VOICE_DRAFTS_EVENT = "moneyflow:voice-drafts-changed";
export const OPEN_VOICE_CAPTURE_EVENT = "moneyflow:open-voice-capture";

export function readVoiceDrafts(): VoiceDraft[] {
  if (typeof window === "undefined") {
    return [];
  }

  try {
    const saved = window.localStorage.getItem(VOICE_DRAFTS_STORAGE_KEY);
    const parsed: unknown = saved ? JSON.parse(saved) : [];

    return Array.isArray(parsed) ? (parsed as VoiceDraft[]) : [];
  } catch {
    return [];
  }
}

export function writeVoiceDrafts(drafts: VoiceDraft[]) {
  window.localStorage.setItem(VOICE_DRAFTS_STORAGE_KEY, JSON.stringify(drafts));
  window.dispatchEvent(new CustomEvent(VOICE_DRAFTS_EVENT));
}

export function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export function isVoiceDraftOverdue(draft: VoiceDraft, today = getLocalDateKey()) {
  return draft.date < today;
}

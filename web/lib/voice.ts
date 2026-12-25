// Voice in the chat, using the browser's built-in speech features (free, no server).
// Speech-to-text: SpeechRecognition (Chrome, Edge, Safari; not Firefox).
// Text-to-speech: speechSynthesis (all modern browsers).

type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

export function makeRecognition(): Recognition | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!Ctor) return null;
  const r = new Ctor();
  r.lang = "en-IN"; // Indian English
  r.interimResults = true;
  r.continuous = false;
  return r;
}

export function canSpeak(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

/** Text that sounds right when read aloud. */
export function speakableText(text: string): string {
  return text
    .replace(/\(Test mode[^)]*\)/g, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/₹\s?(\d+)/g, "$1 rupees")
    // booking codes like "VSH-Y6Z" are read letter by letter
    .replace(/\b([A-Z2-9]{3})-([A-Z2-9]{3})\b/g, (_, a: string, b: string) => `${a.split("").join(" ")}, ${b.split("").join(" ")}`)
    .replace(/([^.!?:])\n+/g, "$1. ")
    .replace(/\n+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function speak(text: string) {
  if (!canSpeak()) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(speakableText(text));
  u.lang = "en-IN";
  const voice = synth.getVoices().find((v) => v.lang === "en-IN") ?? synth.getVoices().find((v) => v.lang.startsWith("en"));
  if (voice) u.voice = voice;
  synth.speak(u);
}

export function stopSpeaking() {
  if (canSpeak()) window.speechSynthesis.cancel();
}

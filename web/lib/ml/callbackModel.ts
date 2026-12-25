// Call-back sorting: runs the model trained in Python (agent/app/callback_model.py)
// right here in the web app, so it works even while the AI server sleeps.
// It re-does scikit-learn's maths exactly: TF-IDF of words, word pairs and character
// 2-4-grams, then logistic regression. A test checks we match Python's probabilities.
import model from "./callback-model.json";

type Vectorizer = { vocab: Record<string, number>; idf: number[] };
export type CallbackCategory = "medical" | "complaint" | "change" | "booking" | "records" | "billing" | "other";

const WORDS = model.words as Vectorizer;
const CHARS = model.chars as Vectorizer;
const N_WORDS = WORDS.idf.length;

/** scikit-learn word tokens: runs of 2+ letters/digits/underscores (token_pattern \b\w\w+\b). */
function wordTerms(text: string): string[] {
  const tokens = (text.toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? []).filter((t) => Array.from(t).length >= 2);
  const terms = [...tokens];
  for (let i = 0; i + 1 < tokens.length; i++) terms.push(`${tokens[i]} ${tokens[i + 1]}`);
  return terms;
}

/** scikit-learn "char_wb" n-grams (2 to 4 characters, padded with a space on each side of every word). */
function charTerms(text: string, minN = 2, maxN = 4): string[] {
  const out: string[] = [];
  for (const word of text.toLowerCase().split(/\s+/).filter(Boolean)) {
    const w = Array.from(` ${word} `);
    for (let n = minN; n <= maxN; n++) {
      let offset = 0;
      out.push(w.slice(offset, offset + n).join(""));
      while (offset + n < w.length) {
        offset++;
        out.push(w.slice(offset, offset + n).join(""));
      }
      if (offset === 0) break; // a short word is counted once
    }
  }
  return out;
}

/** Sublinear TF-IDF, normalised to length 1 (as scikit-learn does). Returns index -> value. */
function tfidf(terms: string[], v: Vectorizer, offset: number): Map<number, number> {
  const counts = new Map<number, number>();
  for (const t of terms) {
    const i = v.vocab[t];
    if (i !== undefined) counts.set(i, (counts.get(i) ?? 0) + 1);
  }
  const vec = new Map<number, number>();
  let norm = 0;
  for (const [i, c] of counts) {
    const x = (1 + Math.log(c)) * v.idf[i];
    vec.set(i + offset, x);
    norm += x * x;
  }
  norm = Math.sqrt(norm) || 1;
  for (const [i, x] of vec) vec.set(i, x / norm);
  return vec;
}

export function callbackProbabilities(text: string): number[] {
  const x = new Map([...tfidf(wordTerms(text), WORDS, 0), ...tfidf(charTerms(text), CHARS, N_WORDS)]);
  const scores = model.coef.map((row, c) => {
    let s = model.intercept[c];
    for (const [i, xi] of x) s += row[i] * xi;
    return s;
  });
  const max = Math.max(...scores);
  const exp = scores.map((s) => Math.exp(s - max));
  const sum = exp.reduce((a, b) => a + b, 0);
  return exp.map((e) => e / sum);
}

export function classifyCallback(reason: string): { category: CallbackCategory; confidence: number } {
  const p = callbackProbabilities(reason);
  let best = 0;
  for (let i = 1; i < p.length; i++) if (p[i] > p[best]) best = i;
  const category = (p[best] >= model.minConfidence ? model.classes[best] : "other") as CallbackCategory;
  return { category, confidence: Math.round(p[best] * 1000) / 1000 };
}

export const CALLBACK_LABELS = model.labels as Record<CallbackCategory, string>;
export const CALLBACK_PRIORITY = model.priority as CallbackCategory[];
export const MODEL_CHECKS = model.checks;

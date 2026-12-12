import { staticPages } from "./staticPages";
import { fruitLotsContent } from "./fruitLotsContent";
import { fruitSeoPages } from "./fruitSeoPages";
import { normalizeSearchText } from "../../../../packages/shared-config/fruitSearch.mjs";

// Only routes rendered as public eFruitMandi pages are eligible knowledge sources.
const PUBLIC_STATIC_PAGE_KEYS = [
  "about", "story", "visionMission", "why", "contact", "faqs", "privacy", "terms",
  "refund", "payment", "kyc", "ogVerified", "commission", "logistics", "community",
  "buyerGuide", "growerGuide", "logisticsGuide", "grading", "report", "deletion",
];
const PUBLIC_ARTICLE_TYPES = {
  buyers: "fruit-buyers",
  growers: "fruit-growers",
  marketPrice: "market-price",
};
const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "can", "do", "does", "for", "from",
  "how", "i", "in", "is", "it", "me", "of", "on", "or", "please", "the", "to",
  "what", "when", "where", "which", "who", "why", "with", "you", "your",
]);

function addEntry(entries, { text, question = "", title, path }) {
  const cleanText = String(text || "").trim();
  if (!cleanText || !path) return;
  entries.push({ text: cleanText, question, title: title || question || "Public information", path });
}

function sectionText(section) {
  return [section?.title, section?.body, section?.steps, section?.bullets, section?.items]
    .flat(Infinity)
    .filter((value) => typeof value === "string" && value.trim())
    .join("\n");
}

function buildPublicEntries() {
  const entries = [];

  PUBLIC_STATIC_PAGE_KEYS.forEach((key) => {
    const page = staticPages[key];
    if (!page?.route || !page.route.startsWith("/")) return;
    addEntry(entries, { text: page.intro, title: page.title, path: page.route });
    (page.sections || []).forEach((section) => {
      addEntry(entries, { text: sectionText(section), title: section.title || page.title, path: page.route });
    });
    (page.faqs || []).forEach((group) => {
      (group.items || []).forEach((item) => {
        const question = item.q || item.question || "";
        const answer = item.a || item.answer || "";
        addEntry(entries, { text: answer, question, title: question || page.title, path: page.route });
      });
    });
  });

  Object.entries(fruitLotsContent).forEach(([fruitSlug, page]) => {
    const path = `/fruit-lots/${fruitSlug}`;
    addEntry(entries, { text: page.intro, title: page.h1 || page.title, path });
    (page.sections || []).forEach((section) => {
      addEntry(entries, { text: sectionText(section), title: section.title || page.h1, path });
    });
  });

  Object.entries(fruitSeoPages).forEach(([type, pages]) => {
    if (!PUBLIC_ARTICLE_TYPES[type]) return;
    Object.entries(pages || {}).forEach(([fruitSlug, page]) => {
      const path = `/blog/${PUBLIC_ARTICLE_TYPES[type]}/${fruitSlug}`;
      addEntry(entries, { text: page.intro, title: page.h1 || page.title, path });
      (page.sections || []).forEach((section) => {
        addEntry(entries, { text: sectionText(section), title: section.title || page.h1, path });
      });
    });
  });

  const transportPage = fruitSeoPages.transport;
  if (transportPage?.title) {
    addEntry(entries, { text: transportPage.intro, title: transportPage.h1 || transportPage.title, path: "/blog/fruit-transport" });
    (transportPage.sections || []).forEach((section) => {
      addEntry(entries, { text: sectionText(section), title: section.title || transportPage.h1, path: "/blog/fruit-transport" });
    });
  }

  return entries;
}

const publicEntries = buildPublicEntries();

function words(value) {
  return new Set(normalizeSearchText(value).split(" ").filter(Boolean));
}

function hasWord(wordsInEntry, word) {
  if (wordsInEntry.has(word)) return true;
  if (word.length > 3 && wordsInEntry.has(`${word}s`)) return true;
  return word.length > 4 && word.endsWith("s") && wordsInEntry.has(word.slice(0, -1));
}

export function getApprovedPromptAnswer(prompt) {
  const normalized = normalizeSearchText(prompt);
  if (normalized === "grower guidance") {
    return { text: staticPages.growerGuide.intro, source: { label: "Grower Guide", path: staticPages.growerGuide.route } };
  }
  if (normalized === "buyer checklist") {
    return { text: staticPages.buyerGuide.intro, source: { label: "Buyer Guide", path: staticPages.buyerGuide.route } };
  }
  return null;
}

export function findApprovedPublicAnswer(question) {
  const normalizedQuestion = normalizeSearchText(question);
  if (!normalizedQuestion) return null;

  const exactFaq = publicEntries.find((entry) => entry.question && normalizeSearchText(entry.question) === normalizedQuestion);
  if (exactFaq) return { text: exactFaq.text, source: { label: exactFaq.title, path: exactFaq.path } };

  const queryWords = [...words(question)].filter((word) => word.length > 2 && !STOP_WORDS.has(word));
  if (queryWords.length < 2) return null;

  const ranked = publicEntries.map((entry, index) => {
    const searchable = `${entry.question} ${entry.title} ${entry.text}`;
    const entryWords = words(searchable);
    const matches = queryWords.filter((word) => hasWord(entryWords, word)).length;
    const coverage = matches / queryWords.length;
    const phraseMatch = normalizeSearchText(searchable).includes(normalizedQuestion);
    return { entry, index, matches, coverage, phraseMatch, score: matches * 3 + coverage * 2 + (phraseMatch ? 5 : 0) };
  }).filter((result) => result.matches >= Math.min(2, queryWords.length) && result.coverage >= 0.5);

  ranked.sort((left, right) => right.score - left.score || right.coverage - left.coverage || left.index - right.index);
  const match = ranked[0]?.entry;
  return match ? { text: match.text, source: { label: match.title, path: match.path } } : null;
}

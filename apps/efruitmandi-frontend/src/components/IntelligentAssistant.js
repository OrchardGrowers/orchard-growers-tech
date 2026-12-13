import { createContext, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router-dom";
import API, { API_BASE_URL } from "../services/api";
import { business, staticPages } from "../data/staticPages";
import {
  classifySearchIntent,
  findFruitByCommodityName,
  findFruitEntity,
  normalizeSearchText,
} from "../../../../packages/shared-config/fruitSearch.mjs";
import { findApprovedPublicAnswer, getApprovedPromptAnswer } from "../data/publicAssistantKnowledge";
import "./IntelligentAssistant.css";

function AiMark({ idle = false }) {
  return (
    <img
      className={`ef-ai-image${idle ? " ef-ai-image--idle" : ""}`}
      src="/assets/chatbot/si-chatbot-icon.png"
      alt=""
      aria-hidden="true"
    />
  );
}

const welcome = {
  id: "welcome",
  role: "assistant",
  text: "Hello! I can help you create an eFruitMandi account, register Grower or Logistics profiles, find fruit lots, or check mandi rates.",
};
const prompts = ["Account setup", "Find fruit lots", "Grower guidance", "Buyer checklist"];
const SUPPORT_SESSION_KEY = "efruitmandiSupportConversation";
const ASSISTANT_SESSION_KEY = "efruitmandiAssistantConversation";
const AssistantContext = createContext(null);

function readSupportConversation() {
  if (typeof window === "undefined") return null;
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(SUPPORT_SESSION_KEY) || "null");
    return typeof saved?.ticketNumber === "string" && (typeof saved?.accessToken === "string" || saved?.accountLinked === true) ? saved : null;
  } catch {
    return null;
  }
}

function readAssistantSession() {
  if (typeof window === "undefined") return null;
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(ASSISTANT_SESSION_KEY) || "null");
    return typeof saved?.ticketNumber === "string" && (typeof saved?.accessToken === "string" || saved?.accountLinked === true)
      ? { ...saved, restored: true }
      : null;
  } catch {
    return null;
  }
}

function serializeAssistantAnswer(answer) {
  const lines = [String(answer?.text || "")];
  for (const step of answer?.steps || []) {
    lines.push(`${step.title || "Step"}: ${step.details || ""}${step.linkLabel ? ` (${step.linkLabel}: ${step.path || ""})` : ""}`);
  }
  for (const item of answer?.items || []) lines.push(`${item.title || "Item"}: ${item.details || ""} (${item.path || ""})`);
  if (answer?.source) lines.push(`Source: ${answer.source.label || "eFruitMandi"} (${answer.source.path || ""})`);
  return lines.filter(Boolean).join("\n").slice(0, 5000);
}

function apiUrl(path) {
  return `${String(API_BASE_URL || "").replace(/\/$/, "")}${path}`;
}

async function fetchPublicJson(path) {
  const response = await fetch(apiUrl(path), {
    headers: { Accept: "application/json" },
    credentials: "omit",
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`Public data request failed (${response.status})`);
  return response.json();
}

function matchesFruitName(value, fruit) {
  if (!fruit) return false;
  const normalized = normalizeSearchText(String(value || "").replace(/\s+fruit$/i, ""));
  return Boolean(normalized && fruit.aliases.includes(normalized));
}

function lotStatus(lot) {
  if (lot?.historical) return "Ended";
  const status = String(lot?.status || "").trim().toUpperCase();
  return ({ AVAILABLE: "Available", SCHEDULED: "Scheduled", IN_AUCTION: "In auction" })[status] ||
    (status ? status.replace(/_/g, " ").toLowerCase().replace(/^./, (letter) => letter.toUpperCase()) : "Status unavailable");
}

function formatDate(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function formatDateTime(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

function formatPrice(value) {
  if (value === null || value === undefined || value === "") return "";
  const number = Number(value);
  return Number.isFinite(number) ? `₹${number.toLocaleString("en-IN", { maximumFractionDigits: 2 })}` : "";
}

function priceLine(label, kgValue, rawValue, unit) {
  const usesKgValue = kgValue !== null && kgValue !== undefined && kgValue !== "";
  const value = usesKgValue ? kgValue : rawValue;
  const formatted = formatPrice(value);
  if (!formatted) return "";
  const displayUnit = usesKgValue ? "INR/kg" : unit;
  return `${label}: ${formatted}${displayUnit ? ` (${displayUnit})` : " (unit not provided)"}`;
}

function isHumanSupportRequest(question) {
  const normalized = normalizeSearchText(question);
  const raw = String(question || "").toLowerCase();
  return /\b(live assistant|live agent|live support|human assistant|human agent|human representative|human support|real person|live representative)\b/.test(normalized) ||
    (/\b(human|person|agent|representative|support staff)\b/.test(normalized) &&
      /\b(talk|speak|chat|connect|want|need|transfer)\b/.test(normalized)) ||
    /(?:human|insaan)\s+se\s+(?:baat|chat)|live\s+(?:assistant|support|agent)\s+chahiye|mujhe\s+(?:kisi\s+)?(?:human|insaan|representative)\s+se\s+baat/i.test(raw);
}

function answerBasicConversation(question) {
  const normalized = normalizeSearchText(question);
  if (/^(hi|hello|hey|hey there|hello there|good morning|good afternoon|good evening|namaste|namaskar)$/.test(normalized)) {
    return { text: "Hello! I’m the eFruitMandi.live assistant. What can I help you with on the platform?" };
  }
  if (/^(what is your name|whats your name|who am i talking to|can i ask you something)$/.test(normalized)) {
    return { text: "You’re chatting with the eFruitMandi.live assistant. Ask me about the platform, or choose “Chat with a human” if you’d like staff support." };
  }
  if (/^(how are you|how are you doing|hows it going|whats up)$/.test(normalized)) {
    return { text: "I’m here and ready to help with eFruitMandi.live. You can ask about public fruit lots, mandi rates, or platform guides." };
  }
  if (/^(what is (?:e fruit mandi|efruitmandi)(?: live)?|what is this platform|tell me about (?:e fruit mandi|efruitmandi)(?: live)?|tell me about this platform)$/.test(normalized)) {
    return {
      text: staticPages.about.intro,
      source: { label: staticPages.about.title, path: staticPages.about.route },
    };
  }
  if (/^(who are you|what are you|who is this|what is this assistant|are you efruitmandi(?: live)?|are you e fruit mandi|are you a bot)$/.test(normalized)) {
    return {
      text: "I’m eFruitMandi.live’s virtual assistant. I answer from the platform’s approved public information and can help with fruit listings, mandi rates, guides, and support.",
      source: { label: "About eFruitMandi", path: "/about" },
    };
  }
  if (/^(what can you do(?: for me)?|what do you do(?: for me)?|how can you help(?: me)?|can you help me|i need help|what can i ask|help)$/.test(normalized)) {
    return {
      text: "I can help you find public fruit lots, check mandi-rate records, and answer questions from eFruitMandi guides, FAQs, and policies. Ask me about a fruit or choose a topic below.",
      source: { label: "eFruitMandi FAQs", path: "/faqs" },
    };
  }
  if (/\b(grower|farmer)\b/.test(normalized) && /\b(guide|guidance|register|registration|sell|selling|listing|list|start|setup|onboard)\b/.test(normalized)) {
    return getApprovedPromptAnswer("Grower guidance");
  }
  if (/\b(buyer|trader|wholesaler)\b/.test(normalized) && /\b(guide|guidance|checklist|register|registration|buy|buying|offer|start|setup|onboard)\b/.test(normalized)) {
    return getApprovedPromptAnswer("Buyer checklist");
  }
  if (/^(thanks|thank you|thank you so much|thanks a lot|appreciate it)$/.test(normalized)) {
    return { text: "You’re welcome! I’m here if you have another eFruitMandi question." };
  }
  if (/^(bye|goodbye|see you|talk to you later)$/.test(normalized)) {
    return { text: "Goodbye! Come back any time you need help with eFruitMandi.live." };
  }
  if (/\b(contact details|support phone|support email|contact support|how do i contact|how can i contact|how to contact|support contact)\b/.test(normalized)) {
    return {
      text: `You can contact eFruitMandi support by calling ${business.phone} or emailing ${business.email}.`,
      source: { label: "Contact eFruitMandi", path: "/contact-us" },
    };
  }
  return null;
}

function answerAccountSetup(question) {
  const normalized = normalizeSearchText(question);
  const asksToRegister = /\b(create|open|make|register|registration|signup|sign up|onboard|join|setup|set up|new)\b/.test(normalized);
  const accountOrRole = /\b(account|profile|user|grower|farmer|buyer|driver|logistic|logistics)\b/.test(normalized);
  const asksInHinglish = /\b(account|profile)\b.*\b(kaise|bana|banana|banaye|banayen|banayein|khole|kholein|kholna|kholne)\b|\b(kaise|bana|banana|banaye|banayen|banayein|khole|kholein|kholna|kholne)\b.*\b(account|profile|grower|driver|logistics)\b/.test(normalized);
  if (!(asksToRegister && accountOrRole) && !asksInHinglish) return null;

  return {
    text: "Create one eFruitMandi user account first, then add the profile you need:",
    steps: [
      {
        title: "Create your user account",
        details: "Open account sign-up, choose Create account, enter your name and email or mobile number, verify the OTP, create a password, and accept the Terms of Service and Privacy Policy.",
        path: "/login?mode=signup",
        linkLabel: "Open account sign-up",
      },
      {
        title: "Add a Grower profile",
        details: "Sign in, open Grower registration, and submit your orchard/profile and contact details. After completing KYC, add fruit, variety, grade, packing, quantity, location, and photos for a listing.",
        path: "/register-grower",
        linkLabel: "Register as Grower",
      },
      {
        title: "Add a Buyer profile (if you want to buy)",
        details: "Submit the Buyer profile. After completing KYC, you can use listing offers.",
        path: "/register-buyer",
        linkLabel: "Register as Buyer",
      },
      {
        title: "Add a Driver / Logistics Partner profile",
        details: "Open Logistics Partner registration and enter the logistics/owner contact, vehicle, and driver details. A logistics partner is normally appointed through the grower or seller. Grower + Logistics profiles may share an account when requirements are met; Buyer + Logistics profiles cannot share one account.",
        path: "/register-driver",
        linkLabel: "Register as Logistics Partner",
      },
      {
        title: "Complete KYC for each profile",
        details: "KYC is mandatory and free for Growers, Buyers, and Logistics Partners. Choose the profile you registered and submit its required details and documents. Driver KYC includes driving-license information. After verification, use the relevant profile features.",
        path: "/kyc",
        linkLabel: "Open KYC",
      },
      {
        title: "Need assistance?",
        details: `For any assistance, contact eFruitMandi at ${business.phone} or ${business.email}.`,
        path: "/contact-us",
        linkLabel: "Contact Us",
      },
    ],
  };
}

function publicSearchPath(fruit) {
  return `/search?q=${encodeURIComponent(fruit?.name || "")}`;
}

async function answerPublicLots(question, fruit) {
  const searchPath = publicSearchPath(fruit);
  try {
    const lots = await fetchPublicJson("/products?platform=efruitmandi");
    if (!Array.isArray(lots)) throw new Error("Unexpected public listing response");
    const matchingLots = lots.filter((item) =>
      item?.createdSource !== "admin-panel" && matchesFruitName(item?.fruitName, fruit)
    );
    const items = matchingLots.slice(0, 5).map((lot) => {
      const id = lot._id || lot.id;
      const location = typeof lot.location === "string" ? lot.location : lot.location?.name;
      return {
        title: lot.title || lot.fruitName || "Public listing",
        path: id ? `/lots/${encodeURIComponent(id)}` : searchPath,
        details: [lot.variety, location, lotStatus(lot)].filter(Boolean).join(" · "),
      };
    });
    return {
      text: matchingLots.length
        ? `Public ${fruit.name} listing records returned by the marketplace:`
        : `No matching public ${fruit.name} listings were returned. You can check public search for later listings.`,
      items,
      source: { label: "Public fruit listings", path: searchPath },
    };
  } catch {
    return {
      text: `I couldn't load public ${fruit.name} listing data right now, so I can't give a reliable answer.`,
      source: { label: "Public fruit search", path: searchPath },
      supportQuestion: question,
    };
  }
}

async function answerPublicRates(question, fruit) {
  const ratesPath = `/mandi-rates/${fruit.slug}`;
  try {
    const response = await fetchPublicJson(`/mandi-rates?commodity=${encodeURIComponent(fruit.name)}`);
    if (!Array.isArray(response?.records)) throw new Error("Unexpected public rate response");
    const rates = response.records.filter((record) =>
      findFruitByCommodityName(record.commodity || record.fruit)?.slug === fruit.slug
    );
    const items = rates.slice(0, 5).map((rate) => ({
      title: [rate.commodity, rate.market || rate.mandi, [rate.district, rate.state].filter(Boolean).join(", ")]
        .filter(Boolean)
        .join(" · ") || "Public mandi-rate record",
      path: ratesPath,
      details: [
        rate.variety,
        rate.arrivalDate ? `Arrival date: ${formatDate(rate.arrivalDate) || "not available"}` : "",
        priceLine("Min", rate.minPriceKg, rate.minPrice, rate.unit),
        priceLine("Modal", rate.modalPriceKg, rate.modalPrice, rate.unit),
        priceLine("Max", rate.maxPriceKg, rate.maxPrice, rate.unit),
      ].filter(Boolean).join(" · "),
    }));
    return {
      text: rates.length
        ? `Public ${fruit.name} mandi-rate records returned by the rates service:`
        : `No matching public ${fruit.name} mandi-rate records were returned. You can check the public rates page for available records.`,
      items,
      source: { label: `${fruit.name} public mandi rates`, path: ratesPath },
    };
  } catch {
    return {
      text: `I couldn't load public ${fruit.name} mandi-rate data right now, so I can't give a reliable answer.`,
      source: { label: `${fruit.name} public mandi rates`, path: ratesPath },
      supportQuestion: question,
    };
  }
}

async function answerQuestion(question) {
  if (isHumanSupportRequest(question)) {
    return {
      text: "Choose a live eFruitMandi representative from the queue above, or start a support request if nobody is live. Replies will appear in this conversation.",
      supportQuestion: question,
      handoff: true,
    };
  }

  const basicAnswer = answerBasicConversation(question);
  if (basicAnswer) return basicAnswer;

  const accountSetupAnswer = answerAccountSetup(question);
  if (accountSetupAnswer) return accountSetupAnswer;

  const promptAnswer = getApprovedPromptAnswer(question);
  if (promptAnswer) return promptAnswer;

  const normalizedQuestion = normalizeSearchText(question);
  if (normalizedQuestion === "find fruit lots") {
    return {
      text: "Name a fruit and ask about its lots to check matching public listings, or open public fruit search.",
      source: { label: "Public fruit search", path: "/search" },
    };
  }

  const intent = classifySearchIntent(question);
  const wantsRates = intent === "mandi_price";
  const wantsLots = intent === "fruit_lot" || /\b(lot|lots|listing|listings|consignment|consignments|stock|available|availability)\b/.test(normalizedQuestion);
  if (wantsRates || wantsLots) {
    const fruit = findFruitEntity(question);
    if (!fruit) {
      return {
        text: "Please include a fruit name so I can check the matching public records.",
        source: { label: wantsRates ? "Public mandi rates" : "Public fruit search", path: wantsRates ? "/mandi-rates" : "/search" },
      };
    }
    return wantsRates ? answerPublicRates(question, fruit) : answerPublicLots(question, fruit);
  }

  const grounded = findApprovedPublicAnswer(question);
  if (grounded) return grounded;
  return {
    text: "I couldn't find a reliable answer in the public eFruitMandi.live information I can access. I can help only with this platform; try asking about public fruit lots, mandi rates, guides, or FAQs.",
    source: { label: "eFruitMandi FAQs", path: "/faqs" },
    supportQuestion: question,
  };
}

export function AssistantLauncher() {
  const { open, setOpen } = useContext(AssistantContext);
  return <span className="ef-ai"><button type="button" className="ef-ai-nav-launcher" title="eFruitMandi Intelligent Assistant" aria-label="Open eFruitMandi Intelligent Assistant" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((value) => !value)}><AiMark idle={!open} /></button></span>;
}

export default function IntelligentAssistant({ children }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState([welcome]);
  const [liveAgents, setLiveAgents] = useState([]);
  const [agentQueueState, setAgentQueueState] = useState("loading");
  const [supportConversation, setSupportConversation] = useState(readSupportConversation);
  const [assistantSession, setAssistantSession] = useState(readAssistantSession);
  const [accountSupportHistory, setAccountSupportHistory] = useState([]);
  const [showSupportHistory, setShowSupportHistory] = useState(false);
  const [supportHistoryLoading, setSupportHistoryLoading] = useState(false);
  const [supportHistoryError, setSupportHistoryError] = useState("");
  const [assistantHistoryError, setAssistantHistoryError] = useState("");
  const [supportThread, setSupportThread] = useState([]);
  const [supportStatus, setSupportStatus] = useState("");
  const [supportAssignedAgent, setSupportAssignedAgent] = useState(null);
  const [supportThreadError, setSupportThreadError] = useState("");
  const [supportSending, setSupportSending] = useState(false);
  const [assistantSending, setAssistantSending] = useState(false);
  const [supportIntake, setSupportIntake] = useState(null);
  const [supportIntakeSubmitting, setSupportIntakeSubmitting] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState("");
  const [voiceLanguage, setVoiceLanguage] = useState(() => {
    if (typeof navigator === "undefined") return "en-IN";
    const browserLanguages = [navigator.language, ...(navigator.languages || [])];
    return browserLanguages.some((language) => String(language || "").toLowerCase().startsWith("hi"))
      ? "hi-IN"
      : "en-IN";
  });
  const panel = useRef(null);
  const end = useRef(null);
  const nextMessageId = useRef(0);
  const supportRequests = useRef(new Set());
  const assistantSessionRef = useRef(assistantSession);
  const assistantSessionCreateRequest = useRef(null);
  const assistantTurnLock = useRef(false);
  const voiceRecognition = useRef(null);
  const location = useLocation();
  const SpeechRecognition = typeof window === "undefined"
    ? null
    : window.SpeechRecognition || window.webkitSpeechRecognition;

  useEffect(() => { assistantSessionRef.current = assistantSession; }, [assistantSession]);

  const saveAssistantSession = (session) => {
    assistantSessionRef.current = session;
    setAssistantSession(session);
    try {
      if (session) {
        const { restored, ...stored } = session;
        window.sessionStorage.setItem(ASSISTANT_SESSION_KEY, JSON.stringify(stored));
      } else window.sessionStorage.removeItem(ASSISTANT_SESSION_KEY);
    } catch { /* The saved transcript remains on the server if tab storage is unavailable. */ }
  };

  const getSessionApiResult = async (session, action, body) => {
    const encoded = encodeURIComponent(session.ticketNumber);
    const hasAccountSession = session.accountLinked && Boolean(window.localStorage.getItem("accessToken"));
    const accountPath = `/user/chatbot-support/history/${encoded}/${action}`;
    const capabilityPath = `/user/chatbot-support/${encoded}/${action}`;
    if (hasAccountSession) {
      const response = await API.post(accountPath, body);
      return response.data;
    }
    if (!session.accessToken) throw new Error("Sign in again to continue this saved chat.");
    const response = await fetch(apiUrl(capabilityPath), {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: `SupportChat ${session.accessToken}` },
      credentials: "omit",
      cache: "no-store",
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) throw new Error(result?.msg || "Could not save this chat message.");
    return result;
  };

  const ensureAssistantSession = async (question) => {
    if (assistantSessionRef.current) return { session: assistantSessionRef.current, created: false };
    if (assistantSessionCreateRequest.current) {
      const pending = await assistantSessionCreateRequest.current;
      return { session: pending.session, created: false };
    }
    const createRequest = (async () => {
      const accessToken = window.localStorage.getItem("accessToken");
      const headers = { Accept: "application/json", "Content-Type": "application/json" };
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
      const response = await fetch(apiUrl("/user/chatbot-support/session"), {
        method: "POST", headers, credentials: "omit", cache: "no-store",
        body: JSON.stringify({ question }), signal: AbortSignal.timeout(10000),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ticketNumber) throw new Error(result?.msg || "Could not save this chat history.");
      const session = {
        ticketNumber: result.ticketNumber,
        accessToken: result.accessToken,
        accountLinked: Boolean(result.accountLinked),
        restored: false,
      };
      saveAssistantSession(session);
      return { session, created: true };
    })();
    assistantSessionCreateRequest.current = createRequest;
    try { return await createRequest; }
    finally { assistantSessionCreateRequest.current = null; }
  };

  const loadSessionConversation = async (session) => {
    const encoded = encodeURIComponent(session.ticketNumber);
    if (session.accountLinked && window.localStorage.getItem("accessToken")) {
      const response = await API.get(`/user/chatbot-support/history/${encoded}/conversation`);
      return response.data;
    }
    if (!session.accessToken) throw new Error("Sign in to view this saved chat.");
    const response = await fetch(apiUrl(`/user/chatbot-support/${encoded}/conversation`), {
      headers: { Accept: "application/json", Authorization: `SupportChat ${session.accessToken}` },
      credentials: "omit", cache: "no-store", signal: AbortSignal.timeout(10000),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) throw new Error(result?.msg || "Could not load this chat history.");
    return result;
  };

  const loadMyChatHistory = async () => {
    setShowSupportHistory(true);
    setSupportConversation(null);
    setAssistantHistoryError("");
    setSupportHistoryError("");
    setSupportHistoryLoading(true);
    try {
      const response = await API.get("/user/chatbot-support/history");
      setAccountSupportHistory(Array.isArray(response.data?.tickets) ? response.data.tickets : []);
    } catch (error) {
      setSupportHistoryError(error?.response?.data?.msg || "Could not load your chat history. Sign in again and retry.");
      setAccountSupportHistory([]);
    } finally {
      setSupportHistoryLoading(false);
    }
  };

  const openAccountChat = async (ticket) => {
    const session = { ticketNumber: ticket.ticketNumber, accountLinked: true, restored: true };
    setShowSupportHistory(false);
    setSupportThreadError("");
    setSupportHistoryError("");
    if (ticket.humanSupportRequested) {
      setSupportConversation(session);
      try { window.sessionStorage.setItem(SUPPORT_SESSION_KEY, JSON.stringify(session)); } catch { /* Account history remains available from the server. */ }
      setSupportThread([]);
      setSupportStatus(ticket.status || "OPEN");
      setSupportAssignedAgent(ticket.assignedAgent || null);
      saveAssistantSession(null);
      setMessages([welcome]);
    } else {
      try { window.sessionStorage.removeItem(SUPPORT_SESSION_KEY); } catch { /* Account history remains available from the server. */ }
      setSupportConversation(null);
      setSupportStatus(ticket.status || "OPEN");
      setMessages([welcome]);
      saveAssistantSession(session);
    }
  };

  useEffect(() => { setOpen(false); }, [location.pathname]);
  useEffect(() => {
    if (!open || showSupportHistory || supportConversation) return;
    const saved = readSupportConversation();
    if (saved) setSupportConversation(saved);
  }, [open, showSupportHistory, supportConversation]);
  useEffect(() => {
    if (!open) return undefined;
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.focus();
    const onKey = (event) => {
      if (event.key === "Escape") { event.preventDefault(); setOpen(false); }
      if (event.key !== "Tab") return;
      const items = [...panel.current.querySelectorAll("button:not(:disabled), textarea, select:not(:disabled), a[href]")];
      const first = items[0], last = items[items.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener("keydown", onKey);
    const viewport = window.visualViewport;
    const resize = () => {
      panel.current?.style.setProperty("--ef-ai-height", `${viewport?.height || window.innerHeight}px`);
      panel.current?.style.setProperty("--ef-ai-top", `${viewport?.offsetTop || 0}px`);
    };
    resize(); viewport?.addEventListener("resize", resize); viewport?.addEventListener("scroll", resize);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", onKey);
      viewport?.removeEventListener("resize", resize); viewport?.removeEventListener("scroll", resize);
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open]);
  useEffect(() => { if (open) end.current?.scrollIntoView({ block: "nearest" }); }, [messages, supportThread, open]);

  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    let loading = false;
    const refreshLiveAgents = async () => {
      if (loading) return;
      loading = true;
      try {
        const result = await fetchPublicJson("/user/chatbot-support/agents");
        if (!Array.isArray(result?.agents)) throw new Error("Live queue unavailable");
        if (!active) return;
        setLiveAgents(result.agents.filter((agent) => typeof agent?.id === "string" && typeof agent?.name === "string"));
        setAgentQueueState("ready");
      } catch {
        if (active) {
          setLiveAgents([]);
          setAgentQueueState("error");
        }
      } finally {
        loading = false;
      }
    };
    void refreshLiveAgents();
    const timer = window.setInterval(refreshLiveAgents, 15000);
    return () => { active = false; window.clearInterval(timer); };
  }, [open]);

  useEffect(() => {
    if (open || !voiceRecognition.current) return undefined;
    const recognition = voiceRecognition.current;
    voiceRecognition.current = null;
    try { recognition.abort(); } catch { /* The recognition session may already have ended. */ }
    setIsListening(false);
    setVoiceStatus("");
    return undefined;
  }, [open]);

  useEffect(() => () => {
    try { voiceRecognition.current?.abort(); } catch { /* The component is closing. */ }
    voiceRecognition.current = null;
  }, []);

  useEffect(() => {
    if (!open || !supportConversation) return undefined;
    let active = true;
    let loading = false;
    const refreshConversation = async () => {
      if (loading) return;
      loading = true;
      try {
        const conversation = await loadSessionConversation(supportConversation);
        if (!active) return;
        setSupportThread(Array.isArray(conversation.messages) ? conversation.messages : []);
        setSupportAssignedAgent(conversation.assignedAgent || null);
        setSupportStatus(conversation.status || "OPEN");
        setSupportThreadError("");
      } catch (error) {
        if (active) setSupportThreadError(error instanceof Error ? error.message : "Could not refresh support messages.");
      } finally {
        loading = false;
      }
    };
    refreshConversation();
    const timer = window.setInterval(refreshConversation, 15000);
    return () => { active = false; window.clearInterval(timer); };
  }, [open, supportConversation?.ticketNumber, supportConversation?.accessToken, supportConversation?.accountLinked]);

  useEffect(() => {
    if (!open || !assistantSession?.restored || supportConversation || showSupportHistory) return undefined;
    let active = true;
    const restore = async () => {
      try {
        const conversation = await loadSessionConversation(assistantSession);
        if (!active) return;
        setSupportStatus(conversation.status || "OPEN");
        setSupportAssignedAgent(conversation.assignedAgent || null);
        const restoredMessages = (conversation.messages || []).map((entry) => ({
          id: `restored-${++nextMessageId.current}`,
          role: entry.author === "USER" ? "user" : "assistant",
          text: entry.message,
        }));
        setMessages(restoredMessages.length ? restoredMessages : [welcome]);
        setAssistantHistoryError("");
      } catch (error) {
        if (active) setAssistantHistoryError(error instanceof Error ? error.message : "Could not restore this chat history.");
      }
    };
    void restore();
    return () => { active = false; };
  }, [open, assistantSession?.ticketNumber, assistantSession?.restored, supportConversation, showSupportHistory]);

  const updateMessage = (id, updates) => {
    setMessages((current) => current.map((message) => message.id === id ? { ...message, ...updates } : message));
  };

  const cancelVoiceTyping = () => {
    const recognition = voiceRecognition.current;
    voiceRecognition.current = null;
    if (recognition) {
      try { recognition.abort(); } catch { /* The recognition session may already have ended. */ }
    }
    setIsListening(false);
    setVoiceStatus("");
  };

  const toggleVoiceTyping = () => {
    if (!SpeechRecognition) {
      setVoiceStatus("Voice typing is not supported in this browser. You can type your question instead.");
      return;
    }
    if (voiceRecognition.current) {
      setVoiceStatus("Finishing voice input…");
      try { voiceRecognition.current.stop(); } catch { /* The recognition session may already have ended. */ }
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = voiceLanguage;
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      if (voiceRecognition.current !== recognition) return;
      const finalText = [];
      const interimText = [];
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const transcript = event.results[index][0]?.transcript?.trim();
        if (!transcript) continue;
        (event.results[index].isFinal ? finalText : interimText).push(transcript);
      }
      if (finalText.length) {
        const transcript = finalText.join(" ");
        setDraft((current) => `${current}${current && !/\s$/.test(current) ? " " : ""}${transcript}`.slice(0, 1000));
        setVoiceStatus("Voice text added. Review it before sending.");
      } else if (interimText.length) {
        setVoiceStatus(`Listening: ${interimText.join(" ")}`);
      }
    };
    recognition.onerror = (event) => {
      if (voiceRecognition.current !== recognition) return;
      voiceRecognition.current = null;
      setIsListening(false);
      const messagesByError = {
        "audio-capture": "No microphone was found. Check your microphone or type your question.",
        "not-allowed": "Microphone access was denied. Allow microphone access in your browser to use voice typing.",
        "service-not-allowed": "The browser speech service is unavailable. You can type your question instead.",
        "no-speech": "No speech was detected. Tap the microphone and try again.",
        network: "The browser speech service could not be reached. You can type your question instead.",
      };
      setVoiceStatus(messagesByError[event.error] || "Voice typing stopped. You can try again or type your question.");
    };
    recognition.onend = () => {
      if (voiceRecognition.current !== recognition) return;
      voiceRecognition.current = null;
      setIsListening(false);
      setVoiceStatus((current) =>
        current.startsWith("Listening") || current.startsWith("Finishing")
          ? "Voice typing stopped. Review the text before sending."
          : current,
      );
    };
    voiceRecognition.current = recognition;
    setVoiceStatus("Listening… Speak now.");
    setIsListening(true);
    try {
      recognition.start();
    } catch {
      voiceRecognition.current = null;
      setIsListening(false);
      setVoiceStatus("Voice typing could not start. Check microphone access or type your question.");
    }
  };

  const send = async (value) => {
    const text = value.trim().slice(0, 1000);
    if (!text || assistantTurnLock.current) return;
    if (assistantSession && ["CLOSED", "CANCELLED"].includes(String(supportStatus).toUpperCase())) return;
    cancelVoiceTyping();
    if (supportConversation) {
      await sendSupportReply(text);
      return;
    }
    assistantTurnLock.current = true;
    setAssistantSending(true);
    const userId = `message-${++nextMessageId.current}`;
    const answerId = `message-${++nextMessageId.current}`;
    setMessages((current) => [
      ...current,
      { id: userId, role: "user", text },
      { id: answerId, role: "assistant", text: "Checking approved public information…", loading: true },
    ]);
    setDraft("");
    let persistedSession = null;
    let canPersistAnswer = false;
    try {
      const savedTurn = await ensureAssistantSession(text);
      persistedSession = savedTurn.session;
      if (!savedTurn.created) await getSessionApiResult(savedTurn.session, "messages", { message: text });
      canPersistAnswer = true;
      setAssistantHistoryError("");
    } catch (error) {
      setAssistantHistoryError(error instanceof Error ? error.message : "This answer could not be added to chat history.");
    }
    try {
      const answer = await answerQuestion(text);
      updateMessage(answerId, { ...answer, loading: false });
      if (canPersistAnswer && persistedSession) {
        try {
          await getSessionApiResult(persistedSession, "assistant-message", { message: serializeAssistantAnswer(answer) });
          setAssistantHistoryError("");
        } catch (error) {
          setAssistantHistoryError(error instanceof Error ? error.message : "This answer could not be added to chat history.");
        }
      }
    } catch {
      const fallback = {
        text: "I couldn't retrieve a reliable eFruitMandi answer right now. Please try again, or ask a human representative for help.",
        source: { label: "eFruitMandi FAQs", path: "/faqs" },
      };
      updateMessage(answerId, { ...fallback, loading: false });
      if (canPersistAnswer && persistedSession) {
        try { await getSessionApiResult(persistedSession, "assistant-message", { message: serializeAssistantAnswer(fallback) }); }
        catch (error) { setAssistantHistoryError(error instanceof Error ? error.message : "This answer could not be added to chat history."); }
      }
    } finally {
      assistantTurnLock.current = false;
      setAssistantSending(false);
    }
  };

  const openSupportIntake = (message, agent = null) => {
    const selectedAgent = agent || liveAgents.find((entry) => entry.id === message?.assignedAgentId) || null;
    setSupportIntake({
      messageId: message?.id || "",
      agentId: selectedAgent?.id || message?.assignedAgentId || "",
      agentName: selectedAgent?.name || message?.assignedAgentName || "",
      name: "",
      email: "",
      phone: "",
      problem: String(message?.supportQuestion || "").slice(0, 1000),
      error: "",
    });
  };

  const requestHumanSupport = (agent = null) => {
    const id = `message-${++nextMessageId.current}`;
    const message = {
      id,
      role: "assistant",
      text: agent
        ? `To start a chat with ${agent.name}, please complete the contact and problem form below.`
        : "Please complete the contact and problem form below to start a chat with eFruitMandi support.",
      supportQuestion: "",
      handoff: true,
      assignedAgentId: agent?.id || "",
      assignedAgentName: agent?.name || "",
    };
    setMessages((current) => [...current, message]);
    openSupportIntake(message, agent);
  };

  const submitSupportQuestion = async (message, intake) => {
    if (!message?.id || !intake?.problem || message.supportState === "sent" || supportRequests.current.has(message.id)) return;
    supportRequests.current.add(message.id);
    setSupportIntakeSubmitting(true);
    updateMessage(message.id, { supportState: "sending" });
    const assignedAgent = liveAgents.find((agent) => agent.id === intake.agentId) || null;
    try {
      const body = { question: intake.problem, problem: intake.problem, name: intake.name, email: intake.email, phone: intake.phone, agentId: intake.agentId || "" };
      const existingSession = assistantSessionRef.current;
      let result;
      if (existingSession) {
        if (existingSession.accountLinked && window.localStorage.getItem("accessToken")) {
          const response = await API.post(`/user/chatbot-support/history/${encodeURIComponent(existingSession.ticketNumber)}/handoff`, body);
          result = response.data;
        } else {
          if (!existingSession.accessToken) throw new Error("Sign in to continue this saved chat.");
          const response = await fetch(apiUrl(`/user/chatbot-support/${encodeURIComponent(existingSession.ticketNumber)}/handoff`), {
            method: "POST",
            headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: `SupportChat ${existingSession.accessToken}` },
            credentials: "omit", cache: "no-store", body: JSON.stringify(body), signal: AbortSignal.timeout(10000),
          });
          result = await response.json().catch(() => null);
          if (!response.ok) throw new Error(result?.msg || "Support handoff unavailable");
        }
      } else {
        const headers = { Accept: "application/json", "Content-Type": "application/json" };
        const accessToken = window.localStorage.getItem("accessToken");
        if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
        const response = await fetch(apiUrl("/user/chatbot-support"), {
          method: "POST", headers, credentials: "omit", cache: "no-store", body: JSON.stringify(body), signal: AbortSignal.timeout(10000),
        });
        result = await response.json().catch(() => null);
        if (!response.ok) throw new Error(result?.msg || "Support intake unavailable");
      }
      if (!result?.ticketNumber) throw new Error(result?.msg || "Support intake unavailable");
      updateMessage(message.id, {
        supportState: "sent",
        ticketNumber: result.ticketNumber,
        assignedAgentName: intake.agentName || assignedAgent?.name || "",
      });
      setSupportIntake(null);
      setSupportAssignedAgent(assignedAgent ? {
        id: assignedAgent.id,
        name: assignedAgent.name,
        profileImage: assignedAgent.profileImage || "",
        isLive: true,
      } : null);
      if (typeof result.accessToken === "string" || existingSession?.accountLinked) {
        const credential = {
          ticketNumber: result.ticketNumber,
          ...(result.accessToken || existingSession?.accessToken ? { accessToken: result.accessToken || existingSession.accessToken } : {}),
          accountLinked: Boolean(result.accountLinked || existingSession?.accountLinked),
        };
        try { window.sessionStorage.setItem(SUPPORT_SESSION_KEY, JSON.stringify(credential)); } catch { /* Keep the active conversation in memory if storage is unavailable. */ }
        saveAssistantSession(null);
        setSupportConversation(credential);
        setSupportThread(Array.isArray(result.messages) ? result.messages : []);
        setSupportStatus(result.status || "OPEN");
        setSupportAssignedAgent(result.assignedAgent || (assignedAgent ? {
          id: assignedAgent.id, name: assignedAgent.name, profileImage: assignedAgent.profileImage || "", isLive: true,
        } : null));
        setSupportThreadError("");
      } else {
        updateMessage(message.id, { continuationUnavailable: true });
      }
    } catch (error) {
      const supportError = error instanceof Error ? error.message : "Support intake unavailable";
      updateMessage(message.id, {
        supportState: "error",
        supportError,
      });
      setSupportIntake((current) => current?.messageId === message.id ? { ...current, error: supportError } : current);
    } finally {
      supportRequests.current.delete(message.id);
      setSupportIntakeSubmitting(false);
    }
  };

  const handleSupportIntakeSubmit = async (event) => {
    event.preventDefault();
    if (!supportIntake || supportIntakeSubmitting) return;
    const email = String(supportIntake.email || "").trim().toLowerCase();
    const phone = String(supportIntake.phone || "").replace(/[\s().-]/g, "").trim();
    const problem = String(supportIntake.problem || "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
    const name = String(supportIntake.name || "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
    let error = "";
    if (name.length < 2 || name.length > 100) error = "Enter a name of 2 to 100 characters.";
    else if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) error = "Enter a valid email address.";
    else if (!/^\+?\d{8,15}$/.test(phone)) error = "Enter a phone number with 8 to 15 digits.";
    else if (problem.length < 5 || problem.length > 1000) error = "Describe your problem in 5 to 1000 characters.";
    if (error) {
      setSupportIntake({ ...supportIntake, name, email, phone, problem, error });
      return;
    }
    const message = messages.find((entry) => entry.id === supportIntake.messageId);
    if (!message) {
      setSupportIntake({ ...supportIntake, error: "Start a new support request and try again." });
      return;
    }
    setSupportIntake({ ...supportIntake, name, email, phone, problem, error: "" });
    await submitSupportQuestion(message, { ...supportIntake, name, email, phone, problem });
  };

  const sendSupportReply = async (value) => {
    const text = String(value || "").trim();
    if (!text || text.length > 1000 || supportSending || !supportConversation || ["CLOSED", "CANCELLED"].includes(supportStatus)) return;
    setSupportSending(true);
    setSupportThreadError("");
    try {
      const result = await getSessionApiResult(supportConversation, "messages", { message: text });
      if (!result?.success) throw new Error("Your message could not be sent. Please try again.");
      setSupportThread(Array.isArray(result.messages) ? result.messages : []);
      setSupportStatus(result.status || "OPEN");
      setDraft("");
    } catch (error) {
      setSupportThreadError(error instanceof Error ? error.message : "Your message could not be sent. Please try again.");
    } finally {
      setSupportSending(false);
    }
  };

  const phoneLink = business.phone.replace(/[^+\d]/g, "");
  const assignedAgentFromQueue = supportAssignedAgent
    ? liveAgents.find((agent) => agent.id === supportAssignedAgent.id)
    : null;
  const assignedSupportAgent = supportAssignedAgent ? {
    ...supportAssignedAgent,
    ...(assignedAgentFromQueue || {}),
    isLive: assignedAgentFromQueue
      ? true
      : agentQueueState === "error" || agentQueueState === "loading"
        ? Boolean(supportAssignedAgent.isLive)
        : false,
  } : null;
  const hasAccountToken = typeof window !== "undefined" && Boolean(window.localStorage.getItem("accessToken"));
  return <AssistantContext.Provider value={{ open, setOpen }}>{children}{createPortal(<div className="ef-ai">
    {open && <>
      <div className="ef-ai-backdrop" onClick={() => setOpen(false)} aria-hidden="true" />
      <section ref={panel} className="ef-ai-panel" role="dialog" aria-modal="true" aria-labelledby="ef-ai-title" tabIndex={-1}>
        <header className="ef-ai-header">
          <span className="ef-ai-header-mark"><AiMark /></span>
          <div className="ef-ai-heading"><h2 id="ef-ai-title">eFruitMandi Assistant</h2><p>Live representatives <span>eFruitMandi only</span></p></div>
          <button className="ef-ai-close" type="button" title="Close assistant (Esc)" aria-label="Close assistant" onClick={() => setOpen(false)}><CloseMark /></button>
        </header>
        {!supportConversation && !showSupportHistory && <section className="ef-ai-agent-queue" aria-label="Live eFruitMandi support representative queue">
          <div className="ef-ai-agent-queue-heading">
            <strong>LIVE REPRESENTATIVE QUEUE</strong>
            <span>{agentQueueState === "loading" ? "Checking…" : agentQueueState === "error" ? "Unavailable" : `${liveAgents.length} live`}</span>
          </div>
          {liveAgents.length > 0 ? <ol className="ef-ai-agent-list">
            {liveAgents.map((agent, index) => <li key={agent.id}>
              <span className="ef-ai-agent-position" aria-label={`Queue position ${agent.position || index + 1}`}>{agent.position || index + 1}</span>
              <span className="ef-ai-agent-avatar" aria-hidden="true">{agent.profileImage ? <img src={agent.profileImage} alt="" /> : String(agent.name || "S").split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</span>
              <span className="ef-ai-agent-details"><span className="ef-ai-agent-name">{agent.name}</span></span>
              <span className="ef-ai-agent-live"><i aria-hidden="true" />Live</span>
              <button className="ef-ai-agent-connect" type="button" onClick={() => requestHumanSupport(agent)} disabled={Boolean(supportConversation || supportIntake || supportIntakeSubmitting || assistantSending)}>Chat</button>
            </li>)}
          </ol> : <p className="ef-ai-agent-empty" role="status">{agentQueueState === "loading" ? "Checking for live representatives…" : agentQueueState === "error" ? "Live availability could not be loaded. You can still send a support request below." : "No representative is live right now. You can still send a support request below."}</p>}
        </section>}
        <div className="ef-ai-toolbar"><span>{showSupportHistory ? "My eFruitMandi chat history" : supportConversation ? `Human support · ${supportConversation.ticketNumber}` : assistantSession ? `eFruitMandi chat · ${assistantSession.ticketNumber}` : "eFruitMandi information · platform-only answers"}</span><div className="ef-ai-toolbar-actions">{hasAccountToken && <button type="button" onClick={loadMyChatHistory}>My chat history</button>}{showSupportHistory ? <button type="button" onClick={() => { setSupportConversation(readSupportConversation()); setShowSupportHistory(false); }}>Back to chat</button> : (!supportConversation || ["CLOSED", "CANCELLED"].includes(supportStatus)) && <button type="button" onClick={() => { cancelVoiceTyping(); try { window.sessionStorage.removeItem(SUPPORT_SESSION_KEY); } catch { /* A fresh conversation can still start in memory. */ } setSupportConversation(null); setMessages([welcome]); setDraft(""); setSupportIntake(null); setSupportStatus(""); setAssistantHistoryError(""); setShowSupportHistory(false); saveAssistantSession(null); }}>New chat</button>}</div></div>
        <div className="ef-ai-messages" role="log" aria-label="Conversation" aria-live="polite" aria-relevant="additions">
          {showSupportHistory ? <section className="ef-ai-history" aria-label="Saved chat history">
            {supportHistoryLoading ? <p role="status">Loading your chat history…</p> : supportHistoryError ? <p role="alert" className="ef-ai-support-thread-error">{supportHistoryError}</p> : !accountSupportHistory.length ? <p>No saved chats are linked to this account yet.</p> : accountSupportHistory.map((ticket) => <button type="button" className="ef-ai-history-item" key={ticket.ticketNumber} onClick={() => void openAccountChat(ticket)}>
              <span><strong>{ticket.subject || ticket.ticketNumber}</strong><small>{ticket.ticketNumber} · {String(ticket.status || "OPEN").replace(/_/g, " ")} · {ticket.humanSupportRequested ? "Human support" : "Assistant chat"}</small></span>
              <span>{ticket.lastMessage || "Open conversation"}</span>
            </button>)}
          </section> : !supportConversation && messages.map((message) => <div key={message.id} className={`ef-ai-message ef-ai-message--${message.role}`}>
            <span className="ef-ai-speaker">{message.role === "user" ? "You" : supportConversation && assignedSupportAgent?.name ? assignedSupportAgent.name : "eFruitMandi Assistant"}</span>
            <p>{message.text}</p>
            {message.steps?.length > 0 && <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm">
              {message.steps.map((step, index) => <li key={`${step.title}-${index}`} className="rounded-lg bg-gray-50 p-2">
                <span className="font-bold text-gray-900">{step.title}</span>
                <p className="mt-1 text-xs text-gray-700">{step.details}</p>
                <Link className="mt-1 inline-block text-xs font-bold text-green-800 underline" to={step.path}>{step.linkLabel}</Link>
              </li>)}
            </ol>}
            {message.items?.length > 0 && <ul className="mt-2 space-y-2">{message.items.map((item, index) => <li key={`${item.path}-${index}`} className="rounded-lg bg-gray-50 p-2 text-sm">
              <Link className="font-bold text-green-800 underline" to={item.path}>{item.title}</Link>
              {item.details && <p className="text-xs text-gray-600">{item.details}</p>}
            </li>)}</ul>}
            {message.source && <p className="text-xs"><span className="font-semibold">Source: </span><Link className="font-bold text-green-800 underline" to={message.source.path}>{message.source.label}</Link></p>}
            {(message.supportQuestion || message.handoff) && <div className="mt-2 text-xs">
              <button
                className="rounded-lg border border-green-700 px-3 py-2 font-bold text-green-800 disabled:opacity-60"
                type="button"
                disabled={assistantSending || message.supportState === "sending" || message.supportState === "sent" || Boolean(supportIntake || supportIntakeSubmitting)}
                onClick={() => openSupportIntake(message)}
              >{message.supportState === "sending" ? "Connecting…" : message.supportState === "sent" ? `Connected · ${message.ticketNumber}` : message.handoff ? "Start chat with eFruitMandi support" : "Send this question to support"}</button>
              {message.supportState === "error" && <p className="mt-1 text-red-700">{message.supportError || "The request could not be submitted."} You can retry or use the <Link className="font-bold underline" to="/contact-us">Contact page</Link>.</p>}
              {message.supportState === "sent" && <p className="mt-1">{message.handoff ? `${message.assignedAgentName ? `Your chat with ${message.assignedAgentName} is` : "Your question is"} in the eFruitMandi support inbox. Replies will appear here.` : "Your question was added to the support queue."}</p>}
              {message.continuationUnavailable && <p className="mt-1">Secure chat access was not returned. Use the <Link className="font-bold underline" to="/contact-us">Contact page</Link> to continue.</p>}
            </div>}
          </div>)}
          {assistantHistoryError && !showSupportHistory && <p className="ef-ai-support-thread-error" role="alert">{assistantHistoryError}</p>}
          {assistantSession && ["CLOSED", "CANCELLED"].includes(supportStatus) && <p className="ef-ai-support-thread-error" role="status">This saved conversation is closed. Start a new chat to continue.</p>}
          {supportIntake && <form className="ef-ai-support-intake" onSubmit={handleSupportIntakeSubmit} aria-label="Human support contact form">
            <div>
              <h3>Start a human support chat</h3>
              <p>{supportIntake.agentName ? `Requesting ${supportIntake.agentName}. ` : ""}Share your contact details and describe the problem before the chat starts.</p>
            </div>
            <label htmlFor="ef-ai-support-name">Name</label>
            <input id="ef-ai-support-name" name="name" type="text" autoComplete="name" maxLength={100} minLength={2} required value={supportIntake.name} onChange={(event) => setSupportIntake((current) => ({ ...current, name: event.target.value, error: "" }))} placeholder="Your name" />
            <label htmlFor="ef-ai-support-email">Email address</label>
            <input id="ef-ai-support-email" name="email" type="email" autoComplete="email" maxLength={254} required value={supportIntake.email} onChange={(event) => setSupportIntake((current) => ({ ...current, email: event.target.value, error: "" }))} placeholder="you@example.com" />
            <label htmlFor="ef-ai-support-phone">Phone number</label>
            <input id="ef-ai-support-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={24} required value={supportIntake.phone} onChange={(event) => setSupportIntake((current) => ({ ...current, phone: event.target.value, error: "" }))} placeholder="+91 98765 43210" />
            <label htmlFor="ef-ai-support-problem">Problem statement</label>
            <textarea id="ef-ai-support-problem" name="problem" rows={4} maxLength={1000} minLength={5} required value={supportIntake.problem} onChange={(event) => setSupportIntake((current) => ({ ...current, problem: event.target.value, error: "" }))} placeholder="Tell us what you need help with" />
            {supportIntake.error && <p className="ef-ai-support-intake-error" role="alert">{supportIntake.error}</p>}
            <p className="ef-ai-support-intake-consent">By starting the chat, you agree to share these details with eFruitMandi support so the team can respond.</p>
            <div className="ef-ai-support-intake-actions">
              <button type="button" onClick={() => setSupportIntake(null)} disabled={supportIntakeSubmitting}>Cancel</button>
              <button type="submit" disabled={supportIntakeSubmitting}>{supportIntakeSubmitting ? "Starting…" : "Start chat"}</button>
            </div>
          </form>}
          {supportConversation && <>
            <div className="ef-ai-support-mode" role="status">
              <strong>Human support chat · {supportStatus.replace(/_/g, " ") || "Connecting"}</strong>
              <span>Messages refresh about every 15 seconds. Contact options: <a href={`tel:${phoneLink}`}>{business.phone}</a> · <a href={`mailto:${business.email}`}>{business.email}</a></span>
              {assignedSupportAgent ? <div className="ef-ai-support-agent">
                <span className="ef-ai-support-agent-avatar">{assignedSupportAgent.profileImage ? <img src={assignedSupportAgent.profileImage} alt="" /> : String(assignedSupportAgent.name || "S").split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</span>
                <span className="ef-ai-support-agent-name">{assignedSupportAgent.name}</span>
                <span className={`ef-ai-support-agent-status${assignedSupportAgent.isLive ? " is-live" : ""}`}><i aria-hidden="true" />{assignedSupportAgent.isLive ? "Live" : "Offline"}</span>
              </div> : liveAgents.length > 0 ? <div className="ef-ai-support-live-list" aria-label="Live representatives">
                <strong>Live now</strong>
                {liveAgents.map((agent) => <span className="ef-ai-support-live-agent" key={agent.id}>
                  <span className="ef-ai-support-agent-avatar">{agent.profileImage ? <img src={agent.profileImage} alt="" /> : String(agent.name || "S").split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</span>
                  <span>{agent.name}</span>
                  <span className="ef-ai-support-agent-status is-live"><i aria-hidden="true" />Live</span>
                </span>)}
              </div> : <strong className="ef-ai-support-waiting">Waiting for a representative</strong>}
            </div>
            {supportThreadError && <p className="ef-ai-support-thread-error" role="alert">{supportThreadError}</p>}
            {!supportThread.length && !supportThreadError && <p className="ef-ai-support-thread-loading">Loading support messages…</p>}
            {supportThread.map((entry, index) => <article key={`${entry.createdAt || "message"}-${index}`} className={`ef-ai-message ef-ai-message--${entry.author === "USER" ? "user" : "assistant"}`}>
              <span className="ef-ai-speaker">{entry.author === "SUPPORT" ? entry.authorName || "eFruitMandi Support" : entry.author === "ASSISTANT" ? "eFruitMandi Assistant" : "You"}</span>
              <p>{entry.message}</p>
              <time className="ef-ai-support-time">{formatDateTime(entry.createdAt)}</time>
            </article>)}
            {["CLOSED", "CANCELLED"].includes(supportStatus) && <p className="ef-ai-support-thread-error">This conversation is closed. Contact support using the details above.</p>}
          </>}
          <div ref={end} />
        </div>
        {!supportConversation && !showSupportHistory && <div className="ef-ai-suggestions" aria-label="Suggested topics">
          {prompts.map((prompt) => <button key={prompt} type="button" onClick={() => send(prompt)} disabled={assistantSending}>{prompt}</button>)}
          {!supportConversation && !supportIntake && <button type="button" onClick={requestHumanSupport} disabled={assistantSending}>Chat with a human</button>}
        </div>}
        {showSupportHistory ? null : <form className="ef-ai-composer" onSubmit={(event) => { event.preventDefault(); send(draft); }}>
          <label className="ef-ai-sr" htmlFor="ef-ai-input">{supportConversation ? "Message human support" : "Message the assistant"}</label>
          <textarea id="ef-ai-input" rows="2" maxLength={1000} disabled={assistantSending || Boolean(supportConversation && (["CLOSED", "CANCELLED"].includes(supportStatus) || supportSending)) || Boolean(assistantSession && ["CLOSED", "CANCELLED"].includes(supportStatus))} placeholder={supportConversation ? "Message eFruitMandi support…" : "Ask me about eFruitMandi…"} value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); send(draft); } }} />
          {SpeechRecognition && <select
            className="ef-ai-voice-language"
            aria-label="Voice typing language"
            title="Choose voice typing language"
            value={voiceLanguage}
            disabled={isListening}
            onChange={(event) => setVoiceLanguage(event.target.value)}
          >
            <option value="en-IN">English</option>
            <option value="hi-IN">हिन्दी</option>
          </select>}
          <button
            className={`ef-ai-mic${isListening ? " ef-ai-mic--listening" : ""}`}
            type="button"
            disabled={!SpeechRecognition}
            aria-label={SpeechRecognition ? (isListening ? "Stop voice typing" : "Start voice typing") : "Voice typing is not supported in this browser"}
            aria-pressed={isListening}
            title={SpeechRecognition ? (isListening ? "Stop voice typing" : "Start voice typing") : "Voice typing is not supported in this browser"}
            onClick={toggleVoiceTyping}
          ><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8" /></svg></button>
          <button type="submit" disabled={assistantSending || !draft.trim() || Boolean(supportConversation && (supportSending || ["CLOSED", "CANCELLED"].includes(supportStatus))) || Boolean(assistantSession && ["CLOSED", "CANCELLED"].includes(supportStatus))} aria-label={supportConversation ? "Send support message" : "Send message"}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m5 12 7-7 7 7M12 5v14" /></svg></button>
        </form>}
        {voiceStatus
          ? <p className="ef-ai-voice-status" role="status" aria-live="polite">{voiceStatus}</p>
          : !SpeechRecognition && <p className="ef-ai-voice-status" role="status">Voice typing is not supported in this browser. Type your question instead.</p>}
        <p className="ef-ai-note">{supportConversation ? "Your messages go to the eFruitMandi support conversation. Voice recognition is handled by your browser and may use its speech service; review the text before sending." : "Answers stay within eFruitMandi information. Ask for a human representative if you need more help. Avoid sharing personal or KYC details. Voice recognition is handled by your browser and may use its speech service; review the text before sending."}</p>
      </section>
    </>}
  </div>, document.body)}</AssistantContext.Provider>;
}

function CloseMark() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>; }

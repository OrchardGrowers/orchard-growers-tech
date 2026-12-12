import { createContext, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router-dom";
import { API_BASE_URL } from "../services/api";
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
const AssistantContext = createContext(null);

function readSupportConversation() {
  if (typeof window === "undefined") return null;
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(SUPPORT_SESSION_KEY) || "null");
    return typeof saved?.ticketNumber === "string" && typeof saved?.accessToken === "string" ? saved : null;
  } catch {
    return null;
  }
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
      text: "I can send a request to chat with an eFruitMandi support representative. Staff availability is not tracked, so a reply may not be immediate; messages will appear here when staff respond.",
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
  const [supportConversation, setSupportConversation] = useState(readSupportConversation);
  const [supportThread, setSupportThread] = useState([]);
  const [supportStatus, setSupportStatus] = useState("");
  const [supportThreadError, setSupportThreadError] = useState("");
  const [supportDraft, setSupportDraft] = useState("");
  const [supportSending, setSupportSending] = useState(false);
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
  const voiceRecognition = useRef(null);
  const location = useLocation();
  const SpeechRecognition = typeof window === "undefined"
    ? null
    : window.SpeechRecognition || window.webkitSpeechRecognition;

  useEffect(() => { setOpen(false); }, [location.pathname]);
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
        const response = await fetch(apiUrl(`/user/chatbot-support/${encodeURIComponent(supportConversation.ticketNumber)}/conversation`), {
          headers: { Accept: "application/json", Authorization: `SupportChat ${supportConversation.accessToken}` },
          credentials: "omit",
          cache: "no-store",
          signal: AbortSignal.timeout(10000),
        });
        if (!response.ok) throw new Error(response.status === 404 ? "This support conversation is unavailable or its access has expired." : "Could not refresh support messages.");
        const conversation = await response.json();
        if (!active) return;
        setSupportThread(Array.isArray(conversation.messages) ? conversation.messages : []);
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
  }, [open, supportConversation?.ticketNumber, supportConversation?.accessToken]);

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
    if (!text) return;
    cancelVoiceTyping();
    const userId = `message-${++nextMessageId.current}`;
    const answerId = `message-${++nextMessageId.current}`;
    setMessages((current) => [
      ...current,
      { id: userId, role: "user", text },
      { id: answerId, role: "assistant", text: "Checking approved public information…", loading: true },
    ]);
    setDraft("");
    const answer = await answerQuestion(text);
    updateMessage(answerId, { ...answer, loading: false });
  };

  const requestHumanSupport = () => {
    const id = `message-${++nextMessageId.current}`;
    setMessages((current) => [...current, {
      id,
      role: "assistant",
      text: "I can send a request to chat with an eFruitMandi support representative. Staff availability is not tracked, so a reply may not be immediate; messages will appear here when staff respond.",
      supportQuestion: "The user requested a chat with a human eFruitMandi support representative.",
      handoff: true,
    }]);
  };

  const submitSupportQuestion = async (message) => {
    if (!message?.supportQuestion || message.supportState === "sent" || supportRequests.current.has(message.id)) return;
    supportRequests.current.add(message.id);
    updateMessage(message.id, { supportState: "sending" });
    try {
      const response = await fetch(apiUrl("/user/chatbot-support"), {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        credentials: "omit",
        cache: "no-store",
        body: JSON.stringify({ question: message.supportQuestion }),
        signal: AbortSignal.timeout(10000),
      });
      const result = response.ok ? await response.json() : null;
      if (!response.ok || !result?.ticketNumber) throw new Error("Support intake unavailable");
      updateMessage(message.id, { supportState: "sent", ticketNumber: result.ticketNumber });
      if (typeof result.accessToken === "string") {
        const credential = { ticketNumber: result.ticketNumber, accessToken: result.accessToken };
        try { window.sessionStorage.setItem(SUPPORT_SESSION_KEY, JSON.stringify(credential)); } catch { /* Keep the active conversation in memory if storage is unavailable. */ }
        setSupportConversation(credential);
        setSupportThread([]);
        setSupportStatus("OPEN");
        setSupportThreadError("");
      } else {
        updateMessage(message.id, { continuationUnavailable: true });
      }
    } catch {
      updateMessage(message.id, { supportState: "error" });
    } finally {
      supportRequests.current.delete(message.id);
    }
  };

  const sendSupportReply = async (event) => {
    event.preventDefault();
    const text = supportDraft.trim();
    if (!text || text.length > 1000 || supportSending || !supportConversation || supportStatus === "CANCELLED") return;
    setSupportSending(true);
    setSupportThreadError("");
    try {
      const response = await fetch(apiUrl(`/user/chatbot-support/${encodeURIComponent(supportConversation.ticketNumber)}/messages`), {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `SupportChat ${supportConversation.accessToken}`,
        },
        credentials: "omit",
        cache: "no-store",
        body: JSON.stringify({ message: text }),
        signal: AbortSignal.timeout(10000),
      });
      const result = response.ok ? await response.json() : null;
      if (!response.ok || !result?.success) throw new Error(response.status === 409 ? "This conversation is closed. Contact support to continue." : "Your message could not be sent. Please try again.");
      setSupportThread(Array.isArray(result.messages) ? result.messages : []);
      setSupportStatus(result.status || "OPEN");
      setSupportDraft("");
    } catch (error) {
      setSupportThreadError(error instanceof Error ? error.message : "Your message could not be sent. Please try again.");
    } finally {
      setSupportSending(false);
    }
  };

  const phoneLink = business.phone.replace(/[^+\d]/g, "");
  return <AssistantContext.Provider value={{ open, setOpen }}>{children}{createPortal(<div className="ef-ai">
    {open && <>
      <div className="ef-ai-backdrop" onClick={() => setOpen(false)} aria-hidden="true" />
      <section ref={panel} className="ef-ai-panel" role="dialog" aria-modal="true" aria-labelledby="ef-ai-title" tabIndex={-1}>
        <header className="ef-ai-header">
          <span className="ef-ai-header-mark"><AiMark /></span>
          <div className="ef-ai-heading"><h2 id="ef-ai-title">eFruitMandi Assistant</h2><p>Platform help <span>eFruitMandi only</span></p></div>
          <button className="ef-ai-close" type="button" title="Close assistant (Esc)" aria-label="Close assistant" onClick={() => setOpen(false)}><CloseMark /></button>
        </header>
        <div className="ef-ai-toolbar"><span>eFruitMandi information · platform-only answers</span><button type="button" onClick={() => { cancelVoiceTyping(); setMessages([welcome]); setDraft(""); }}>New chat</button></div>
        <div className="ef-ai-messages" role="log" aria-label="Conversation" aria-live="polite" aria-relevant="additions">
          {messages.map((message) => <div key={message.id} className={`ef-ai-message ef-ai-message--${message.role}`}>
            <span className="ef-ai-speaker">{message.role === "user" ? "You" : "Assistant"}</span>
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
            {message.supportQuestion && <div className="mt-2 text-xs">
              <button
                className="rounded-lg border border-green-700 px-3 py-2 font-bold text-green-800 disabled:opacity-60"
                type="button"
                disabled={message.supportState === "sending" || message.supportState === "sent"}
                onClick={() => submitSupportQuestion(message)}
              >{message.supportState === "sending" ? "Sending…" : message.supportState === "sent" ? `Sent · ${message.ticketNumber}` : message.handoff ? "Start chat with eFruitMandi support" : "Send this question to support"}</button>
              {message.supportState === "error" && <p className="mt-1 text-red-700">The request could not be submitted. You can retry or use the <Link className="font-bold underline" to="/contact-us">Contact page</Link>.</p>}
              {message.supportState === "sent" && <p className="mt-1">{message.handoff ? "Your chat request is in the eFruitMandi support inbox. Staff replies will appear here." : "Your question was added to the support queue."}</p>}
              {message.continuationUnavailable && <p className="mt-1">Secure chat access was not returned. Use the <Link className="font-bold underline" to="/contact-us">Contact page</Link> to continue.</p>}
            </div>}
          </div>)}
          {supportConversation && <section className="mt-4 rounded-xl border border-green-200 bg-white p-3" aria-label="Support conversation">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-gray-900">Support conversation · {supportConversation.ticketNumber}</h3>
              {supportStatus && <span className="rounded-full bg-green-50 px-2 py-1 text-xs font-bold text-green-800">{supportStatus.replace(/_/g, " ")}</span>}
            </div>
            <p className="mt-1 text-xs text-gray-600">Conversation access stays in this browser tab. Staff availability is not shown; messages refresh about every 15 seconds while this assistant is open.</p>
            <p className="mt-1 text-xs text-gray-600">Other support options: <a className="font-bold text-green-800 underline" href={`tel:${phoneLink}`}>{business.phone}</a> · <a className="font-bold text-green-800 underline" href={`mailto:${business.email}`}>{business.email}</a></p>
            {supportThreadError && <p className="mt-2 text-xs text-red-700">{supportThreadError}</p>}
            <div className="mt-3 max-h-56 space-y-2 overflow-y-auto" aria-live="polite">
              {!supportThread.length && !supportThreadError && <p className="text-xs text-gray-500">Loading conversation…</p>}
              {supportThread.map((entry, index) => <article key={`${entry.createdAt || "message"}-${index}`} className={`rounded-lg p-2 text-sm ${entry.author === "SUPPORT" ? "bg-green-50" : "bg-gray-50"}`}>
                <div className="flex justify-between gap-2 text-[11px] font-bold text-gray-600"><span>{entry.author === "SUPPORT" ? "Support team" : "You"}</span><time>{formatDateTime(entry.createdAt)}</time></div>
                <p className="mt-1 whitespace-pre-wrap">{entry.message}</p>
              </article>)}
            </div>
            {supportStatus === "CANCELLED" ? <p className="mt-3 text-xs text-gray-600">This conversation was cancelled. Contact support using the details above.</p> : <form className="mt-3 flex items-end gap-2" onSubmit={sendSupportReply}>
              <label className="ef-ai-sr" htmlFor="ef-ai-support-reply">Reply to support</label>
              <textarea id="ef-ai-support-reply" rows={2} maxLength={1000} className="min-h-10 min-w-0 flex-1 resize-y rounded-lg border border-gray-300 p-2 text-sm" value={supportDraft} onChange={(event) => setSupportDraft(event.target.value)} placeholder="Write a follow-up message" />
              <button type="submit" disabled={!supportDraft.trim() || supportSending} className="rounded-lg bg-green-800 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">{supportSending ? "Sending…" : "Reply"}</button>
            </form>}
          </section>}
          <div ref={end} />
        </div>
        <div className="ef-ai-suggestions" aria-label="Suggested topics">
          {prompts.map((prompt) => <button key={prompt} type="button" onClick={() => send(prompt)}>{prompt}</button>)}
          {!supportConversation && <button type="button" onClick={requestHumanSupport}>Chat with a human</button>}
        </div>
        <form className="ef-ai-composer" onSubmit={(event) => { event.preventDefault(); send(draft); }}>
          <label className="ef-ai-sr" htmlFor="ef-ai-input">Message the assistant</label>
          <textarea id="ef-ai-input" rows="2" maxLength={1000} placeholder="Ask me about eFruitMandi…" value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); send(draft); } }} />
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
          <button type="submit" disabled={!draft.trim()} aria-label="Send message"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m5 12 7-7 7 7M12 5v14" /></svg></button>
        </form>
        {voiceStatus
          ? <p className="ef-ai-voice-status" role="status" aria-live="polite">{voiceStatus}</p>
          : !SpeechRecognition && <p className="ef-ai-voice-status" role="status">Voice typing is not supported in this browser. Type your question instead.</p>}
        <p className="ef-ai-note">Answers stay within eFruitMandi information. Ask for a human representative if you need more help. Avoid sharing personal or KYC details. Voice recognition is handled by your browser and may use its speech service; review the text before sending.</p>
      </section>
    </>}
  </div>, document.body)}</AssistantContext.Provider>;
}

function CloseMark() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>; }

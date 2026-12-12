import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import ErpSupportTicket from "../models/ErpSupportTicket.js";

const CHAT_TICKET_PATTERN = /^EFM-CHAT-[A-F0-9]{16}$/;
const ACCESS_TOKEN_PATTERN = /^[A-F0-9]{64}$/i;
const TICKET_STATUSES = new Set([
  "OPEN", "IN_PROGRESS", "WAITING_ON_USER", "RESOLVED", "CLOSED", "CANCELLED",
]);

const hashAccessToken = (token) => createHash("sha256").update(token).digest("hex");

const cleanMessage = (value) =>
  typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim() : "";

const formatMessages = (messages = []) => messages
  .filter((message) => !message.isInternal)
  .map((message) => ({
    author: message.authorAdmin ? "SUPPORT" : "USER",
    message: message.message,
    createdAt: message.createdAt,
  }));

const findChatTicket = (ticketNumber) => {
  const normalized = String(ticketNumber || "").trim().toUpperCase();
  return CHAT_TICKET_PATTERN.test(normalized)
    ? ErpSupportTicket.findOne({ ticketNumber: normalized, platform: "efruitmandi" })
    : null;
};

const hasValidChatCapability = (ticket, token) => {
  if (!ACCESS_TOKEN_PATTERN.test(String(token || ""))) return false;
  if (!ACCESS_TOKEN_PATTERN.test(String(ticket.chatAccessTokenHash || ""))) return false;
  const tokenHash = Buffer.from(hashAccessToken(token), "hex");
  const storedHash = Buffer.from(ticket.chatAccessTokenHash, "hex");
  return tokenHash.length === storedHash.length && timingSafeEqual(tokenHash, storedHash);
};

const getUserChatCapability = (req) => {
  const authorization = String(req.get("authorization") || "");
  return authorization.startsWith("SupportChat ") ? authorization.slice("SupportChat ".length).trim() : "";
};

const loadUserChatTicket = async (req, res) => {
  const query = findChatTicket(req.params.ticketNumber);
  if (!query) {
    res.status(404).json({ msg: "Support conversation not found." });
    return null;
  }

  const ticket = await query.select("+chatAccessTokenHash +chatAccessTokenExpiresAt");
  const token = getUserChatCapability(req);
  const expiry = ticket?.chatAccessTokenExpiresAt?.getTime?.() || 0;
  if (!ticket || !hasValidChatCapability(ticket, token) || expiry <= Date.now()) {
    res.status(404).json({ msg: "Support conversation not found." });
    return null;
  }
  return ticket;
};

const loadAdminChatTicket = async (req, res) => {
  const query = findChatTicket(req.params.ticketNumber);
  const ticket = query ? await query : null;
  if (!ticket) {
    res.status(404).json({ msg: "Support conversation not found." });
    return null;
  }
  return ticket;
};

const conversationPayload = (ticket) => ({
  success: true,
  ticketNumber: ticket.ticketNumber,
  subject: ticket.subject,
  status: ticket.status,
  priority: ticket.priority,
  updatedAt: ticket.updatedAt,
  messages: formatMessages(ticket.messages),
});

export const createChatbotSupportTicket = async (req, res) => {
  res.set("Cache-Control", "no-store, private");
  const rawQuestion = req.body?.question;
  if (typeof rawQuestion !== "string") {
    return res.status(400).json({ msg: "A support question is required." });
  }

  const question = rawQuestion.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  if (!question || question.length > 1000) {
    return res.status(400).json({ msg: "Enter a question of 1 to 1000 characters." });
  }

  try {
    const accessToken = randomBytes(32).toString("hex").toUpperCase();
    const ticket = await ErpSupportTicket.create({
      platform: "efruitmandi",
      ticketNumber: `EFM-CHAT-${randomBytes(8).toString("hex").toUpperCase()}`,
      type: "TICKET",
      subject: `eFruitMandi support chat: ${question.slice(0, 160)}`,
      status: "OPEN",
      priority: "LOW",
      chatAccessTokenHash: hashAccessToken(accessToken),
      chatAccessTokenExpiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
      messages: [{ message: question, isInternal: false }],
    });
    return res.status(201).json({ success: true, ticketNumber: ticket.ticketNumber, accessToken });
  } catch {
    return res.status(500).json({ msg: "Unable to submit the support question." });
  }
};

export const getUserChatbotConversation = async (req, res) => {
  res.set("Cache-Control", "no-store, private");
  const ticket = await loadUserChatTicket(req, res);
  if (!ticket) return;
  return res.json(conversationPayload(ticket));
};

export const addUserChatbotMessage = async (req, res) => {
  res.set("Cache-Control", "no-store, private");
  const ticket = await loadUserChatTicket(req, res);
  if (!ticket) return;
  const message = cleanMessage(req.body?.message);
  if (!message || message.length > 1000) {
    return res.status(400).json({ msg: "Enter a message of 1 to 1000 characters." });
  }
  if (ticket.status === "CANCELLED") {
    return res.status(409).json({ msg: "This support conversation is closed." });
  }

  const updated = await ErpSupportTicket.findOneAndUpdate(
    { _id: ticket._id, platform: "efruitmandi", status: ticket.status },
    {
      $push: { messages: { message, isInternal: false } },
      $set: { status: "OPEN", resolvedAt: null, closedAt: null },
    },
    { new: true, runValidators: true }
  );
  if (!updated) return res.status(409).json({ msg: "The conversation changed. Refresh and try again." });
  return res.status(201).json(conversationPayload(updated));
};

export const getAdminChatbotConversation = async (req, res) => {
  res.set("Cache-Control", "no-store, private");
  const ticket = await loadAdminChatTicket(req, res);
  if (!ticket) return;
  return res.json(conversationPayload(ticket));
};

export const addAdminChatbotReply = async (req, res) => {
  res.set("Cache-Control", "no-store, private");
  const ticket = await loadAdminChatTicket(req, res);
  if (!ticket) return;
  const message = cleanMessage(req.body?.message);
  if (!message || message.length > 2000) {
    return res.status(400).json({ msg: "Enter a reply of 1 to 2000 characters." });
  }
  if (["RESOLVED", "CLOSED", "CANCELLED"].includes(ticket.status)) {
    return res.status(409).json({ msg: "Reopen the ticket before replying." });
  }

  ticket.messages.push({
    authorAdmin: req.admin?._id || req.user?.id,
    message,
    isInternal: false,
  });
  await ticket.save();
  return res.status(201).json(conversationPayload(ticket));
};

export const updateAdminChatbotTicketStatus = async (req, res) => {
  res.set("Cache-Control", "no-store, private");
  const ticket = await loadAdminChatTicket(req, res);
  if (!ticket) return;
  const status = String(req.body?.status || "").trim().toUpperCase();
  if (!TICKET_STATUSES.has(status)) {
    return res.status(400).json({ msg: "Choose a valid support-ticket status." });
  }

  const now = new Date();
  ticket.status = status;
  ticket.resolvedAt = status === "RESOLVED" ? now : null;
  ticket.closedAt = ["CLOSED", "CANCELLED"].includes(status) ? now : null;
  await ticket.save();
  return res.json(conversationPayload(ticket));
};

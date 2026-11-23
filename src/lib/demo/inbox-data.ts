// Demo inbox fixtures — VISUAL PREVIEW DATA ONLY (change request: inbox design
// polish). Every surface rendering this data must show the DEMO label. Nothing
// here touches a real platform or the database; the inbox backend is Phase 2.

import type { DemoPlatform } from "./types";

export interface DemoMessage {
  id: string;
  from: "customer" | "agent";
  body: string;
  time: string;
}

export interface DemoSuggestion {
  label: "Professional" | "Friendly" | "Short";
  body: string;
}

export interface DemoConversation {
  id: string;
  platform: DemoPlatform;
  name: string;
  handle: string;
  urgency: "urgent" | "needs-reply" | "resolved";
  sentiment: "positive" | "neutral" | "negative";
  unread: number;
  lastMessage: string;
  time: string;
  language: "en" | "om" | "am";
  messages: DemoMessage[];
  suggestions: DemoSuggestion[];
}

export const DEMO_CONVERSATIONS: DemoConversation[] = [
  {
    id: "c1",
    platform: "INSTAGRAM",
    name: "Liya Bekele",
    handle: "@liya.style",
    urgency: "urgent",
    sentiment: "negative",
    unread: 2,
    lastMessage: "My order #4521 was supposed to arrive Tuesday — still nothing!",
    time: "2m",
    language: "en",
    messages: [
      { id: "c1-m1", from: "customer", body: "Hi! I ordered the linen dress last week.", time: "Mon 09:12" },
      { id: "c1-m2", from: "agent", body: "Thanks Liya! Your order shipped Monday and arrives within 3–5 days.", time: "Mon 09:40" },
      { id: "c1-m3", from: "customer", body: "My order #4521 was supposed to arrive Tuesday — still nothing!", time: "10:02" },
      { id: "c1-m4", from: "customer", body: "Can you check the tracking? I need it for an event Friday.", time: "10:03" },
    ],
    suggestions: [
      {
        label: "Professional",
        body: "I'm sorry about the delay, Liya. I've traced order #4521 — it is currently in transit and scheduled for delivery tomorrow. I've also flagged your Friday event to our courier contact so it is prioritized. I'll message you the moment it's delivered.",
      },
      {
        label: "Friendly",
        body: "So sorry Liya! Good news — #4521 lands tomorrow, and I've asked the courier to prioritize it before your Friday event. I'll ping you as soon as it arrives!",
      },
      { label: "Short", body: "So sorry for the delay! #4521 arrives tomorrow — flagged as priority for your Friday event. I'll confirm on delivery." },
    ],
  },
  {
    id: "c2",
    platform: "WHATSAPP",
    name: "Abebe Tadesse",
    handle: "+251 91 ••• 4521",
    urgency: "needs-reply",
    sentiment: "neutral",
    unread: 1,
    lastMessage: "Do you deliver to Adama, and what's the delivery fee?",
    time: "18m",
    language: "am",
    messages: [
      { id: "c2-m1", from: "customer", body: "ሰላም! ወደ አዳማ እንደሚላክ እና የላክን ክፍያ ምን ያህል እንደሆነ ማወቅ እፈልጋለሁ።", time: "17:44" },
    ],
    suggestions: [
      {
        label: "Professional",
        body: "Hello Abebe, yes — we deliver to Adama. Delivery is 150 birr and takes 1–2 business days. Orders above 2,000 birr ship free. Would you like me to start an order for you?",
      },
      {
        label: "Friendly",
        body: "ሰላም አበበ! አዎ፣ ወደ አዳማ እናላካለን — 150 ብር ነው፣ በ1–2 ቀናት ይደርሳል። ከ2,000 ብር በላይ ትዕዛዝ ነጻ ነው! እንድጀምርልዎ ይፈልጋሉ?",
      },
      { label: "Short", body: "Yes — Adama delivery is 150 birr, 1–2 days. Free over 2,000 birr." },
    ],
  },
  {
    id: "c3",
    platform: "TELEGRAM",
    name: "Hanna Girma",
    handle: "@hanna_g",
    urgency: "needs-reply",
    sentiment: "positive",
    unread: 1,
    lastMessage: "The beta invite worked perfectly — thank you!",
    time: "1h",
    language: "en",
    messages: [
      { id: "c3-m1", from: "customer", body: "Just tried the beta invite link.", time: "16:20" },
      { id: "c3-m2", from: "customer", body: "The beta invite worked perfectly — thank you!", time: "16:22" },
    ],
    suggestions: [
      {
        label: "Professional",
        body: "That's great to hear, Hanna! If you run into anything unexpected during the beta, reply here and our team will pick it up right away. Your feedback shapes the launch.",
      },
      { label: "Friendly", body: "Amazing, Hanna! If anything feels off in the beta, just drop it here — we read every message. Enjoy!" },
      { label: "Short", body: "Great to hear! Ping us anytime with beta feedback." },
    ],
  },
  {
    id: "c4",
    platform: "FACEBOOK",
    name: "Kalkidan Alemu",
    handle: "Kalkidan A. · Page post",
    urgency: "urgent",
    sentiment: "negative",
    unread: 0,
    lastMessage: "The payment page shows an error every time I click checkout.",
    time: "3h",
    language: "en",
    messages: [
      { id: "c4-m1", from: "customer", body: "Is the weekend sale link working?", time: "13:05" },
      { id: "c4-m2", from: "customer", body: "The payment page shows an error every time I click checkout.", time: "13:41" },
      { id: "c4-m3", from: "agent", body: "Thanks for flagging — our team is investigating the checkout error now.", time: "14:02" },
    ],
    suggestions: [
      {
        label: "Professional",
        body: "Thank you for your patience, Kalkidan. Our engineers have identified the checkout error and a fix is being deployed. Could you try again in about 30 minutes? If the error persists, send us your order number and we'll complete it manually.",
      },
      { label: "Friendly", body: "Thanks for the heads-up, Kalkidan! A fix is rolling out now — please retry in ~30 minutes. If it still fails, we'll finish your order manually, promise!" },
      { label: "Short", body: "Fix is deploying — retry in ~30 min or send your order number for manual checkout." },
    ],
  },
  {
    id: "c5",
    platform: "GMAIL",
    name: "Daniel Mekonnen",
    handle: "daniel.m@example.com",
    urgency: "needs-reply",
    sentiment: "neutral",
    unread: 0,
    lastMessage: "Could you send a VAT invoice for order #4488?",
    time: "Yesterday",
    language: "en",
    messages: [
      { id: "c5-m1", from: "customer", body: "Hello, order #4488 arrived — thank you.", time: "Yest 11:15" },
      { id: "c5-m2", from: "customer", body: "Could you send a VAT invoice for order #4488?", time: "Yest 11:16" },
    ],
    suggestions: [
      {
        label: "Professional",
        body: "Hello Daniel, thank you for your order. I've issued the VAT invoice for #4488 — it is attached to this thread as a PDF and is also available under Account > Documents. Let us know if any detail needs correcting.",
      },
      { label: "Friendly", body: "Hi Daniel! Invoice for #4488 is attached — also under Account > Documents. Anything else you need, just reply!" },
      { label: "Short", body: "VAT invoice for #4488 attached (PDF) — also in Account > Documents." },
    ],
  },
  {
    id: "c6",
    platform: "INSTAGRAM",
    name: "Selam Tsegaye",
    handle: "@selam.creates",
    urgency: "resolved",
    sentiment: "positive",
    unread: 0,
    lastMessage: "Perfect, the size exchange worked. Five stars!",
    time: "2d",
    language: "om",
    messages: [
      { id: "c6-m1", from: "customer", body: "Ganama badduu! Saffisa sirreeffame qabna — guddina isaa jallachuu barbaada.", time: "Mon 10:30" },
      { id: "c6-m2", from: "agent", body: "Nagaatti! Guddina haaraa erga Facebook'ti galchi — galii bilisaa.", time: "Mon 11:02" },
      { id: "c6-m3", from: "customer", body: "Perfect, the size exchange worked. Five stars!", time: "Mon 12:20" },
    ],
    suggestions: [
      {
        label: "Professional",
        body: "Wonderful to hear, Selam! Thank you for the kind words — enjoy the new fit, and we're here whenever you need anything.",
      },
      { label: "Friendly", body: "So glad it worked, Selam! Enjoy the new size — see you on the next drop!" },
      { label: "Short", body: "Thanks Selam — enjoy the new fit!" },
    ],
  },
];

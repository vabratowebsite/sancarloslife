import type { CollectionConfig } from "payload";

import { staffOnly, adminsOnly } from "../access/roles";
import { linkKey, OPPORTUNITY_KINDS } from "../lib/links/opportunity";

const KIND_LABELS: Record<(typeof OPPORTUNITY_KINDS)[number], string> = {
  "unlinked-mention": "Mentions us without a link",
  "broken-link": "Dead link we could replace",
  listing: "Directory listing",
  "featured-business": "Featured business",
  "press-request": "Reporter request",
  "resource-page": "Local resource page",
};

/**
 * Backlink opportunities (Operations Desk). The weekly link job (a scheduled Claude run) adds them through
 * the website connector with a drafted message; a staff member reviews each one, sends the message from
 * their own email and marks the result. The website never sends these messages itself.
 */
export const LinkOpportunities: CollectionConfig = {
  slug: "link-opportunities",
  labels: { singular: "Link opportunity", plural: "Link opportunities" },
  admin: {
    useAsTitle: "site",
    defaultColumns: ["site", "kind", "status", "ourPage", "foundAt"],
    group: "Operations Desk",
    description:
      "Places that could link to San Carlos Life, found each week with a drafted message. Read the page, edit the message, send it from your own email, then mark it Sent. Nothing here is sent automatically.",
  },
  access: { read: staffOnly, create: staffOnly, update: staffOnly, delete: adminsOnly },
  defaultSort: "-foundAt",
  hooks: {
    beforeValidate: [
      ({ data }) => {
        if (data?.kind && data?.url) data.key = linkKey(String(data.kind), String(data.url));
        return data;
      },
    ],
  },
  fields: [
    { name: "site", type: "text", required: true, admin: { description: "Who runs the page (e.g. San Carlos Chamber of Commerce)" } },
    { name: "kind", type: "select", required: true, index: true, options: OPPORTUNITY_KINDS.map((value) => ({ value, label: KIND_LABELS[value] })) },
    {
      name: "status",
      type: "select",
      required: true,
      defaultValue: "new",
      index: true,
      enumName: "enum_link_opportunities_state",
      options: [
        { label: "New", value: "new" },
        { label: "Sent", value: "sent" },
        { label: "Linked (won)", value: "won" },
        { label: "Declined or no reply", value: "lost" },
        { label: "Skip", value: "skip" },
      ],
    },
    { name: "url", type: "text", required: true, admin: { description: "The page where the link would go" } },
    { name: "key", type: "text", unique: true, index: true, admin: { readOnly: true, hidden: true } },
    { name: "ourPage", type: "text", admin: { description: "Our page to link to, e.g. /hometown-days/" } },
    { name: "evidence", type: "textarea", required: true, admin: { description: "What was found and where (quoted from the page)" } },
    {
      name: "contact",
      type: "group",
      fields: [
        { name: "name", type: "text" },
        { name: "email", type: "email" },
        { name: "formUrl", type: "text", admin: { description: "Contact form, if there's no email" } },
      ],
    },
    { name: "draftSubject", type: "text", label: "Draft subject" },
    { name: "draftBody", type: "textarea", label: "Draft message", admin: { description: "Edit before sending. Send it yourself; mark Sent here." } },
    { name: "deadline", type: "date", admin: { description: "Reporter requests: answer before this" } },
    { name: "foundAt", type: "date", required: true, index: true, admin: { position: "sidebar" } },
    {
      name: "foundBy",
      type: "select",
      defaultValue: "claude",
      options: [
        { label: "Claude (link job)", value: "claude" },
        { label: "Editor", value: "editor" },
      ],
      admin: { position: "sidebar" },
    },
    { name: "sentAt", type: "date", admin: { position: "sidebar" } },
    { name: "linkSeenAt", type: "date", label: "Link seen live", admin: { position: "sidebar", description: "When the link was checked and found on their page" } },
    { name: "notes", type: "textarea", admin: { position: "sidebar" } },
  ],
};

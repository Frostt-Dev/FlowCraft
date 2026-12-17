export type NodeFormField = {
  label: string;
  name: string;
  type: string;
  placeholder?: string;
  required?: boolean;
};

export type NodeCredentialField = {
  label: string;
  name: string;
  type: string;
  placeholder?: string;
  required: boolean;
};

export type NodeMode = {
  value: string;
  label: string;
  producesOutput: boolean;
};

export type NodeConfigItem = {
  label: string;
  variant: string;
  description: string;
  credentials: NodeCredentialField[];
  formFields: NodeFormField[];
  modes: NodeMode[];
};

export const nodeConfigs: Record<string, NodeConfigItem> = {
  manual: {
    label: "Manual Trigger",
    variant: "manualNode",
    description: "This node is triggered manually by user.",
    credentials: [],
    formFields: [],
    modes: [],
  },
  webhook: {
    label: "Webhook Trigger",
    variant: "taskNode",
    description: "Start workflow via incoming HTTP webhook request.",
    credentials: [],
    formFields: [
      {
        label: "HTTP Method (ANY, GET, POST, PUT)",
        name: "method",
        type: "text",
        placeholder: "POST",
      },
      {
        label: "Optional Secret Header (x-webhook-secret)",
        name: "secret",
        type: "text",
        placeholder: "Leave blank to allow unauthenticated requests",
      },
    ],
    modes: [
      {
        value: "trigger",
        label: "Incoming HTTP Webhook",
        producesOutput: true,
      },
    ],
  },
  http: {
    label: "HTTP Request",
    variant: "taskNode",
    description: "Call any REST API endpoint and pass response downstream.",
    credentials: [],
    formFields: [
      {
        label: "Request URL",
        name: "url",
        type: "url",
        placeholder: "https://jsonplaceholder.typicode.com/posts",
        required: true,
      },
      {
        label: "Headers (JSON)",
        name: "headers",
        type: "textarea",
        placeholder: '{"Content-Type": "application/json"}',
      },
      {
        label: "JSON Body (supports {{context}})",
        name: "body",
        type: "textarea",
        placeholder: '{"payload": "{{context}}"}',
      },
    ],
    modes: [
      { value: "GET", label: "GET", producesOutput: true },
      { value: "POST", label: "POST", producesOutput: true },
      { value: "PUT", label: "PUT", producesOutput: true },
      { value: "PATCH", label: "PATCH", producesOutput: true },
      { value: "DELETE", label: "DELETE", producesOutput: true },
    ],
  },
  telegram: {
    label: "Telegram",
    variant: "taskNode",
    description: "Send messages via Telegram bot.",
    credentials: [
      {
        label: "Bot Token",
        name: "Bot Token",
        type: "text",
        required: true,
      },
    ],
    formFields: [
      {
        label: "ChatId",
        name: "chatId",
        type: "text",
        placeholder: "",
        required: true,
      },
      {
        label: "Message",
        name: "message",
        type: "text",
        placeholder: "",
      },
    ],
    modes: [
      { value: "send", label: "Send Message", producesOutput: false },
      { value: "listen", label: "Recieve Messages", producesOutput: true },
    ],
  },
  gmail: {
    label: "Gmail",
    variant: "taskNode",
    description: "Send emails powered by Resend",
    credentials: [
      {
        label: "API Key (optional)",
        name: "ResendKey",
        placeholder: "Resend API Key",
        type: "text",
        required: false,
      },
    ],
    formFields: [
      {
        label: "Recipient email",
        name: "recipient",
        type: "email",
        placeholder: "",
        required: true,
      },
      {
        label: "Subject",
        name: "subject",
        type: "text",
        placeholder: "",
      },
      {
        label: "Email Body",
        name: "body",
        type: "text",
        placeholder: "Email body",
        required: true,
      },
    ],
    modes: [{ value: "send", label: "Send Mail", producesOutput: false }],
  },
  ai: {
    label: "Agent",
    variant: "aiNode",
    credentials: [],
    modes: [],
    description: "Prompt based tool calling for the other nodes.",
    formFields: [
      {
        label: "User Prompt",
        name: "prompt",
        type: "textarea",
        placeholder: "Enter your prompt here",
      },
    ],
  },
  ifelse: {
    label: "If / Else",
    variant: "ifelseNode",
    description: "Branch workflow execution to True or False path.",
    credentials: [],
    formFields: [
      {
        label: "Left Value (supports {{context.field}})",
        name: "leftValue",
        type: "text",
        placeholder: "{{context.status}}",
        required: true,
      },
      {
        label: "Right Value",
        name: "rightValue",
        type: "text",
        placeholder: "200",
      },
    ],
    modes: [
      { value: "equals", label: "Equals", producesOutput: true },
      { value: "not_equals", label: "Not Equals", producesOutput: true },
      { value: "contains", label: "Contains", producesOutput: true },
      { value: "greater_than", label: "Greater Than", producesOutput: true },
      { value: "less_than", label: "Less Than", producesOutput: true },
      { value: "is_empty", label: "Is Empty", producesOutput: true },
      { value: "is_not_empty", label: "Is Not Empty", producesOutput: true },
    ],
  },
  schedule: {
    label: "Schedule / Cron",
    variant: "taskNode",
    description: "Run workflow automatically on a recurring cron schedule.",
    credentials: [],
    formFields: [
      {
        label: "Cron Expression (e.g. */5 * * * *)",
        name: "cron",
        type: "text",
        placeholder: "*/5 * * * *",
        required: true,
      },
    ],
    modes: [
      { value: "enabled", label: "Enabled", producesOutput: true },
      { value: "paused", label: "Paused", producesOutput: true },
    ],
  },
  delay: {
    label: "Delay / Wait",
    variant: "taskNode",
    description: "Pause workflow execution before continuing.",
    credentials: [],
    formFields: [
      {
        label: "Duration",
        name: "duration",
        type: "number",
        placeholder: "5",
        required: true,
      },
    ],
    modes: [
      { value: "seconds", label: "Seconds", producesOutput: true },
      { value: "minutes", label: "Minutes", producesOutput: true },
    ],
  },
  transform: {
    label: "Set / Transform JSON",
    variant: "taskNode",
    description: "Map or reshape data using {{context}} templates.",
    credentials: [],
    formFields: [
      {
        label: "Template (supports {{context.field}})",
        name: "template",
        type: "textarea",
        placeholder: '{"title": "{{context.data.title}}", "ok": true}',
        required: true,
      },
    ],
    modes: [
      { value: "json", label: "Parse as JSON", producesOutput: true },
      { value: "text", label: "Plain Text", producesOutput: true },
    ],
  },
  notify: {
    label: "Slack / Discord",
    variant: "taskNode",
    description: "Post a notification to a Slack or Discord webhook.",
    credentials: [],
    formFields: [
      {
        label: "Incoming Webhook URL",
        name: "webhookUrl",
        type: "url",
        placeholder: "https://discord.com/api/webhooks/...",
        required: true,
      },
      {
        label: "Message (supports {{context.field}})",
        name: "message",
        type: "textarea",
        placeholder: "Workflow completed: {{context}}",
        required: true,
      },
      {
        label: "Bot Display Name (optional)",
        name: "username",
        type: "text",
        placeholder: "FlowCraft Bot",
      },
    ],
    modes: [
      { value: "discord", label: "Discord Webhook", producesOutput: true },
      { value: "slack", label: "Slack Webhook", producesOutput: true },
    ],
  },
  mongodb: {
    label: "MongoDB Read / Write",
    variant: "taskNode",
    description: "Query, insert, update, or delete MongoDB documents.",
    credentials: [],
    formFields: [
      {
        label: "Collection Name",
        name: "collection",
        type: "text",
        placeholder: "events",
        required: true,
      },
      {
        label: "Filter / Document JSON (supports {{context}})",
        name: "filterOrDoc",
        type: "textarea",
        placeholder: '{"payload": "{{context}}"}',
      },
      {
        label: "MongoDB URI (optional, defaults to app DB)",
        name: "uri",
        type: "text",
        placeholder: "mongodb://127.0.0.1:27017/n8n_clone",
      },
    ],
    modes: [
      { value: "find", label: "Find Documents", producesOutput: true },
      { value: "insertOne", label: "Insert Document", producesOutput: true },
      { value: "updateOne", label: "Update Document", producesOutput: true },
      { value: "deleteOne", label: "Delete Document", producesOutput: true },
    ],
  },
};

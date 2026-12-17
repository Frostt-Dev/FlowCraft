import axios from "axios";
import { MongoClient } from "mongodb";
import { SendMail } from "../../resend";
import { RunAgent } from "../agent";
import { credConfig } from "../credConfig";
import type { Credentials, DataConfig } from "../../types";
import type { TelegramContext } from "../context";

const getCreds = (
  tools: string[],
  infos: { name: string; value: string }[]
): Credentials[] | [] => {
  const credentials: Credentials[] = [];
  if (infos.length === 0) return [];
  for (const tool of tools) {
    let toolCredInfo: { name: string; value: string }[] = [];
    const toolcredConfig = credConfig[tool as keyof typeof credConfig];
    if (!toolcredConfig) continue;
    const foundConfigs = toolcredConfig.credentials;
    for (const cred of foundConfigs) {
      infos.forEach((i) => {
        if (cred.name === i.name) toolCredInfo.push(i);
      });
    }
    credentials.push({ service: toolcredConfig.service, info: toolCredInfo });
  }
  return credentials;
};

//configure for the context
export const ExecTelegram = async (data: {
  formData: { name: string; value: string }[];
  credentials: {
    info: { name: string; value: string }[];
    service: string;
  }[];
  context?: TelegramContext;
}) => {
  console.log("reached exec telegram");
  try {
    const chatId = data.formData
      .find((field) => field.name === "chatId")
      ?.value.trim();

    const message = data.formData.find(
      (field) => field.name === "message"
    )?.value;
    if (!chatId || !message) {
      throw new Error("ChatId and message are required");
    }

    const { credentials } = data;
    if (!data.credentials) {
      throw new Error("Credentials not found");
    }

    const credentialsData = credentials as {
      info: { name: string; value: string }[];
      service: string;
    }[];

    const telegramCreds = credentialsData.find(
      (cred) => cred.service === "Telegram"
    );
    const botToken = telegramCreds?.info
      .find((info) => info.name === "Bot Token")
      ?.value.trim();

    if (!botToken) {
      throw new Error("Telegram bot token not found");
    }

    const response = await axios.post(
      `https://api.telegram.org/bot${botToken}/sendMessage`,
      {
        chat_id: chatId,
        text: data.context?.message ? message + data.context.message : message,
      }
    );

    if (!response.data.ok) {
      throw new Error("Failed to send message");
    }

    return true;
  } catch (e) {
    console.log(e);
    return false;
  }
};

export const ListenTelegram = async (
  credentials: {
    info: { name: string; value: string }[];
    service: string;
  }[]
) => {
  console.log("-----------LISTENING TO MESSAGES-------------");
  const telegramCreds = credentials.find((cred) => cred.service === "Telegram");
  const botToken = telegramCreds?.info
    .find((info) => info.name === "Bot Token")
    ?.value.trim();

  if (!botToken) {
    throw new Error("Telegram bot token not found");
  }
  const initRes = await axios.get(
    `https://api.telegram.org/bot${botToken}/getUpdates`
  );
  const initData = await initRes.data;
  let offset =
    initData.result.length > 0
      ? initData.result[initData.result.length - 1].update_id + 1
      : 0;

  // Function that waits for a new message
  const waitForMessage = (): Promise<any> => {
    return new Promise(async (resolve, reject) => {
      try {
        while (true) {
          const res = await axios.get(
            `https://api.telegram.org/bot${botToken}/getUpdates?offset=${offset}&timeout=30`
          );
          const data = await res.data;
          if (data.result.length > 0) {
            for (const update of data.result) {
              if (update.message) {
                offset = update.update_id + 1; // update offset
                return resolve(update.message);
              }
            }
          }
          // If no message, loop continues
        }
      } catch (err) {
        reject(err);
      }
    });
  };

  const message = await waitForMessage();
  // console.log(
  //   `Received message from ${
  //     message.from.username || message.from.first_name
  //   }: ${message.text}`
  // );

  return message.text as string;
};

export const ExecGmail = async (
  workflowId: string,
  data: {
    formData: { name: string; value: string }[];
    credentials: {
      info: { name: string; value: string }[];
      service: string;
    }[];
  }
) => {
  const recipientMail = data.formData
    .find((field) => field.name === "recipient")
    ?.value.trim();
  const mailSubject = data.formData.find(
    (field) => field.name === "subject"
  )?.value;
  const mailBody = data.formData.find((field) => field.name === "body")?.value;

  if (!recipientMail || !mailBody) {
    throw new Error("Recipient, subject, and body are required");
  }
  const { credentials } = data;
  if (!data.credentials) {
    throw new Error("Credentials not found");
  }
  const credentialsData = credentials as {
    info: { name: string; value: string }[];
    service: string;
  }[];
  const gmailCreds = credentialsData.find((cred) => cred.service === "Gmail");
  const resendKey = gmailCreds?.info
    .find((info) => info.name === "ResendKey")
    ?.value.trim();

  await SendMail({
    to: recipientMail,
    subject: mailSubject ?? "No subject (maybe from agent)",
    body: mailBody,
    key: resendKey,
  });
  return true;
};

export const ExecAgentWrapper = async (data: {
  formData: { name: string; value: string[] | string }[];
  credentials: {
    info: { name: string; value: string }[];
    service: string;
  }[];
}) => {
  try {
    const rawTools = data.formData.find((d) => d.name === "tools")?.value;
    const agentCreds =
      data.credentials.find((c) => c.service === "Agent")?.info ?? [];

    const tools: string[] = Array.isArray(rawTools)
      ? rawTools
      : rawTools
      ? JSON.parse(rawTools)
      : [];
    const credentials = getCreds(tools, agentCreds);
    console.log(`creds : ${credentials}`);
    const filteredFormData = data.formData.filter(
      (d) => d.name !== "tools"
    ) as {
      name: string;
      value: string;
    }[];
    //if (typeof tools === "string") return;
    const agentPayload: DataConfig = {
      tools: tools?.length !== 0 ? tools : [],
      data: {
        formData: filteredFormData,
        credentials: [...credentials],
      },
    };
    try {
      await RunAgent(agentPayload);
    } catch (e) {
      console.log(e);
    }
    return true;
  } catch (e) {
    console.log(e);
    return false;
  }
};

function resolvePath(root: unknown, pathExpr: string): unknown {
  const parts = pathExpr.split(".").filter(Boolean);
  let current: unknown = root;
  for (const part of parts) {
    if (current === null || current === undefined || typeof current !== "object") {
      return undefined;
    }
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

function interpolateContext(template: string, context?: unknown[]): string {
  const nonNullContext = (context ?? []).filter(
    (item) => item !== null && item !== undefined
  );
  const primaryContext =
    nonNullContext.length === 1 ? nonNullContext[0] : nonNullContext;

  const formatValue = (val: unknown): string => {
    if (val === undefined || val === null) return "";
    return typeof val === "string" ? val : JSON.stringify(val);
  };

  return template.replace(
    /\{\{\s*context(?:\.([a-zA-Z0-9_.\-]+))?\s*\}\}/g,
    (_match, pathExpr?: string) => {
      if (!pathExpr) return formatValue(primaryContext);
      return formatValue(resolvePath(primaryContext, pathExpr));
    }
  );
}

/** Execute a generic HTTP request node and return response metadata + body. */
export const ExecHttpRequest = async (data: {
  formData: { name: string; value: string }[];
  context?: unknown[];
}) => {
  const rawUrl = data.formData.find((f) => f.name === "url")?.value?.trim();
  if (!rawUrl) {
    throw new Error("HTTP Request URL is required");
  }

  const url = interpolateContext(rawUrl, data.context);
  const parsedUrl = new URL(url);
  if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
    throw new Error(`Unsupported HTTP protocol: ${parsedUrl.protocol}`);
  }

  const method = (
    data.formData.find((f) => f.name === "mode")?.value || "GET"
  ).toUpperCase();

  const rawHeaders = data.formData
    .find((f) => f.name === "headers")
    ?.value?.trim();
  let headers: Record<string, string> = {};
  if (rawHeaders) {
    headers = JSON.parse(interpolateContext(rawHeaders, data.context));
  }

  const rawBody = data.formData.find((f) => f.name === "body")?.value?.trim();
  let requestData: unknown = undefined;
  if (rawBody && method !== "GET" && method !== "HEAD") {
    const interpolatedBody = interpolateContext(rawBody, data.context);
    try {
      requestData = JSON.parse(interpolatedBody);
    } catch {
      requestData = interpolatedBody;
    }
  }

  const response = await axios.request({
    url,
    method,
    headers,
    data: requestData,
    timeout: 15000,
  });

  return {
    status: response.status,
    headers: response.headers,
    data: response.data,
  };
};

/** Evaluate a conditional If/Else rule against upstream context and return the active branch. */
export const ExecIfElse = async (data: {
  formData: { name: string; value: string }[];
  context?: unknown[];
}) => {
  const rawLeft =
    data.formData.find((f) => f.name === "leftValue")?.value ?? "{{context}}";
  const rawRight =
    data.formData.find((f) => f.name === "rightValue")?.value ?? "";
  const operator =
    data.formData.find((f) => f.name === "mode")?.value || "equals";

  const leftVal = interpolateContext(rawLeft, data.context);
  const rightVal = interpolateContext(rawRight, data.context);

  let passed = false;
  switch (operator) {
    case "equals":
      passed = leftVal === rightVal;
      break;
    case "not_equals":
      passed = leftVal !== rightVal;
      break;
    case "contains":
      passed = leftVal.includes(rightVal);
      break;
    case "greater_than":
      passed = Number(leftVal) > Number(rightVal);
      break;
    case "less_than":
      passed = Number(leftVal) < Number(rightVal);
      break;
    case "is_empty":
      passed = leftVal.trim() === "";
      break;
    case "is_not_empty":
      passed = leftVal.trim() !== "";
      break;
    default:
      passed = leftVal === rightVal;
  }

  return {
    passed,
    branch: passed ? "true" : "false",
    leftValue: leftVal,
    operator,
    rightValue: rightVal,
  };
};

/** Pause execution for the configured duration (capped at 5 minutes). */
export const ExecDelay = async (data: {
  formData: { name: string; value: string }[];
  context?: unknown[];
}) => {
  const rawDuration =
    data.formData.find((f) => f.name === "duration")?.value?.trim() || "1";
  const unit = (
    data.formData.find((f) => f.name === "mode")?.value || "seconds"
  ).toLowerCase();

  const amount = Number(rawDuration);
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error("Delay duration must be a non-negative number");
  }

  const multiplier = unit === "minutes" ? 60_000 : 1_000;
  const waitedMs = Math.min(Math.round(amount * multiplier), 300_000);
  await new Promise((resolve) => setTimeout(resolve, waitedMs));

  const nonNullContext = (data.context ?? []).filter(
    (item) => item !== null && item !== undefined
  );
  return {
    waitedMs,
    upstream:
      nonNullContext.length === 1 ? nonNullContext[0] : nonNullContext,
  };
};

/** Transform upstream context using a JSON or plain-text template. */
export const ExecTransform = async (data: {
  formData: { name: string; value: string }[];
  context?: unknown[];
}) => {
  const template =
    data.formData.find((f) => f.name === "template")?.value ?? "{{context}}";
  const mode = (
    data.formData.find((f) => f.name === "mode")?.value || "json"
  ).toLowerCase();

  const rendered = interpolateContext(template, data.context);
  if (mode === "text") {
    return rendered;
  }

  try {
    return JSON.parse(rendered);
  } catch (err) {
    throw new Error(
      `Transform template produced invalid JSON: ${
        err instanceof Error ? err.message : String(err)
      }`
    );
  }
};

/** Send a formatted notification message to Slack or Discord incoming webhooks. */
export const ExecNotify = async (data: {
  formData: { name: string; value: string }[];
  context?: unknown[];
}) => {
  const webhookUrl = data.formData
    .find((f) => f.name === "webhookUrl")
    ?.value?.trim();
  const rawMessage = data.formData
    .find((f) => f.name === "message")
    ?.value?.trim();
  const username = data.formData
    .find((f) => f.name === "username")
    ?.value?.trim();
  const platform = (
    data.formData.find((f) => f.name === "mode")?.value || "discord"
  ).toLowerCase();

  if (!webhookUrl || !rawMessage) {
    throw new Error("Webhook URL and message are required");
  }

  const parsedUrl = new URL(webhookUrl);
  if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
    throw new Error(`Unsupported webhook protocol: ${parsedUrl.protocol}`);
  }

  const message = interpolateContext(rawMessage, data.context);
  const payload =
    platform === "slack"
      ? { text: message, ...(username ? { username } : {}) }
      : { content: message, ...(username ? { username } : {}) };

  const response = await axios.post(webhookUrl, payload, { timeout: 10_000 });
  return {
    platform,
    status: response.status,
    sent: true,
    message,
  };
};

/** Read or write documents in MongoDB from a workflow step. */
export const ExecMongoDb = async (data: {
  formData: { name: string; value: string }[];
  context?: unknown[];
}) => {
  const collectionName = data.formData
    .find((f) => f.name === "collection")
    ?.value?.trim();
  const rawPayload = data.formData
    .find((f) => f.name === "filterOrDoc")
    ?.value?.trim();
  const customUri = data.formData.find((f) => f.name === "uri")?.value?.trim();
  const operation =
    data.formData.find((f) => f.name === "mode")?.value || "find";

  if (!collectionName) {
    throw new Error("MongoDB collection name is required");
  }

  const uri =
    customUri || process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/n8n_clone";
  const parsedJson = rawPayload
    ? JSON.parse(interpolateContext(rawPayload, data.context))
    : {};

  const client = new MongoClient(uri);
  await client.connect();
  try {
    const col = client.db().collection(collectionName);
    switch (operation) {
      case "find": {
        const documents = await col.find(parsedJson).limit(25).toArray();
        return { count: documents.length, documents };
      }
      case "insertOne": {
        const res = await col.insertOne(parsedJson);
        return { insertedId: String(res.insertedId), acknowledged: res.acknowledged };
      }
      case "updateOne": {
        const filter = parsedJson.filter ?? {};
        const update = parsedJson.update ?? { $set: parsedJson };
        const res = await col.updateOne(filter, update);
        return {
          matchedCount: res.matchedCount,
          modifiedCount: res.modifiedCount,
        };
      }
      case "deleteOne": {
        const res = await col.deleteOne(parsedJson);
        return { deletedCount: res.deletedCount };
      }
      default:
        throw new Error(`Unsupported MongoDB operation: ${operation}`);
    }
  } finally {
    await client.close();
  }
};

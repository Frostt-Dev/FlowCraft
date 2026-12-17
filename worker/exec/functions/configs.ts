import {
  ExecAgentWrapper,
  ExecDelay,
  ExecGmail,
  ExecHttpRequest,
  ExecIfElse,
  ExecMongoDb,
  ExecNotify,
  ExecTelegram,
  ExecTransform,
  ListenTelegram,
} from "./functions";

export type ExecData = {
  formData: { name: string; value: string }[];
  credentials: {
    info: { name: string; value: string }[];
    service: string;
  }[];
  context?: unknown[];
  triggerPayload?: unknown;
};

function formatContextText(context?: unknown[]): string {
  if (!context || context.length === 0) return "";
  return context
    .filter((item) => item !== null && item !== undefined)
    .map((item) => (typeof item === "string" ? item : JSON.stringify(item)))
    .join("\n");
}

export const execFunctions = {
  manual: (_workflowid: string, data: ExecData) => {
    console.log("------------------Workflow started----------");
    return data.triggerPayload ?? { triggeredBy: "manual" };
  },
  webhook: (_workflowid: string, data: ExecData) => {
    console.log("------------------Webhook workflow started----------");
    return data.triggerPayload ?? { triggeredBy: "webhook" };
  },
  schedule: (_workflowid: string, data: ExecData) => {
    console.log("------------------Scheduled workflow started----------");
    return (
      data.triggerPayload ?? {
        triggeredBy: "schedule",
        firedAt: new Date().toISOString(),
      }
    );
  },
  http: (_workflowid: string, data: ExecData) =>
    ExecHttpRequest({
      formData: data.formData,
      context: data.context,
    }),
  ifelse: (_workflowid: string, data: ExecData) =>
    ExecIfElse({
      formData: data.formData,
      context: data.context,
    }),
  delay: (_workflowid: string, data: ExecData) =>
    ExecDelay({
      formData: data.formData,
      context: data.context,
    }),
  transform: (_workflowid: string, data: ExecData) =>
    ExecTransform({
      formData: data.formData,
      context: data.context,
    }),
  notify: (_workflowid: string, data: ExecData) =>
    ExecNotify({
      formData: data.formData,
      context: data.context,
    }),
  mongodb: (_workflowid: string, data: ExecData) =>
    ExecMongoDb({
      formData: data.formData,
      context: data.context,
    }),
  telegram: (_workflowid: string, data: ExecData) => {
    const mode = data.formData.find((f) => f.name === "mode")?.value || "send";
    if (mode === "send") {
      return ExecTelegram({
        formData: data.formData,
        credentials: data.credentials,
        context: {
          message: formatContextText(data.context),
        },
      });
    }
    return ListenTelegram(data.credentials);
  },
  gmail: (workflowid: string, data: ExecData) =>
    ExecGmail(workflowid, {
      formData: data.formData,
      credentials: data.credentials,
    }),
  ai: (_workflowid: string, data: ExecData) => ExecAgentWrapper(data),
};

export type ExecFunctions = typeof execFunctions;

"use client";

import { nodeConfigs } from "@/lib/nodes";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FormEvent, useState } from "react";
import { CredentialModal } from "../CredentialModal";
import { useCredentialStore } from "@/store/credentials";
import { Button } from "../ui/button";
import { useNodeDataStore } from "@/store/nodedata";
import { Copy, Loader } from "lucide-react";
import { toast } from "sonner";
import Image from "next/image";
import { useParams } from "next/navigation";
import { BACKEND_URL } from "@/constants";

export default function NodeForm({
  type,
  nodeId,
}: {
  type: string;
  nodeId: string;
}) {
  const config = nodeConfigs[type as keyof typeof nodeConfigs];
  const params = useParams<{ id: string }>();
  const [credentialModal, setCredentialModal] = useState(false);
  const { credentials } = useCredentialStore();
  const { addNodeData, getNodeData } = useNodeDataStore();
  const [submitting, setSubmitting] = useState(false);
  const savedData = getNodeData(nodeId);

  const getSavedFieldValue = (fieldName: string) =>
    savedData?.data.find((d) => d.name === fieldName)?.value ?? "";

  const [selectedTools, setSelectedTools] = useState<string[]>(() => {
    const rawTools = getSavedFieldValue("tools");
    if (!rawTools) return [];
    try {
      return JSON.parse(rawTools);
    } catch {
      return [];
    }
  });
  const [selectedCredentials, setSelectedCredentials] = useState(() =>
    getSavedFieldValue("credentials")
  );
  const [selectedMode, setSelectedMode] = useState(
    () => getSavedFieldValue("mode") || config?.modes?.[0]?.value || ""
  );

  const availableTools = ["telegram", "gmail"];
  const [dynamicCredentialFields, setDynamicCredentialFields] = useState<
    { label: string; name: string; type: string; required: boolean }[]
  >([]);

  const handleToolSelection = (tool: string) => {
    const reqCred =
      nodeConfigs[tool as keyof typeof nodeConfigs]?.credentials ?? [];
    setDynamicCredentialFields((prev) => [...prev, ...reqCred]);
    setSelectedTools((prev) =>
      prev.includes(tool) ? prev.filter((t) => t !== tool) : [...prev, tool]
    );
  };

  const webhookUrl =
    params?.id && BACKEND_URL
      ? `${BACKEND_URL.replace(/\/$/, "")}/webhook/${params.id}`
      : "";

  const copyWebhookUrl = async () => {
    if (!webhookUrl) return;
    await navigator.clipboard.writeText(webhookUrl);
    toast.success("Webhook URL copied");
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    setSubmitting(true);
    e.preventDefault();
    if (selectedTools.includes("telegram") && !selectedCredentials) {
      toast.error("Please select credentials when using Telegram tool");
      setSubmitting(false);
      return;
    }

    const formData = new FormData(e.currentTarget);
    const nodeFormData = config.formFields.map((f) => ({
      name: f.name,
      value: (formData.get(f.name) as string) ?? "",
    }));

    const modeValue =
      (formData.get("mode") as string) ||
      selectedMode ||
      config.modes?.[0]?.value ||
      "";

    const finalData = [
      ...nodeFormData,
      {
        name: "credentials",
        value: selectedCredentials || ((formData.get("credentials") as string) ?? ""),
      },
      {
        name: "producesOutput",
        value: config.modes?.find((m) => m.value === modeValue)?.producesOutput
          ? "true"
          : "false",
      },
      ...(modeValue ? [{ name: "mode", value: modeValue }] : []),
    ];

    if (type === "ai") {
      finalData.push({
        name: "tools",
        value: JSON.stringify(selectedTools),
      });

      if (selectedTools.includes("telegram")) {
        finalData.push({
          name: "chatId",
          value: (formData.get("chatId") as string) ?? "",
        });
      }
    }

    addNodeData({
      nodeId,
      data: finalData,
    });
    setTimeout(() => {
      setSubmitting(false);
      toast.success("Configuration Saved");
    }, 300);
  };

  if (!config) return <p>Unknown node type</p>;

  const showCredentials = config.credentials.length > 0 || type === "ai";

  return (
    <div className="h-full">
      <form onSubmit={handleSubmit} className="flex h-full flex-col gap-4">
        <h1 className="text-3xl font-semibold text-foreground mb-2 flex gap-2 items-center">
          <Image
            src={`/icons/${type}.svg`}
            alt={config.label}
            width={24}
            height={24}
          />
          {config.label} Configuration
        </h1>

        {type === "webhook" && webhookUrl && (
          <div className="flex flex-col gap-1 rounded-lg border bg-card/60 p-3">
            <span className="text-xs font-medium text-muted-foreground">
              Webhook Endpoint (save workflow before calling):
            </span>
            <div className="flex items-center justify-between gap-2">
              <code className="text-xs text-primary break-all">
                {webhookUrl}
              </code>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={copyWebhookUrl}
              >
                <Copy className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}

        {showCredentials && (
          <div>
            <label htmlFor="credentials" className="text-foreground">
              Credentials:
            </label>
            <Select
              value={selectedCredentials}
              name="credentials"
              onValueChange={(value) => {
                setSelectedCredentials(value);
              }}
            >
              <SelectTrigger className="w-[220px]">
                <SelectValue placeholder="Select Credentials" />
              </SelectTrigger>
              <SelectContent>
                <div
                  className="cursor-pointer px-2 py-1 text-base font-medium hover:bg-accent-foreground/20 rounded-md"
                  onClick={() => setCredentialModal(true)}
                >
                  + Add Credentials
                </div>
                {credentials.map((c, i) => (
                  <SelectItem
                    key={i}
                    value={c.service}
                    className="cursor-pointer text-base"
                  >
                    {c.service}-{i + 1}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {config.modes && config.modes.length > 0 && (
          <div className="flex flex-col gap-2">
            <label className="text-foreground">Mode</label>
            <Select
              name="mode"
              value={selectedMode}
              onValueChange={(val) => setSelectedMode(val)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select Mode" />
              </SelectTrigger>
              <SelectContent>
                {config.modes.map((m) => (
                  <SelectItem key={m.value} value={m.value}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {type === "ai" && (
          <div>
            <label className="text-foreground mb-2 block">Tools:</label>
            <div className="flex flex-wrap gap-2">
              {availableTools.map((tool) => (
                <button
                  key={tool}
                  type="button"
                  onClick={() => handleToolSelection(tool)}
                  className={`px-3 py-1 rounded-lg border transition-colors ${
                    selectedTools.includes(tool)
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-card text-foreground border-border hover:bg-muted"
                  }`}
                >
                  {tool}
                </button>
              ))}
            </div>
            <p className="text-sm text-muted-foreground mt-1">
              Selected: {selectedTools.join(", ") || "None"}
            </p>
          </div>
        )}

        {type === "ai" && selectedTools.includes("telegram") && (
          <div className="flex flex-col gap-2">
            <label className="text-foreground" htmlFor="chatId">
              Telegram Chat ID:
            </label>
            <input
              type="text"
              name="chatId"
              defaultValue={getSavedFieldValue("chatId")}
              placeholder="Enter Telegram Chat ID"
              required
              className="border bg-card text-foreground placeholder-muted-foreground rounded-lg px-3 py-2 focus:ring-2 focus:ring-ring focus:outline-none shadow-sm"
            />
          </div>
        )}

        {config.formFields.map((field) => (
          <div key={field.name} className="flex flex-col gap-2">
            <label className="text-foreground" htmlFor={field.name}>
              {field.label}:
            </label>
            {field.type === "textarea" ? (
              <textarea
                id={field.name}
                name={field.name}
                rows={4}
                defaultValue={getSavedFieldValue(field.name)}
                placeholder={field.placeholder}
                required={field.required}
                className="border bg-card text-foreground placeholder-muted-foreground rounded-lg px-3 py-2 focus:ring-2 focus:ring-ring focus:outline-none shadow-sm"
              />
            ) : (
              <input
                id={field.name}
                type={field.type}
                name={field.name}
                defaultValue={getSavedFieldValue(field.name)}
                placeholder={field.placeholder}
                required={field.required}
                className="border bg-card text-foreground placeholder-muted-foreground rounded-lg px-3 py-2 focus:ring-2 focus:ring-ring focus:outline-none shadow-sm"
              />
            )}
          </div>
        ))}

        <Button
          className="w-fit"
          variant={"default"}
          type="submit"
          disabled={submitting}
          id="submit_btn"
        >
          {submitting ? (
            <div className="flex items-center gap-2">
              <Loader className="animate-spin" /> Submitting
            </div>
          ) : (
            "Submit"
          )}
        </Button>
      </form>

      {credentialModal && (
        <CredentialModal
          service={config.label}
          open={credentialModal}
          credentialFields={
            type === "ai"
              ? dynamicCredentialFields
              : config.credentials ?? []
          }
          onOpenChange={setCredentialModal}
        />
      )}
    </div>
  );
}

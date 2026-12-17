"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import axios from "axios";
import { toast } from "sonner";
import {
  createWorkflow,
  deleteWorkflow,
  listWorkflows,
  renameWorkflow,
  type WorkflowSummary,
} from "@/helper/http";
import { useAuthStore } from "@/store/auth";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/BrandLogo";
import {
  ExternalLink,
  LogOut,
  Pencil,
  Plus,
  Trash2,
  Workflow,
} from "lucide-react";

export default function DashboardPage() {
  const router = useRouter();
  const { token, user, hydrated, hydrate, logout } = useAuthStore();
  const [workflows, setWorkflows] = useState<WorkflowSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  const loadWorkflows = useCallback(async () => {
    setLoading(true);
    try {
      const items = await listWorkflows();
      setWorkflows(items);
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 401) {
        logout();
        router.replace("/auth?redirect=/dashboard");
        return;
      }
      toast.error("Failed to load workflows");
    } finally {
      setLoading(false);
    }
  }, [logout, router]);

  useEffect(() => {
    if (!hydrated) return;
    if (!token) {
      router.replace("/auth?redirect=/dashboard");
      return;
    }
    void loadWorkflows();
  }, [hydrated, token, router, loadWorkflows]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const title = newName.trim() || "Untitled Workflow";
    setCreating(true);
    try {
      const created = await createWorkflow(title);
      toast.success("Workflow created");
      router.push(`/workflow/${created.id}`);
    } catch {
      toast.error("Unable to create workflow");
    } finally {
      setCreating(false);
    }
  };

  const handleRename = async (id: string) => {
    const trimmed = editingName.trim();
    if (!trimmed) return;
    try {
      await renameWorkflow(id, trimmed);
      setWorkflows((prev) =>
        prev.map((w) => (w.id === id ? { ...w, name: trimmed } : w))
      );
      setEditingId(null);
      toast.success("Workflow renamed");
    } catch {
      toast.error("Unable to rename workflow");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteWorkflow(id);
      setWorkflows((prev) => prev.filter((w) => w.id !== id));
      toast.success("Workflow deleted");
    } catch {
      toast.error("Unable to delete workflow");
    }
  };

  if (!hydrated || !token) {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center">
        Loading...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card/80 backdrop-blur">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <Link href="/">
            <BrandLogo size={36} />
          </Link>

          <div className="flex items-center gap-4">
            <span className="text-sm text-muted-foreground hidden sm:inline">
              {user?.name} ({user?.email})
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                logout();
                router.push("/auth");
              }}
            >
              <LogOut className="h-4 w-4 mr-1" /> Sign Out
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-10 max-w-5xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Your Workflows</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Create, open, rename, or delete your saved automation workflows.
            </p>
          </div>

          <form onSubmit={handleCreate} className="flex gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="New workflow name..."
              className="rounded-md border border-border bg-card px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
            />
            <Button type="submit" disabled={creating}>
              <Plus className="h-4 w-4 mr-1" />
              {creating ? "Creating..." : "New Workflow"}
            </Button>
          </form>
        </div>

        {loading ? (
          <div className="text-muted-foreground text-sm">
            Loading workflows...
          </div>
        ) : workflows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card/40 p-12 text-center">
            <Workflow className="h-10 w-10 text-primary mx-auto mb-3" />
            <h2 className="text-lg font-semibold mb-1">No workflows yet</h2>
            <p className="text-sm text-muted-foreground">
              Enter a name above and click &ldquo;New Workflow&rdquo; to build
              your first automation.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {workflows.map((wf) => (
              <div
                key={wf.id}
                className="rounded-xl border border-border bg-card p-5 flex flex-col justify-between gap-4 hover:border-primary/50 transition-colors"
              >
                <div>
                  {editingId === wf.id ? (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        className="flex-1 rounded border border-border bg-background px-2 py-1 text-sm outline-none"
                      />
                      <Button
                        size="sm"
                        onClick={() => void handleRename(wf.id)}
                      >
                        Save
                      </Button>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-semibold text-base truncate">
                        {wf.name}
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(wf.id);
                          setEditingName(wf.name);
                        }}
                        className="text-muted-foreground hover:text-foreground"
                        title="Rename workflow"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                    </div>
                  )}

                  <p className="text-xs text-muted-foreground mt-2">
                    {wf.nodeCount} nodes &middot; {wf.edgeCount} connections
                  </p>
                  {wf.updatedAt && (
                    <p className="text-xs text-muted-foreground mt-1">
                      Updated {new Date(wf.updatedAt).toLocaleString()}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/60">
                  <Button
                    size="sm"
                    onClick={() => router.push(`/workflow/${wf.id}`)}
                  >
                    <ExternalLink className="h-3.5 w-3.5 mr-1" /> Open Editor
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-rose-400 hover:text-rose-300"
                    onClick={() => void handleDelete(wf.id)}
                    title="Delete workflow"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

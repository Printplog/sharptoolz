// Admin Tools Page
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { type ColumnDef } from "@tanstack/react-table";
import { Button } from "@/components/ui/button";
import { PremiumButton } from "@/components/ui/PremiumButton";

import { ConfirmAction } from "@/components/ConfirmAction";
import ToolDialog from "@/components/Admin/Tools/ToolDialog";
import {
  getTools,
  getCountries,
  createTool,
  updateTool,
  deleteTool,
  type ToolPayload,
} from "@/api/apiEndpoints";
import type { Country, Tool } from "@/types";
import { toast } from "sonner";
import { Plus, Edit, Trash2, Loader, Eye, Wrench, Globe2 } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { CustomTabs } from "@/components/ui/custom-tabs";
import CountriesPanel from "@/components/Admin/Countries/CountriesPanel";
import { DataTable } from "@/components/ui/data-table";
import TableSkeleton from "@/components/Admin/Layouts/TableSkeleton";

export default function AdminTools() {
  const queryClient = useQueryClient();
  // "?tab=countries" keeps the tab across reloads and back navigation
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get("tab") === "countries" ? "countries" : "tools";
  const setTab = (next: string) => {
    if (next === "countries") searchParams.set("tab", "countries");
    else searchParams.delete("tab");
    setSearchParams(searchParams, { replace: true });
  };
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTool, setEditingTool] = useState<Tool | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Fetch tools
  const { data: tools = [], isLoading } = useQuery<Tool[]>({
    queryKey: ["tools"],
    queryFn: getTools,
  });

  const { data: countries } = useQuery<Country[]>({
    queryKey: ["countries"],
    queryFn: getCountries,
  });

  // Create tool mutation
  const createMutation = useMutation({
    mutationFn: createTool,
    onSuccess: () => {
      toast.success("Tool created successfully!");
      // Invalidate all related queries
      queryClient.invalidateQueries({ queryKey: ["tools"] });
      queryClient.invalidateQueries({ queryKey: ["tool-categories"] });
      queryClient.invalidateQueries({ queryKey: ["tutorials"] });
      queryClient.invalidateQueries({ queryKey: ["adminTutorials"] });
      setDialogOpen(false);
    },
    onError: () => {
      toast.error("Failed to create tool");
    },
  });

  // Update tool mutation
  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<ToolPayload> }) =>
      updateTool(id, data),
    onSuccess: () => {
      toast.success("Tool updated successfully!");
      // Invalidate all related queries
      queryClient.invalidateQueries({ queryKey: ["tools"] });
      queryClient.invalidateQueries({ queryKey: ["tool-categories"] });
      queryClient.invalidateQueries({ queryKey: ["tutorials"] });
      queryClient.invalidateQueries({ queryKey: ["adminTutorials"] });
      queryClient.invalidateQueries({ queryKey: ["fernway-accounts"] });
      queryClient.invalidateQueries({ queryKey: ["fernway-new-defaults"] });
      queryClient.invalidateQueries({ queryKey: ["escort-profiles"] });
      queryClient.invalidateQueries({ queryKey: ["escort-new-defaults"] });
      setDialogOpen(false);
      setEditingTool(null);
    },
    onError: () => {
      toast.error("Failed to update tool");
    },
  });

  // Delete tool mutation
  const deleteMutation = useMutation({
    mutationFn: deleteTool,
    onSuccess: () => {
      toast.success("Tool deleted successfully!");
      // Invalidate specific queries to avoid circular re-fetching
      queryClient.invalidateQueries({ queryKey: ["tools"] });
      queryClient.invalidateQueries({ queryKey: ["tool-categories"] });
    },
    onError: () => {
      toast.error("Failed to delete tool");
    },
  });

  const handleAddTool = () => {
    setEditingTool(null);
    setDialogOpen(true);
  };

  const handleEditTool = (tool: Tool) => {
    setEditingTool(tool);
    setDialogOpen(true);
  };

  const handleSaveTool = (data: {
    name: string;
    description?: string;
    price: number;
    is_active: boolean;
    tutorial_url: string;
    tutorial_title: string;
  }) => {
    if (editingTool) {
      updateMutation.mutate({ id: editingTool.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  const handleDeleteTool = (toolId: string) => {
    setDeletingId(toolId);
    deleteMutation.mutate(toolId, {
      onSettled: () => setDeletingId(null),
    });
  };

  const columns: ColumnDef<Tool>[] = [
    {
      accessorKey: "name",
      header: "Tool / Category",
      cell: ({ row }) => (
        <div className="flex flex-col gap-0.5 py-1">
          <div className="flex items-center gap-2">
            <span className="font-bold text-white tracking-tight">{row.original.name}</span>
            {row.original.is_active === false && (
              <span className="rounded-full border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                Hidden
              </span>
            )}
          </div>
          {row.original.description && (
             <div className="text-[10px] text-white/40 italic line-clamp-1 max-w-[250px]" title={row.original.description}>
               {row.original.description}
             </div>
          )}
        </div>
      ),
      filterFn: (row, _id, value) => {
        const needle = (value as string)?.toLowerCase?.() ?? "";
        if (!needle) return true;
        return (
          row.original.name.toLowerCase().includes(needle) ||
          (row.original.description ?? "").toLowerCase().includes(needle)
        );
      },
    },
    {
      accessorKey: "templates_count",
      header: "Templates",
      cell: ({ row }) => {
        const count = row.original.templates_count ?? 0;
        return (
          <Link
            to={`/admin/tools/${row.original.id}/templates`}
            className={`inline-flex min-w-9 items-center justify-center rounded-full border px-2.5 py-1 font-mono text-xs transition-colors ${
              count
                ? "border-white/15 bg-white/5 text-white hover:bg-white/10"
                : "border-white/10 text-white/35 hover:text-white/60"
            }`}
            title={`${count} template${count === 1 ? "" : "s"} in this tool`}
          >
            {count}
          </Link>
        );
      },
    },
    {
      accessorKey: "price",
      header: "Price",
      cell: ({ row }) => (
        <div className="font-mono text-green-400">
          ${parseFloat(row.original.price.toString()).toFixed(2)}
        </div>
      ),
    },
    {
      accessorKey: "created_at",
      header: "Created",
      cell: ({ row }) => (
        <span className="hidden md:inline text-white/60">
          {new Date(row.original.created_at).toLocaleString()}
        </span>
      ),
    },
    {
      id: "actions",
      header: "Actions",
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) => {
        const isDeleting =
          deletingId === row.original.id && deleteMutation.isPending;
        return (
          <div className="flex items-center justify-end gap-2">
            <Link to={`/admin/tools/${row.original.id}/templates`}>
              <Button variant="outline" size="icon" className="h-9 w-9 rounded-full border-white/10 bg-white/5 text-white/50 hover:text-white hover:bg-white/10 hover:border-white/20" title="View templates">
                <Eye className="w-4 h-4" />
              </Button>
            </Link>
            <Button
              variant="outline"
              size="icon"
              className="h-9 w-9 rounded-full border-white/10 bg-white/5 text-white/50 hover:text-white hover:bg-white/10 hover:border-white/20"
              onClick={() => handleEditTool(row.original)}
              title="Edit tool"
            >
              <Edit className="w-4 h-4" />
            </Button>
            <ConfirmAction
              title="Delete Tool"
              description={`Are you sure you want to delete "${row.original.name}"? This action cannot be undone.`}
              onConfirm={() => handleDeleteTool(row.original.id)}
              trigger={
                <Button
                  variant="outline"
                  size="icon"
                  className="h-9 w-9 rounded-full border-red-500/20 bg-red-500/5 text-red-400 hover:text-red-300 hover:bg-red-500/10 hover:border-red-500/30"
                  title="Delete tool"
                  disabled={isDeleting}
                >
                  {isDeleting ? (
                    <Loader className="w-4 h-4 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                </Button>
              }
            />
          </div>
        );
      },
    },
  ];

  return (
    <div className="dashboard-content space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tighter italic flex items-center gap-2">
            {tab === "countries" ? (
              <>Template <span className="text-primary">Countries</span></>
            ) : (
              <>Tool <span className="text-primary">Categories</span></>
            )}
          </h1>
          <p className="text-white/60 mt-1">
            Manage tools and countries to organize your templates
          </p>
        </div>
        {tab === "tools" && (
          <PremiumButton
            onClick={handleAddTool}
            text="Add Tool"
            icon={Plus}
            className="h-11 px-6"
          />
        )}
      </div>

      <CustomTabs
        ariaLabel="Group templates by"
        activeTab={tab}
        onChange={setTab}
        className="border-b border-white/10"
        tabs={[
          { id: "tools", label: "Tools", icon: Wrench, count: tools.length },
          { id: "countries", label: "Countries", icon: Globe2, count: countries?.length },
        ]}
      />

      {tab === "countries" ? (
        <CountriesPanel />
      ) : isLoading ? (
        <TableSkeleton />
      ) : (
      <DataTable
        columns={columns}
        data={tools}
        filterKey="name"
        searchPlaceholder="Search tools..."
        emptyMessage="No tools created yet."
        hideColumnToggle
        selectionActions={(selectedTools, tableInstance) => {
          const ids = selectedTools.map((tool) => tool.id);
          return (
            <ConfirmAction
              title="Delete selected tools"
              description={`This will permanently delete ${ids.length} tool${ids.length === 1 ? "" : "s"
                }. Continue?`}
              onConfirm={async () => {
                for (const id of ids) {
                  await deleteMutation.mutateAsync(id);
                }
                tableInstance.resetRowSelection();
              }}
              trigger={
                <PremiumButton
                  onClick={async () => {
                    const ids = selectedTools.map((tool) => tool.id);
                    for (const id of ids) {
                      await deleteMutation.mutateAsync(id);
                    }
                    tableInstance.resetRowSelection();
                  }}
                  variant="outline"
                  isLoading={deleteMutation.isPending}
                  text="Delete Selected"
                  icon={Trash2}
                  className="h-9 px-4 border-red-500/20 text-red-400"
                />
              }
            />
          );
        }}
      />
      )}

      {/* Tool Dialog */}
      <ToolDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        tool={editingTool}
        onSave={handleSaveTool}
        isLoading={createMutation.isPending || updateMutation.isPending}
      />
    </div>
  );
}

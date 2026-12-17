import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { newNodeParams } from "@/lib/types";
import { NodeLibrary } from "./NodesLibrary";

export const NodeSheet = ({
  isOpen,
  openSheet,
  addNewNode,
  closeSheet,
}: {
  isOpen: boolean;
  openSheet: () => void;
  addNewNode: (data: newNodeParams) => void;
  closeSheet: () => void;
}) => {
  return (
    <Sheet
      open={isOpen}
      onOpenChange={(value) => (value ? openSheet() : closeSheet())}
    >
      <SheetContent className="ease-in-out bg-sidebar flex flex-col h-full">
        <SheetHeader className="shrink-0">
          <SheetTitle className="text-primary text-lg">
            Explore all tools
          </SheetTitle>
          <SheetDescription className="text-muted-foreground">
            FlowCraft provides various tools for your workflows
          </SheetDescription>
        </SheetHeader>
        <div className="flex-1 min-h-0">
          <NodeLibrary addNode={addNewNode} />
        </div>
      </SheetContent>
    </Sheet>
  );
};

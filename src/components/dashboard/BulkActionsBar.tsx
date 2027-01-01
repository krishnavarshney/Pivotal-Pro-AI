import { FC } from 'react';
import { Copy, FileText, MessageSquare, BookOpen, Trash2, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { Button } from '../ui/Button';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '../ui/DropdownMenu';

export const BulkActionsBar: FC = () => {
    const { 
        selectedWidgetIds,
        deselectAllWidgets,
        duplicateSelectedWidgets,
        deleteSelectedWidgets,
        exportSelectedWidgets,
        discussSelectedWithAI,
        addSelectedToStory,
        isAiReady
    } = useDashboard();
    
    const count = selectedWidgetIds.length;

    return (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 max-sm:inset-x-3 max-sm:translate-x-0 z-40">
            <motion.div
                initial={{ y: 16, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 16, opacity: 0 }}
                transition={{ duration: 0.2 }}
            >
                <div className="bg-card rounded-xl p-2 flex items-center gap-2 max-sm:flex-wrap max-sm:justify-between max-sm:gap-1 max-sm:[&_button:not([aria-label])_svg]:hidden shadow-lg border border-border">
                    <div className="px-3 max-sm:order-first max-sm:flex-1">
                        <span className="font-bold text-foreground">{count}</span>
                        <span className="text-muted-foreground"> item{count > 1 ? 's' : ''} selected</span>
                    </div>
                    
                    <Button variant="ghost" size="sm" onClick={duplicateSelectedWidgets}><Copy size={16} /> Duplicate</Button>
                    
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="sm"><FileText size={16} /> Export</Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent>
                            <DropdownMenuItem onClick={() => exportSelectedWidgets('PDF')}>PDF</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => exportSelectedWidgets('CSV')}>CSV</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => exportSelectedWidgets('XLSX')}>Excel (XLSX)</DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>

                    {isAiReady && <Button variant="ghost" size="sm" onClick={discussSelectedWithAI}><MessageSquare size={16} /> Discuss with AI</Button>}
                    <Button variant="ghost" size="sm" onClick={addSelectedToStory}><BookOpen size={16} /> Add to story</Button>

                    <div className="w-px h-6 bg-border mx-2 max-sm:-order-1 max-sm:mx-0 max-sm:h-0 max-sm:w-full" />

                    <Button variant="destructive" size="sm" onClick={deleteSelectedWidgets}><Trash2 size={16} /> Delete</Button>
                    
                    <Button variant="ghost" size="icon" aria-label="Clear selection" className="h-8 w-8 max-sm:-order-2" onClick={deselectAllWidgets}><X size={16} /></Button>
                </div>
            </motion.div>
        </div>
    );
};

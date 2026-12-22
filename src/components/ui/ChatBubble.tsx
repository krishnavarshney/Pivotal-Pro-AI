
import { FC, useMemo } from 'react';
// FIX: Changed 'Robot' import to 'Bot' as 'Robot' is not an exported member of 'lucide-react'.
import { User, Sparkle, Copy, Check } from 'lucide-react';
import { AiChatMessage, AiWidgetSuggestion, DashboardPage } from '../../utils/types';
import { useDashboard } from '../../contexts/DashboardProvider';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Button } from './Button';
import { useCopyToClipboard } from '../../hooks/useCopyToClipboard';
import { Tooltip } from './Tooltip';
import { motion } from 'framer-motion';
import { DataProcessor } from '../common/DataProcessor';
import { widgetFromSuggestion } from '../../utils/widgetSuggestion';

const ChartPreview: FC<{ suggestion: AiWidgetSuggestion }> = ({ suggestion }) => {
    const { pages, transferWidgetToPage, blendedFields, dashboardDefaults } = useDashboard();
    // Kept stable, so the chart is not rebuilt while the next answer streams in
    const widget = useMemo(
        () => widgetFromSuggestion(suggestion, [...blendedFields.dimensions, ...blendedFields.measures], dashboardDefaults),
        [suggestion, blendedFields, dashboardDefaults],
    );

    return (
        <div className="mt-3 bg-secondary/50 p-3 rounded-lg border border-border/50">
            <h4 className="font-semibold text-xs mb-2 text-foreground">{widget.title}</h4>
            <div className="h-48 w-full">
                <DataProcessor widget={widget} />
            </div>
            <div className="mt-2">
                <select
                    value=""
                    aria-label="Add this chart to a page"
                    onChange={(e) => transferWidgetToPage(e.target.value, suggestion)}
                    disabled={pages.length === 0}
                    className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background hover:bg-accent/10 focus:outline-none focus:ring-2 focus:ring-primary transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    <option value="">Add to a page...</option>
                    {pages.map((page: DashboardPage) => (
                        <option key={page.id} value={page.id}>
                            {page.name}
                        </option>
                    ))}
                </select>
            </div>
        </div>
    );
};


export const ChatBubble: FC<{ message: AiChatMessage }> = ({ message }) => {
    const [copyStatus, copy] = useCopyToClipboard();
    const isUser = message.role === 'user';
    const isThinking = message.content === '...';
    const MotionDiv = motion.div;

    return (
        <MotionDiv
            layout
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
            className={`flex gap-3 w-full ${isUser ? 'justify-end' : 'justify-start'}`}
        >
            {!isUser && (
                <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center flex-shrink-0 self-start">
                    <Sparkle size={20} className="text-primary"/>
                </div>
            )}
             <div className="max-w-xl flex flex-col w-full">
                <div className={`p-4 rounded-xl text-sm ${isUser ? 'bg-primary text-primary-foreground' : 'bg-card border'}`}>
                    {isThinking ? (
                        <div className="flex items-center gap-2">
                             <div className="w-2 h-2 bg-current rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                             <div className="w-2 h-2 bg-current rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                             <div className="w-2 h-2 bg-current rounded-full animate-bounce"></div>
                        </div>
                    ) : (
                        <>
                            <div className={`
                                    prose prose-sm dark:prose-invert max-w-none
                                    prose-headings:font-display prose-headings:font-bold prose-headings:text-foreground
                                    prose-p:text-foreground/90 prose-p:leading-relaxed
                                    prose-strong:text-foreground prose-strong:font-semibold
                                    prose-ul:my-2 prose-li:my-0.5
                                    prose-code:bg-muted prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-code:font-mono prose-code:text-sm
                                    prose-pre:bg-muted prose-pre:p-3 prose-pre:rounded-lg
                                    ${message.isStreaming ? 'typing-cursor' : ''}
                                `}>
                                <ReactMarkdown 
                                    remarkPlugins={[remarkGfm]}
                                    components={{
                                        table: ({node, ...props}) => <div className="overflow-x-auto my-4 border rounded-lg"><table {...props} className="w-full text-sm text-left" /></div>,
                                        thead: ({node, ...props}) => <thead {...props} className="bg-muted/50 text-xs uppercase font-semibold" />,
                                        th: ({node, ...props}) => <th {...props} className="px-4 py-2 border-b border-border" />,
                                        td: ({node, ...props}) => <td {...props} className="px-4 py-2 border-b border-border/50" />,
                                        a: ({node, ...props}) => <a {...props} className="text-primary hover:underline font-medium" target="_blank" rel="noopener noreferrer" />,
                                    }}
                                >
                                    {message.content}
                                </ReactMarkdown>
                            </div>
                            {message.chartSuggestion && <ChartPreview suggestion={message.chartSuggestion} />}
                        </>
                    )}
                </div>

                 {!isThinking && !isUser && (
                    <div className="mt-2 flex items-center justify-end">
                        <Tooltip content={copyStatus === 'success' ? 'Copied!' : 'Copy response'}>
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground" onClick={() => copy(message.content)}>
                                {copyStatus === 'success' ? <Check size={16} className="text-green-500" /> : <Copy size={16} />}
                            </Button>
                        </Tooltip>
                    </div>
                )}
            </div>
             {isUser && (
                <div className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center flex-shrink-0 self-start">
                    <User size={20} className="text-secondary-foreground"/>
                </div>
            )}
        </MotionDiv>
    );
};

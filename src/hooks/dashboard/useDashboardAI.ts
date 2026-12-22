import { Dispatch, SetStateAction } from 'react';
import _ from 'lodash';
import { v4 as newId } from 'uuid';
import {
    DashboardPage, WidgetState, Pill, CrossFilterState, ControlFilterState,
    AIConfig, AiChatMessage, ChatContext, Story, User, Field, Insight, InsightStatus, InsightType,
    AdvancedAnalysisResult, StoryTone, AiWidgetSuggestion, AiDashboardSuggestion, PredictiveModelResult,
    AggregationType, FieldType, FilterCondition, StoryPage, Workspace, TransformationType, DataContextProps, DashboardDefaults
} from '../../utils/types';
import { widgetFromSuggestion } from '../../utils/widgetSuggestion';
import { processWidgetData } from '../../utils/dataProcessing/widgetProcessor';
import * as aiService from '../../services/aiService';
import { notificationService } from '../../services/notificationService';
import { ModalManager } from '../../hooks/useModalManager';


const NOT_CONNECTED = 'Connect AI in Settings first.';

interface DashboardAIOptions {
    activePage: DashboardPage | undefined;
    workspaces: Workspace[];
    selectedWidgetIds: string[];
    widgets: WidgetState[];
    globalFilters: Pill[];
    crossFilter: CrossFilterState;
    controlFilters: ControlFilterState;
    dataContext: DataContextProps;
    aiConfig: AIConfig | null;
    aiChatHistory: AiChatMessage[];
    setAiChatHistory: Dispatch<SetStateAction<AiChatMessage[]>>;
    modalManager: ModalManager;
    deselectAllWidgets: () => void;
    /** Saves the story, then opens it. */
    createStory: (draft: Partial<Story>) => Promise<void>;
    setView: (view: any, options?: any) => void;
    currentUser: User | null;
    addGlobalFilter: (pill: Omit<Pill, 'id'>) => void;
    setInsights: Dispatch<SetStateAction<Insight[]>>;
    setLoadingState: (state: { isLoading: boolean; message: string; }) => void;
    addNewPage: (template?: Partial<DashboardPage>) => string | null;
    saveWidget: (widget: WidgetState) => string | null;
    setPredictiveModels: Dispatch<SetStateAction<PredictiveModelResult[]>>;
    activePageId: string | null;
    dashboardDefaults: DashboardDefaults;
}

export const useDashboardAI = ({
    activePage, workspaces, selectedWidgetIds, widgets, globalFilters, crossFilter, controlFilters, dataContext, aiConfig,
    aiChatHistory, setAiChatHistory, modalManager, deselectAllWidgets, createStory, setView, currentUser,
    addGlobalFilter, setInsights, setLoadingState, addNewPage, saveWidget, setPredictiveModels, activePageId, dashboardDefaults,
}: DashboardAIOptions) => {
    const { blendedFields, activeDataset } = dataContext;

    const readWidget = (widget: WidgetState) =>
        processWidgetData(dataContext.getWidgetDataset(widget).rows, widget, globalFilters, crossFilter, dataContext.parameters, controlFilters);

    // Helper to detect if message is requesting chart creation or visualization
    const isChartRequest = (message: string): boolean => {
        const lowerMessage = message.toLowerCase();

        // Direct chart creation keywords
        const creationKeywords = ['create', 'show', 'plot', 'display', 'visualize', 'generate', 'make', 'build', 'draw'];
        const chartTypes = ['chart', 'bar chart', 'line chart', 'pie chart', 'scatter', 'table', 'graph', 'histogram'];
        const hasDirectChartRequest = creationKeywords.some(kw => lowerMessage.includes(kw)) &&
            chartTypes.some(ct => lowerMessage.includes(ct));

        // Implicit visualization patterns (questions that naturally need charts)
        const visualizationPatterns = [
            /trend.*over time/i,           // "trend over time"
            /how (?:does|do|is|are).*trend/i,  // "how does X trend"
            /compare.*(?:by|across|between)/i, // "compare X by Y"
            /breakdown.*by/i,               // "breakdown by category"
            /distribution of/i,             // "distribution of"
            /over time/i,                   // "over time" (implies time series)
            /by (?:month|quarter|year|week|day)/i, // temporal grouping
            /top \d+/i,                     // "top 10 products"
            /(?:sales|revenue|profit|quantity).*by.*(?:city|region|category|product)/i // common analytical patterns
        ];

        const hasVisualizationPattern = visualizationPatterns.some(pattern => pattern.test(message));

        return hasDirectChartRequest || hasVisualizationPattern;
    };

    const sendAiChatMessage = async (message: string, context?: ChatContext) => {
        if (!aiConfig) { notificationService.error(NOT_CONNECTED); return; }

        let fullContextMessage = message;
        if (context) {
            const widget = widgets.find(w => w.id === context.widgetId);
            if (widget) {
                const data = readWidget(widget);
                fullContextMessage = `In the context of the widget titled "${widget.title}", which is a ${widget.chartType} chart, answer the following question: ${message}.\n\nWidget Data Summary:\n${JSON.stringify(data, null, 2).substring(0, 1500)}`;
            }
        }

        const userMessage: AiChatMessage = { id: newId(), role: 'user', content: message, widgetContext: context ? { widgetId: context.widgetId, widgetTitle: widgets.find(w => w.id === context.widgetId)?.title || '' } : undefined };
        const thinkingMessage: AiChatMessage = { id: newId(), role: 'assistant', content: '...', isStreaming: true };

        setAiChatHistory(prev => [...prev, userMessage, thinkingMessage]);

        const historyForAi = [...aiChatHistory, { ...userMessage, content: fullContextMessage }];
        const allFields = blendedFields.dimensions.concat(blendedFields.measures);
        const dataSample = dataContext.getSampleRows(5);

        // Detect if this is a chart creation request
        if (isChartRequest(message) && !context) {
            try {
                // Use structured response for chart generation
                const response = await aiService.getChatResponse(aiConfig, historyForAi, allFields, dataSample);
                const aiMessage: AiChatMessage = {
                    id: thinkingMessage.id,
                    role: 'assistant',
                    content: response.content || 'Here is the chart you requested.',
                    chartSuggestion: response.chartSuggestion,
                    followUpSuggestions: response.followUpSuggestions,
                    isStreaming: false
                };
                setAiChatHistory(prev => prev.map(m => m.id === thinkingMessage.id ? aiMessage : m));
            } catch (e) {
                const errorMessage: AiChatMessage = { id: thinkingMessage.id, role: 'assistant', content: `Error: ${(e as Error).message}` };
                setAiChatHistory(prev => prev.map(m => m.id === thinkingMessage.id ? errorMessage : m));
            }
        } else {
            // Use streaming for general conversation
            try {
                let fullResponse = '';
                const stream = aiService.getChatResponseStream(aiConfig, historyForAi, allFields, dataSample);
                for await (const chunk of stream) {
                    fullResponse += chunk;
                    setAiChatHistory(prev => prev.map(m => m.id === thinkingMessage.id ? { ...m, content: fullResponse } : m));
                }
                setAiChatHistory(prev => prev.map(m => m.id === thinkingMessage.id ? { ...m, isStreaming: false } : m));
            } catch (e) {
                const errorMessage: AiChatMessage = { id: newId(), role: 'assistant', content: `Error: ${(e as Error).message}` };
                setAiChatHistory(prev => prev.filter(m => m.id !== thinkingMessage.id).concat(errorMessage));
            }
        }
    };

    const handleNlpFilterQuery = async (query: string) => {
        if (!aiConfig) { notificationService.error(NOT_CONNECTED); return; }
        setLoadingState({ isLoading: true, message: 'Parsing your request with AI...' });
        try {
            const allFields = [...blendedFields.dimensions, ...blendedFields.measures];
            const result = await aiService.getNlpFilter(aiConfig, query, allFields);

            if (result.type === 'UNAMBIGUOUS' && result.unambiguousResult) {
                const { fieldName, condition, values } = result.unambiguousResult;
                const field = allFields.find(f => f.simpleName === fieldName);
                if (field) {
                    addGlobalFilter({
                        name: field.name,
                        simpleName: field.simpleName,
                        type: field.type,
                        aggregation: field.type === FieldType.MEASURE ? AggregationType.SUM : AggregationType.COUNT,
                        filter: { condition, values },
                    });
                    notificationService.success(`Filter added for "${field.simpleName}".`);
                }
            } else if (result.type === 'AMBIGUOUS' && result.ambiguousResult) {
                modalManager.openNlpDisambiguationModal(result.ambiguousResult.term, result.ambiguousResult.possibleFields);
            } else {
                notificationService.info("Couldn't find a filter in your request. Try something like 'show sales in the east region'.");
            }
        } catch (error) {
            notificationService.error(`AI filter parsing failed: ${(error as Error).message}`);
        } finally {
            setLoadingState({ isLoading: false, message: '' });
        }
    };

    const resolveNlpAmbiguity = (term: string, fieldSimpleName: string) => {
        modalManager.closeNlpDisambiguationModal();
        const allFields = [...blendedFields.dimensions, ...blendedFields.measures];
        const field = allFields.find(f => f.simpleName === fieldSimpleName);
        if (field) {
            addGlobalFilter({
                name: field.name,
                simpleName: field.simpleName,
                type: field.type,
                aggregation: field.type === FieldType.MEASURE ? AggregationType.SUM : AggregationType.COUNT,
                filter: { condition: FilterCondition.IS_ONE_OF, values: [term] },
            });
            notificationService.success(`Filter added for "${field.simpleName}".`);
        }
    };

    const generateNewInsights = async () => {
        if (!aiConfig) { notificationService.error(NOT_CONNECTED); return; }
        setLoadingState({ isLoading: true, message: 'Generating insights...' }); // Added loading state
        try {
            const allFields = [...blendedFields.dimensions, ...blendedFields.measures];
            const simpleFields = allFields.map(f => ({ name: f.simpleName, type: f.type }));
            const dataSample = dataContext.getSampleRows(50);

            const proactiveResults = await aiService.getProactiveInsights(aiConfig, simpleFields, dataSample);

            const newInsights: Insight[] = proactiveResults.map(pi => ({
                id: newId(),
                // Handle both lowercase and capitalized field names from AI
                title: pi.title || (pi as any).Title || 'Untitled Insight',
                description: pi.summary || (pi as any).Summary || 'No description provided',
                type: (pi.type || (pi as any).Type || 'TREND') as InsightType,
                confidence: pi.confidence || (pi as any).Confidence || 0,
                status: InsightStatus.NEW,
                dataSource: activeDataset?.name || 'Your data',
                timestamp: new Date().toISOString(),
                suggestedChartPrompt: pi.suggestedChartPrompt || (pi as any)['Suggested Chart Prompt'] || undefined
            }));

            setInsights(prev => [
                ...prev.filter(i => i.status !== InsightStatus.NEW),
                ...newInsights
            ]);
            notificationService.success(`${newInsights.length} new insights generated!`);

        } catch (e) {
            notificationService.error(`Failed to generate insights: ${(e as Error).message}`);
        } finally {
            setLoadingState({ isLoading: false, message: '' });
        }
    };

    const updateInsightStatus = (id: string, status: InsightStatus) => {
        setInsights(prev => prev.map(i => i.id === id ? { ...i, status } : i));
    };

    const exploreInsight = (prompt: string) => {
        modalManager.setWidgetEditorAIPrompt(prompt);
        modalManager.setEditingWidgetState({
            id: 'new',
            title: 'New AI Widget',
            chartType: dashboardDefaults.chartType,
            displayMode: dashboardDefaults.chartType === 'Table' ? 'table' : 'chart',
            shelves: { columns: [], rows: [], values: [], filters: [] },
            subtotalSettings: { rows: false, columns: false, grandTotal: true },
            colorPalette: dashboardDefaults.colorPalette,
            pageId: activePageId || '',
            configuration: {},
            layouts: {},
        });
        modalManager.openWidgetEditorModal();
    };

    const runAdvancedAnalysis = async (widgetId: string, analysisType: 'ANOMALY_DETECTION' | 'KEY_INFLUENCERS' | 'CLUSTERING') => {
        if (!aiConfig) { notificationService.error(NOT_CONNECTED); return; }
        if (!activePage) return;
        const widget = activePage.widgets.find(w => w.id === widgetId);
        if (!widget) return;
        // Open modal in loading state immediately
        const title = `${{ ANOMALY_DETECTION: 'Unusual values', KEY_INFLUENCERS: 'What drives it', CLUSTERING: 'Groups' }[analysisType]}: ${widget.title}`;
        modalManager.openAdvancedAnalysisModal(null, title);

        try {
            const data = readWidget(widget);
            if (data.type === 'chart' || data.type === 'kpi' || data.type === 'table') {
                const result = await aiService.getAiAdvancedAnalysis(aiConfig, analysisType, widget, data);
                modalManager.openAdvancedAnalysisModal(result, title);
            } else {
                modalManager.closeAdvancedAnalysisModal();
                notificationService.info(`Analysis for widget type '${data.type}' is not supported.`);
            }
        } catch (e) {
            modalManager.closeAdvancedAnalysisModal();
            notificationService.error(`Advanced analysis failed: ${(e as Error).message}`);
        }
    };

    const getWidgetAnalysisText = async (widget: WidgetState, tone: StoryTone = 'Executive'): Promise<string | null> => {
        if (!aiConfig) { notificationService.error(NOT_CONNECTED); return null; }
        setLoadingState({ isLoading: true, message: `Analyzing "${widget.title}"...` });
        try {
            const data = readWidget(widget);
            if (data.type === 'loading' || data.type === 'nodata' || data.type === 'sankey' || data.type === 'heatmap') {
                notificationService.info(`AI analysis for this widget type is not yet supported.`);
                return null;
            }
            return await aiService.getAiWidgetAnalysis(aiConfig, widget.title, widget.chartType, data as any, tone);
        } catch (e) {
            notificationService.error(`Widget analysis failed: ${(e as Error).message}`);
            return null;
        } finally {
            setLoadingState({ isLoading: false, message: '' });
        }
    };

    const runWidgetAnalysis = async (widget: WidgetState, tone: StoryTone = 'Executive') => {
        if (!aiConfig) { notificationService.error(NOT_CONNECTED); return; }
        // Open modal in loading state immediately
        modalManager.openAdvancedAnalysisModal(null, `Summary: ${widget.title}`);

        try {
            const data = readWidget(widget);
            if (data.type === 'loading' || data.type === 'nodata' || data.type === 'sankey' || data.type === 'heatmap') {
                modalManager.closeAdvancedAnalysisModal();
                notificationService.info(`AI analysis for this widget type is not yet supported.`);
                return;
            }

            const analysisText = await aiService.getAiWidgetAnalysis(aiConfig, widget.title, widget.chartType, data as any, tone);

            const result: AdvancedAnalysisResult = {
                title: `Summary: ${widget.title}`,
                summary: analysisText.split('\n\n')[0] || 'Analysis complete.',
                details: [{ heading: 'Key Observations', content: analysisText }]
            };
            modalManager.openAdvancedAnalysisModal(result, `Summary: ${widget.title}`);

        } catch (e) {
            modalManager.closeAdvancedAnalysisModal();
            notificationService.error(`Analysis failed: ${(e as Error).message}`);
        }
    };

    const createWidgetFromSuggestionObject = (suggestion: AiWidgetSuggestion, extraFields: Field[] = []): WidgetState =>
        widgetFromSuggestion(suggestion, [...blendedFields.dimensions, ...blendedFields.measures, ...extraFields], dashboardDefaults);

    const generateStoryFromInsights = async (insights: Insight[]) => {
        if (!aiConfig) { notificationService.error(NOT_CONNECTED); return; }
        setLoadingState({ isLoading: true, message: 'Generating story from insights...' });
        setView('insightHub');
        try {
            const storyPages: StoryPage[] = [];
            const allFields = [...blendedFields.dimensions, ...blendedFields.measures];

            for (const insight of insights) {
                const chatHistory: AiChatMessage[] = [{ id: '1', role: 'user', content: `Generate a visualization for: ${insight.suggestedChartPrompt}` }];
                const { chartSuggestion } = await aiService.getChatResponse(aiConfig, chatHistory, allFields, dataContext.getSampleRows(5));

                if (chartSuggestion) {
                    const newWidget = createWidgetFromSuggestionObject(chartSuggestion);
                    saveWidget(newWidget);
                    storyPages.push({
                        id: newId(),
                        type: 'insight',
                        title: insight.title,
                        widgetId: newWidget.id,
                        annotation: `**${insight.title}**\n\n${insight.description}`,
                        presenterNotes: ''
                    });
                }
            }

            if (storyPages.length === 0) {
                notificationService.info("Could not generate any visualizations from the insights.");
                return;
            }

            await createStory({
                title: "AI Generated Story from Insights",
                description: `A story automatically generated on ${new Date().toLocaleDateString()} based on proactive data insights.`,
                author: currentUser?.name || 'AI Assistant',
                pages: storyPages
            });
            notificationService.success(`Successfully generated story!`);

        } catch (e) {
            notificationService.error(`Failed to generate story from insights: ${(e as Error).message}`);
        } finally {
            setLoadingState({ isLoading: false, message: '' });
        }
    };

    const generateStoryFromPage = async (pageId: string, title: string, tone: StoryTone) => {
        if (!aiConfig) { notificationService.error(NOT_CONNECTED); return; }
        const page = workspaces.flatMap(ws => ws.pages).find(p => p.id === pageId);
        if (!page || page.widgets.length === 0) {
            notificationService.info('Selected page has no widgets to create a story from.');
            return;
        }
        setLoadingState({ isLoading: true, message: 'Generating story with AI...' });
        try {
            const storyPages: StoryPage[] = [];
            for (const widget of page.widgets) {
                const data = readWidget(widget);
                if (data.type === 'chart' || data.type === 'kpi' || data.type === 'table') {
                    const annotation = await aiService.getAiWidgetAnalysis(aiConfig, widget.title, widget.chartType, data, tone);
                    storyPages.push({
                        id: newId(),
                        type: 'insight',
                        title: `Insight from ${widget.title}`,
                        widgetId: widget.id,
                        annotation: annotation || `Analysis of ${widget.title}.`,
                        presenterNotes: ''
                    });
                }
            }

            if (storyPages.length === 0) {
                notificationService.info("No widgets on this page were suitable for AI analysis.");
                return;
            }

            await createStory({
                title,
                description: `A story automatically generated from the '${page.name}' dashboard on ${new Date().toLocaleDateString()}.`,
                author: currentUser?.name || 'AI Assistant',
                pages: storyPages
            });
            notificationService.success(`Successfully generated "${title}"!`);
        } catch (e) {
            notificationService.error(`Failed to generate story: ${(e as Error).message}`);
        } finally {
            setLoadingState({ isLoading: false, message: '' });
        }
    };

    const handleGenerateAiDashboard = async () => {
        modalManager.closeAiInsightStarterModal();
        if (!aiConfig) { notificationService.error(NOT_CONNECTED); return; }
        if (dataContext.dataSources.size === 0) {
            notificationService.error('Please add a data source first.');
            return;
        }

        setLoadingState({ isLoading: true, message: 'AI is analyzing your data...' });

        try {
            const allFields = [...blendedFields.dimensions, ...blendedFields.measures];
            const simpleFields = allFields.map(f => ({ name: f.simpleName, type: f.type }));
            const dataSample = dataContext.getSampleRows(20);
            setLoadingState({ isLoading: true, message: 'Generating insights and visualizations...' });

            const suggestion: AiDashboardSuggestion = await aiService.generateAiDashboard(aiConfig, simpleFields, dataSample);

            setLoadingState({ isLoading: true, message: 'Building your new dashboard...' });

            const source = activeDataset?.sources[0];
            if (source && suggestion.calculatedFields?.length) {
                await dataContext.applyTransformations(source.id, [
                    ...dataContext.getTransformationsForSource(source.id),
                    ...suggestion.calculatedFields.map(({ fieldName, formula }) => ({
                        id: newId(), type: TransformationType.CREATE_CALCULATED_FIELD, payload: { fieldName, formula },
                    })),
                ]);
            }
            const calculated: Field[] = (suggestion.calculatedFields || []).map(({ fieldName }) => ({
                name: `${source?.name}.${fieldName}`, simpleName: fieldName, type: FieldType.MEASURE, isCalculated: true,
            }));

            const resolvedWidgets: WidgetState[] = suggestion.page.widgets.map((w, index) => {
                const newWidget = createWidgetFromSuggestionObject(w, calculated);
                return { ...newWidget, id: `widget-${index}` };
            });

            const remappedLayouts = _.mapValues(suggestion.page.layouts, layout =>
                layout.map((item, index) => ({ ...item, i: `widget-${index}` }))
            );

            addNewPage({
                name: suggestion.page.name,
                widgets: resolvedWidgets,
                layouts: remappedLayouts,
            });

            notificationService.success("Your new AI-generated dashboard is ready!");
        } catch (e) {
            notificationService.error(`AI dashboard generation failed: ${(e as Error).message}`);
        } finally {
            setLoadingState({ isLoading: false, message: '' });
        }
    };

    const addPredictiveModel = (model: PredictiveModelResult) => {
        setPredictiveModels(prev => [...prev, model]);
    };

    const discussSelectedWithAI = async () => {
        if (!activePage || selectedWidgetIds.length === 0) return;
        const widgetsToDiscuss = activePage.widgets.filter(w => selectedWidgetIds.includes(w.id));

        let prompt = `I have selected ${widgetsToDiscuss.length} widgets from my dashboard. Please provide a combined analysis and find any interesting correlations or insights between them.\n\nHere are the summaries:\n\n`;

        for (const widget of widgetsToDiscuss) {
            const data = readWidget(widget);
            let dataSummary = 'Data not available for summary.';
            if (data.type === 'chart') {
                dataSummary = JSON.stringify({ labels: data.labels.slice(0, 5), datasets: data.datasets.map((d: any) => ({ label: d.label, data: d.data.slice(0, 5) })) }).substring(0, 500);
            } else if (data.type === 'table') {
                dataSummary = JSON.stringify(data.rows.slice(0, 5).map((r: any) => r.values)).substring(0, 500);
            }
            prompt += `--- Widget: "${widget.title}" (${widget.chartType}) ---\nData Sample: ${dataSummary}...\n\n`;
        }

        sendAiChatMessage(prompt);
        modalManager.openChatModal();
        deselectAllWidgets();
    };

    const addSelectedToStory = async () => {
        if (!activePage || selectedWidgetIds.length === 0) return;
        const widgetsToAdd = activePage.widgets.filter(w => selectedWidgetIds.includes(w.id));

        await createStory({
            title: `Story from ${activePage.name}`,
            description: `A story created from ${widgetsToAdd.length} selected widgets.`,
            author: currentUser?.name || 'User',
            pages: widgetsToAdd.map(widget => ({
                id: newId(),
                type: 'insight',
                title: `Insight from ${widget.title}`,
                widgetId: widget.id,
                annotation: `*Analysis for ${widget.title}...*`,
                presenterNotes: ''
            }))
        });
        deselectAllWidgets();
        notificationService.success(`New story created with ${widgetsToAdd.length} widgets.`);
    };

    return {
        sendAiChatMessage,
        handleNlpFilterQuery,
        resolveNlpAmbiguity,
        generateNewInsights,
        updateInsightStatus,
        exploreInsight,
        runAdvancedAnalysis,
        getWidgetAnalysisText,
        runWidgetAnalysis,
        generateStoryFromInsights,
        generateStoryFromPage,
        handleGenerateAiDashboard,
        addPredictiveModel,
        discussSelectedWithAI,
        addSelectedToStory,
        createWidgetFromSuggestionObject,
        inspectInsight: async (insight: Insight) => {
            if (!aiConfig) { notificationService.error(NOT_CONNECTED); return; }
            setLoadingState({ isLoading: true, message: 'Generating widget from insight...' });
            try {
                const suggestion = await aiService.getWidgetFromPrompt(aiConfig, insight.suggestedChartPrompt, [...blendedFields.dimensions, ...blendedFields.measures]);
                if (suggestion) {
                    const newWidget = createWidgetFromSuggestionObject(suggestion);
                    saveWidget(newWidget);
                    setView('dashboard');
                    notificationService.success('Insight added to dashboard!');
                } else {
                    notificationService.error('Failed to generate widget from insight.');
                }
            } catch (error) {
                console.error("Error inspecting insight:", error);
                notificationService.error('An error occurred while inspecting the insight.');
            } finally {
                setLoadingState({ isLoading: false, message: '' });
            }
        }
    };
};

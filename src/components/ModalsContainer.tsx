import { ComponentType, FC, lazy, Suspense } from 'react';
import { DATA_FILES } from './data/FileDrop';
import { useDashboard } from '../contexts/DashboardProvider';
import { ErrorBoundary } from './common/ErrorBoundary';


/** Each dialog is downloaded and mounted when it opens, so closed ones cost nothing and always start fresh.
 *  One that breaks says so in its own box, and the page behind it stays.
 *  Each one waits by itself: with one wait for all, the dialog below would vanish and lose the focus. */
const modal = <Name extends string, Props>(load: () => Promise<Record<Name, ComponentType<Props>>>, name: Name): FC<any> => {
    const Modal = lazy<ComponentType<any>>(async () => ({ default: (await load())[name] as ComponentType<any> }));
    return props => <ErrorBoundary onClose={props.onClose}><Suspense fallback={null}><Modal {...props} /></Suspense></ErrorBoundary>;
};

const FilterConfigModal = modal(() => import('./modals/FilterConfigModal'), 'FilterConfigModal');
const SelectFieldForFilterModal = modal(() => import('./modals/SelectFieldForFilterModal'), 'SelectFieldForFilterModal');
const AddFieldModal = modal(() => import('./modals/AddFieldModal'), 'AddFieldModal');
const ValueFormatModal = modal(() => import('./modals/ValueFormatModal'), 'ValueFormatModal');
const ConfirmationModal = modal(() => import('./modals/ConfirmationModal'), 'ConfirmationModal');
const ParameterModal = modal(() => import('./modals/ParameterModal'), 'ParameterModal');
const InputModal = modal(() => import('./modals/InputModal'), 'InputModal');
const AddControlModal = modal(() => import('./modals/AddControlModal'), 'AddControlModal');
const TemplatePreviewModal = modal(() => import('./modals/TemplatePreviewModal'), 'TemplatePreviewModal');
const CommentThreadModal = modal(() => import('./modals/CommentThreadModal'), 'CommentThreadModal');
const SplitColumnModal = modal(() => import('./modals/SplitColumnModal'), 'SplitColumnModal');
const MergeColumnsModal = modal(() => import('./modals/MergeColumnsModal'), 'MergeColumnsModal');
const MarkUpModal = modal(() => import('./modals/MarkUpModal'), 'MarkUpModal');
const UnpivotModal = modal(() => import('./modals/UnpivotModal'), 'UnpivotModal');
const FilterRowsModal = modal(() => import('./modals/FilterRowsModal'), 'FilterRowsModal');
const FieldMappingModal = modal(() => import('./modals/FieldMappingModal'), 'FieldMappingModal');
const CommandPaletteModal = modal(() => import('./modals/CommandPaletteModal'), 'CommandPaletteModal');
const AdvancedAnalysisModal = modal(() => import('./modals/AdvancedAnalysisModal'), 'AdvancedAnalysisModal');
const AddToStoryModal = modal(() => import('./modals/AddToStoryModal'), 'AddToStoryModal');
const CreateTemplateModal = modal(() => import('./modals/CreateTemplateModal'), 'CreateTemplateModal');
const PerformanceAnalyzerModal = modal(() => import('./modals/PerformanceAnalyzerModal'), 'PerformanceAnalyzerModal');
const DataLineageModal = modal(() => import('./modals/DataLineageModal'), 'DataLineageModal');
const ChatModal = modal(() => import('./modals/ChatModal'), 'ChatModal');
const PageFiltersModal = modal(() => import('./modals/PageFiltersModal'), 'PageFiltersModal');
const WhatIfAnalysisModal = modal(() => import('./modals/WhatIfAnalysisModal'), 'WhatIfAnalysisModal');
const ExplainModal = modal(() => import('./modals/ExplainModal'), 'ExplainModal');
const GenerateStoryModal = modal(() => import('./modals/GenerateStoryModal'), 'GenerateStoryModal');
const FocusWidgetModal = modal(() => import('./modals/FocusWidgetModal'), 'FocusWidgetModal');
const AiInsightStarterModal = modal(() => import('./modals/AiInsightStarterModal'), 'AiInsightStarterModal');
const AddDataSourceModal = modal(() => import('./modals/AddDataSourceModal'), 'AddDataSourceModal');
const DataSourceConnectionModal = modal(() => import('./modals/DataSourceConnectionModal'), 'DataSourceConnectionModal');
const WidgetEditorModal = modal(() => import('./modals/WidgetEditorModal'), 'WidgetEditorModal');
const NlpDisambiguationModal = modal(() => import('./modals/NlpDisambiguationModal'), 'NlpDisambiguationModal');

export const ModalsContainer: FC = () => {
    const {
        filterConfigModalState,
        isWidgetEditorModalOpen,
        isPerformanceAnalyzerOpen,
        dataLineageModalState,
        focusedWidgetId,
        closeFilterConfigModal,
        isPageFiltersModalOpen,
        closePageFiltersModal,
        selectFieldModalState,
        closeSelectFieldModal,
        isChatModalOpen,
        closeChatModal,
        addFieldModalState,
        closeAddFieldModal,
        valueFormatModalState,
        closeValueFormatModal,
        confirmationModalState,
        closeConfirmationModal,
        isParameterModalOpen,
        closeParameterModal,
        inputModalState,
        closeInputModal,
        isAddControlModalOpen,
        closeAddControlModal,
        templatePreviewModalState,
        closeTemplatePreviewModal,
        activeComment,
        splitColumnModalState,
        closeSplitColumnModal,
        mergeColumnsModalState,
        closeMergeColumnsModal,
        filterRowsModalState, unpivotRequest, setUnpivotRequest,
        closeFilterRowsModal,
        fieldMappingModalState,
        closeFieldMappingModal,
        isCommandPaletteOpen,
        closeCommandPalette,
        advancedAnalysisModalState,
        closeAdvancedAnalysisModal,
        addToStoryModalState,
        closeAddToStoryModal,
        createTemplateModalState,
        closeCreateTemplateModal,
        whatIfConfigModalState,
        closeWhatIfConfigModal,
        explainRequest, setExplainRequest, markUpRequest, setMarkUpRequest,
        isGenerateStoryModalOpen,
        closeGenerateStoryModal,
        isAiInsightStarterModalOpen,
        closeAiInsightStarterModal,
        handleGenerateAiDashboard,
        handleImportDashboard, 
        importInputRef,
        isAddDataSourceModalOpen,
        closeAddDataSourceModal,
        dataSourceConnectionModalState,
        closeDataSourceConnectionModal,
        nlpDisambiguationModalState,
        closeNlpDisambiguationModal,
        resolveNlpAmbiguity,
        closeWidgetEditorModal, closePerformanceAnalyzer, closeDataLineageModal, setFocusedWidgetId, closeComment,
    } = useDashboard();

    return (
        <>
        <>
            {isWidgetEditorModalOpen && <WidgetEditorModal onClose={closeWidgetEditorModal} />}
            {filterConfigModalState.isOpen && <FilterConfigModal 
                 isOpen={filterConfigModalState.isOpen}
                 onClose={closeFilterConfigModal}
                 pill={filterConfigModalState.pill}
                 onSave={filterConfigModalState.onSave || (() => {})}
                 onBack={filterConfigModalState.onBack}
            />}
            {isPageFiltersModalOpen && <PageFiltersModal isOpen={isPageFiltersModalOpen} onClose={closePageFiltersModal} />}
            {selectFieldModalState.isOpen && <SelectFieldForFilterModal isOpen={selectFieldModalState.isOpen} onClose={closeSelectFieldModal} />}
            {isChatModalOpen && <ChatModal isOpen={isChatModalOpen} onClose={closeChatModal} />}
            {addFieldModalState.isOpen && <AddFieldModal 
                isOpen={addFieldModalState.isOpen}
                onClose={closeAddFieldModal}
                sourceId={addFieldModalState.sourceId}
                initialStep={addFieldModalState.initialStep}
            />}
            {valueFormatModalState.isOpen && <ValueFormatModal 
                isOpen={valueFormatModalState.isOpen}
                onClose={closeValueFormatModal}
                pill={valueFormatModalState.pill}
                onSave={valueFormatModalState.onSave || (() => {})}
            />}
            {confirmationModalState?.isOpen && <ConfirmationModal 
                isOpen={!!confirmationModalState?.isOpen}
                onClose={closeConfirmationModal}
                title={confirmationModalState?.title || ''}
                message={confirmationModalState?.message || ''}
                onConfirm={confirmationModalState?.onConfirm || (() => {})}
                confirmLabel={confirmationModalState?.confirmLabel}
                cancelLabel={confirmationModalState?.cancelLabel}
                onCancel={confirmationModalState?.onCancel}
            />}
            {isParameterModalOpen && <ParameterModal isOpen={isParameterModalOpen} onClose={closeParameterModal} />}
            {inputModalState?.isOpen && <InputModal
                isOpen={!!inputModalState?.isOpen}
                onClose={closeInputModal}
                title={inputModalState?.title || ''}
                message={inputModalState?.message}
                inputLabel={inputModalState?.inputLabel || ''}
                initialValue={inputModalState?.initialValue}
                onConfirm={inputModalState?.onConfirm || (() => {})}
                inputType={inputModalState?.inputType}
                actionLabel={inputModalState?.actionLabel}
            />}
            {isAddControlModalOpen && <AddControlModal isOpen={isAddControlModalOpen} onClose={closeAddControlModal} />}
            {templatePreviewModalState.isOpen && <TemplatePreviewModal
                isOpen={templatePreviewModalState.isOpen}
                onClose={closeTemplatePreviewModal}
                template={templatePreviewModalState.template}
            />}
            {fieldMappingModalState.isOpen && <FieldMappingModal 
                isOpen={fieldMappingModalState.isOpen}
                onClose={closeFieldMappingModal}
                template={fieldMappingModalState.template}
                onBack={fieldMappingModalState.onBack}
            />}
            {isCommandPaletteOpen && <CommandPaletteModal isOpen={isCommandPaletteOpen} onClose={closeCommandPalette} />}
            {activeComment && <CommentThreadModal key={activeComment.id} comment={activeComment} onClose={closeComment} />}
            {splitColumnModalState?.isOpen && <SplitColumnModal
                isOpen={splitColumnModalState?.isOpen ?? false}
                onClose={closeSplitColumnModal}
                field={splitColumnModalState?.field || null}
                onConfirm={splitColumnModalState?.onConfirm || (() => {})}
            />}
            {mergeColumnsModalState && <MergeColumnsModal {...mergeColumnsModalState} onClose={closeMergeColumnsModal} />}
            {unpivotRequest && <UnpivotModal {...unpivotRequest} onClose={() => setUnpivotRequest(null)} />}
            {filterRowsModalState && <FilterRowsModal {...filterRowsModalState} onClose={closeFilterRowsModal} />}
            {advancedAnalysisModalState.isOpen && <AdvancedAnalysisModal
                isOpen={advancedAnalysisModalState.isOpen}
                onClose={closeAdvancedAnalysisModal}
                result={advancedAnalysisModalState.result}
                title={advancedAnalysisModalState.title}
            />}
            {addToStoryModalState.isOpen && <AddToStoryModal
                isOpen={addToStoryModalState.isOpen}
                onClose={closeAddToStoryModal}
                widgetId={addToStoryModalState.widgetId}
            />}
            {createTemplateModalState.isOpen && <CreateTemplateModal 
                isOpen={createTemplateModalState.isOpen}
                onClose={closeCreateTemplateModal}
                page={createTemplateModalState.page}
            />}
            {whatIfConfigModalState.isOpen && <WhatIfAnalysisModal 
                isOpen={whatIfConfigModalState.isOpen}
                onClose={closeWhatIfConfigModal}
                widgetId={whatIfConfigModalState.widgetId}
            />}
            {markUpRequest && <MarkUpModal request={markUpRequest} onClose={() => setMarkUpRequest(null)} />}
            {explainRequest && <ExplainModal request={explainRequest} onClose={() => setExplainRequest(null)} />}
            {isGenerateStoryModalOpen && <GenerateStoryModal 
                isOpen={isGenerateStoryModalOpen}
                onClose={closeGenerateStoryModal}
            />}
            {isAiInsightStarterModalOpen && <AiInsightStarterModal
                isOpen={isAiInsightStarterModalOpen}
                onClose={closeAiInsightStarterModal}
                onConfirm={handleGenerateAiDashboard}
            />}
            {isPerformanceAnalyzerOpen && <PerformanceAnalyzerModal onClose={closePerformanceAnalyzer} />}
            {dataLineageModalState.isOpen && <DataLineageModal onClose={closeDataLineageModal} />}
            {focusedWidgetId && <FocusWidgetModal onClose={() => setFocusedWidgetId(null)} />}
            {isAddDataSourceModalOpen && <AddDataSourceModal isOpen={isAddDataSourceModalOpen} onClose={closeAddDataSourceModal} />}
            {dataSourceConnectionModalState.isOpen && <DataSourceConnectionModal
                isOpen={dataSourceConnectionModalState.isOpen}
                onClose={closeDataSourceConnectionModal}
                connector={dataSourceConnectionModalState.connector}
            />}
            {nlpDisambiguationModalState.isOpen && <NlpDisambiguationModal
                isOpen={nlpDisambiguationModalState.isOpen}
                onClose={closeNlpDisambiguationModal}
                onResolve={resolveNlpAmbiguity}
                term={nlpDisambiguationModalState.term}
                fields={nlpDisambiguationModalState.fields}
            />}
        </>
            <input type="file" accept={DATA_FILES} onChange={(e) => handleImportDashboard(e)} ref={importInputRef} className="hidden" />
        </>
    );
};
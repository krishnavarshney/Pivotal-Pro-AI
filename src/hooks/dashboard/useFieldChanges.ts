import { v4 as newId } from 'uuid';
import {
    Confirmation, ControlFilterState, CrossFilterState, DataContextProps, DataSource, FieldType, Insight, PredictiveModelResult, Relationship, Transformation, TransformationType, UndoableState, WidgetState,
} from '../../utils/types';
import { notificationService } from '../../services/notificationService';
import { buildDatasets } from '../../utils/dataProcessing/blending';
import { createRenamer, findBrokenWidgets, findRenames, invert, Renames, renameInModel, withoutStep } from '../../utils/dataProcessing/fieldChanges';
import { applyTransformsToFields, namesAddedBy } from '../../utils/dataProcessing/transformations';

type Update<T> = (update: (current: T) => T) => void;

const count = (n: number) => `${n} widget${n === 1 ? '' : 's'}`;

/** Says which widgets are lost, or nothing when none are. */
const describeBroken = (widgets: WidgetState[]) => {
    if (widgets.length === 0) return '';
    const names = widgets.slice(0, 3).map(widget => `"${widget.title}"`).join(', ');
    return `${count(widgets.length)} will stop working: ${names}${widgets.length > 3 ? ` and ${widgets.length - 3} more` : ''}.`;
};

/** Every change to the cleaning steps goes through here, so that pages, joins and models follow the fields. */
export const useFieldChanges = ({ dataContext, state, activeWorkspaceId, rewriteHistory, setCrossFilter, setControlFilters, setPredictiveModels, setInsights, openConfirmationModal }: {
    dataContext: DataContextProps;
    state: UndoableState;
    activeWorkspaceId: string | null;
    rewriteHistory: Update<UndoableState>;
    setCrossFilter: Update<CrossFilterState>;
    setControlFilters: Update<ControlFilterState>;
    setPredictiveModels: Update<PredictiveModelResult[]>;
    setInsights: Update<Insight[]>;
    openConfirmationModal: (confirmation: Confirmation) => void;
}) => {
    const { dataSources, transformedSources, datasets, relationships, setRelationships, getTransformationsForSource } = dataContext;
    const pages = state.workspaces.find(workspace => workspace.id === activeWorkspaceId)?.pages ?? [];

    const renameInJoins = (joins: Relationship[], sourceId: string, renames: Renames): Relationship[] => joins.map(join => ({
        ...join,
        fieldA: join.sourceAId === sourceId ? renames.get(join.fieldA) ?? join.fieldA : join.fieldA,
        fieldB: join.sourceBId === sourceId ? renames.get(join.fieldB) ?? join.fieldB : join.fieldB,
    }));

    const applyRenames = (sourceId: string, renames: Renames) => {
        if (renames.size === 0) return;
        const { name, fields } = transformedSources.get(sourceId)!;
        const rename = createRenamer(renames, name);
        setRelationships(joins => renameInJoins(joins, sourceId, renames));
        // The steps are not part of undo, so every undo step gets the new name too
        rewriteHistory(entry => ({ ...entry, workspaces: entry.workspaces.map(workspace => (workspace.id === activeWorkspaceId ? { ...workspace, pages: rename(workspace.pages) } : workspace)) }));
        setCrossFilter(rename);
        setControlFilters(rename);
        setInsights(rename);
        const fieldNames = new Set([...fields.dimensions, ...fields.measures].map(field => field.name));
        for (const added of renames.values()) fieldNames.add(added);
        setPredictiveModels(models => models.map(model => renameInModel(model, renames, fieldNames)));
    };

    const save = async (sourceId: string, steps: Transformation[], renames: Renames) => {
        applyRenames(sourceId, renames);
        const isSaved = await dataContext.applyTransformations(sourceId, steps);
        if (!isSaved) applyRenames(sourceId, invert(renames));
        return isSaved;
    };

    /** Asks first when a field goes away that a widget uses. */
    const changeSteps = async (sourceId: string, steps: Transformation[]) => {
        const source = dataSources.get(sourceId)!;
        const renames = findRenames(source, getTransformationsForSource(sourceId), steps);
        const after = buildDatasets(
            new Map(transformedSources).set(sourceId, { ...source, fields: applyTransformsToFields(source, steps) }),
            renameInJoins(relationships, sourceId, renames),
        );
        const broken = describeBroken(findBrokenWidgets(pages, datasets, after, source.name, renames));
        const goOn = async () => {
            const isSaved = await save(sourceId, steps, renames);
            if (!isSaved || renames.size !== 1) return;
            const [[from, to]] = renames;
            const rename = createRenamer(renames, source.name);
            const changed = pages.flatMap(page => page.widgets).filter(widget => rename(widget) !== widget).length;
            if (changed > 0) notificationService.success(`"${from}" is now "${to}", also in ${count(changed)}.`);
        };
        if (!broken) return goOn();
        openConfirmationModal({ title: 'Change your data?', message: `${broken} You can take the step back later.`, confirmLabel: 'Go on', onConfirm: goOn });
    };

    const addTransformation = async (sourceId: string, type: TransformationType, payload: any) => {
        const { dimensions, measures } = transformedSources.get(sourceId)!.fields;
        const names = namesAddedBy(type, payload);
        const taken = names.find((name, i) => names.indexOf(name) !== i || [...dimensions, ...measures].some(field => field.name === name));
        if (taken !== undefined) {
            notificationService.error(`There is already a field called "${taken}". Choose another name.`);
            return;
        }
        if (type === TransformationType.RENAME_FIELD && names.length === 0) return;
        await changeSteps(sourceId, [...getTransformationsForSource(sourceId), { id: newId(), type, payload }]);
    };

    const removeTransformation = async (sourceId: string, id: string) => {
        const { steps, nameTaken } = withoutStep(getTransformationsForSource(sourceId), id);
        if (nameTaken !== undefined) {
            notificationService.error(`A later step made another field called "${nameTaken}". Remove that step first.`);
            return;
        }
        await changeSteps(sourceId, steps);
    };

    return {
        addTransformation,
        removeTransformation,
        addCalculatedField: (sourceId: string, fieldName: string, formula: string, fieldType: FieldType) =>
            addTransformation(sourceId, TransformationType.CREATE_CALCULATED_FIELD, { fieldName, formula, fieldType }),
        /** Never asks, because this runs while a step is being dragged. */
        reorderTransformations: async (sourceId: string, steps: Transformation[]) => {
            await save(sourceId, steps, findRenames(dataSources.get(sourceId)!, getTransformationsForSource(sourceId), steps));
        },
        /** Which widgets stop working when the source has these columns. */
        describeLossWithFields: (sourceId: string, fields: DataSource['fields']) => {
            const source = dataSources.get(sourceId)!;
            const steps = getTransformationsForSource(sourceId);
            const after = new Map(transformedSources).set(sourceId, { ...source, fields: applyTransformsToFields({ ...source, fields }, steps) });
            return describeBroken(findBrokenWidgets(pages, datasets, buildDatasets(after, relationships)));
        },
        describeLossWithout: ({ sourceId, joinIds = [] }: { sourceId?: string; joinIds?: string[] }) => {
            const sources = new Map(transformedSources);
            if (sourceId) sources.delete(sourceId);
            return describeBroken(findBrokenWidgets(pages, datasets, buildDatasets(sources, relationships.filter(join => !joinIds.includes(join.id)))));
        },
    };
};

import { ComponentPropsWithoutRef, useEffect, useRef } from 'react';
import { Command, useCommandState } from 'cmdk';

/** The search field of a list. cmdk names the marked option to a screen reader only after an arrow key, so this does it from the start. */
export const CommandInput = (props: ComponentPropsWithoutRef<typeof Command.Input>) => {
    const ref = useRef<HTMLInputElement>(null);
    useCommandState(state => `${state.value} ${state.selectedItemId}`);
    useEffect(() => {
        const marked = ref.current?.closest('[cmdk-root]')?.querySelector('[cmdk-item][aria-selected=true]');
        if (marked) ref.current?.setAttribute('aria-activedescendant', marked.id);
        else ref.current?.removeAttribute('aria-activedescendant');
    });
    return <Command.Input ref={ref} {...props} />;
};

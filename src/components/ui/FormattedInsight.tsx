import { useMemo, FC } from 'react';
import * as _ from 'lodash-es';
import { cn } from './utils';

export const FormattedInsight: FC<{ text: string, className?: string }> = ({ text, className }) => {
    const html = useMemo(() => {
        if (!text) return '';

        // Pre-process the entire text for inline elements first
        // The text can come from a file or an AI answer, so any other HTML in it is shown as text
        let processedText = _.escape(text.replace(/<br\s*\/?>/g, '\n'))
            .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
            .replace(/__(.*?)__/g, '<u>$1</u>')
            .replace(/==(.*?)(==|\n|$)/g, '<mark>$1</mark>');

        const lines = processedText.split('\n');
        let html = '';
        let inList = false;
        let listType = ''; // 'ul' or 'ol'

        lines.forEach(line => {
            // Headers
            if (line.startsWith('### ')) {
                if (inList) { html += `</${listType}>`; inList = false; }
                html += `<h3>${line.substring(4)}</h3>`;
                return;
            }
            if (line.startsWith('## ')) {
                if (inList) { html += `</${listType}>`; inList = false; }
                html += `<h2>${line.substring(3)}</h2>`;
                return;
            }
            if (line.startsWith('# ')) {
                if (inList) { html += `</${listType}>`; inList = false; }
                html += `<h1>${line.substring(2)}</h1>`;
                return;
            }

            // Lists
            const isOl = /^\s*\d+\.\s+/.test(line);
            const isUl = /^\s*[-*]\s+/.test(line);
            
            if (isUl || isOl) {
                const currentListType = isOl ? 'ol' : 'ul';
                if (!inList || currentListType !== listType) {
                    if (inList) html += `</${listType}>`;
                    html += `<${currentListType}>`;
                    inList = true;
                    listType = currentListType;
                }
                const content = line.replace(/^\s*(\d+\.|[-*])\s+/, '');
                html += `<li>${content}</li>`;
                return;
            }

            // Paragraphs
            if (inList) {
                html += `</${listType}>`;
                inList = false;
            }
            if (line.trim() !== '') {
                html += `<p>${line}</p>`;
            }
        });

        if (inList) {
            html += `</${listType}>`;
        }

        return html;
    }, [text]);
    
    return <div className={cn('rich-text', className)} dangerouslySetInnerHTML={{ __html: html }} />;
};

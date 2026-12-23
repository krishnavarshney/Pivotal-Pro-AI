import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FormattedInsight } from './FormattedInsight';

const render = (text: string) => renderToStaticMarkup(createElement(FormattedInsight, { text })).replace(/^<div[^>]*>|<\/div>$/g, '');

describe('FormattedInsight', () => {
    it('shows HTML from a file or an AI answer as text', () => {
        const html = render('Strongest: **<img src=x onerror="alert(1)">**\n- <form action=\'https://evil.example\'>');
        expect(html).toBe(
            '<p>Strongest: <strong>&lt;img src=x onerror=&quot;alert(1)&quot;&gt;</strong></p>'
            + '<ul><li>&lt;form action=&#39;https://evil.example&#39;&gt;</li></ul>',
        );
    });

    it('keeps its own formatting, <br> and ordinary signs', () => {
        expect(render('# Title\nA & B <5<br/>__u__ ==m==\n1. one')).toBe(
            '<h1>Title</h1><p>A &amp; B &lt;5</p><p><u>u</u> <mark>m</mark></p><ol><li>one</li></ol>',
        );
    });
});

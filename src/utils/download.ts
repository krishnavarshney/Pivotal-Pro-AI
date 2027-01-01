/** Backups, pages and views. */
export const WORK_FILE = '.pivotal';
export const isWorkFile = ({ name }: { name: string }) => name.toLowerCase().endsWith(WORK_FILE);

export const download = (content: BlobPart, type: string, name: string) => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([content], { type }));
    link.download = name;
    link.click();
    // Safari starts reading a little later
    setTimeout(() => URL.revokeObjectURL(link.href), 30_000);
};

/** Opens the file window of the browser. Phones grey out files with an ending they do not know, so it takes every kind. */
export const pickFile = (onFile: (file: File) => void) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.onchange = () => { if (input.files?.[0]) onFile(input.files[0]); };
    input.click();
};

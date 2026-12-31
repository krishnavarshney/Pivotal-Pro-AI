import { FC } from 'react';
import { ArrowUp } from 'lucide-react';
import './arc.css';
import styles from './DropSheets.module.css';

/** Three sheets of paper that fan out under a file, or a little when the pointer is over their `.group`. */
export const DropSheets: FC<{ isOpen?: boolean }> = ({ isOpen = false }) => (
    <span className={`arc ${styles.sheets}`} data-open={isOpen} aria-hidden="true">
        <span className={styles.sheet} data-sheet="back" />
        <span className={styles.sheet} data-sheet="side" />
        <span className={styles.sheet} data-sheet="front"><ArrowUp size={16} /></span>
    </span>
);

import 'react-grid-layout/css/styles.css';
import 'react-resizable/css/styles.css';
import { FC } from 'react';
import { DndProvider } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';
import App from './App';
import { SidebarProvider } from './components/ui/sidebar';
import { DashboardProvider } from './contexts/DashboardProvider';
import { DataProvider } from './contexts/DataProvider';

/** The app for somebody who is signed in, tries it or looks at a shared page. */
export const Workspace: FC = () => (
    <DndProvider backend={HTML5Backend}>
        <DataProvider>
            <DashboardProvider>
                <SidebarProvider>
                    <App />
                </SidebarProvider>
            </DashboardProvider>
        </DataProvider>
    </DndProvider>
);

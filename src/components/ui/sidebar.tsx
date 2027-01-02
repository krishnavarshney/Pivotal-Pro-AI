import { createContext, useContext, useState, useEffect, forwardRef, SetStateAction, ReactNode, HTMLAttributes, ButtonHTMLAttributes } from "react";
import { motion } from "motion/react"
import { cn } from "./utils"
import { Sheet, SheetContent } from "./Sheet"
import { useMediaQuery } from "../../hooks/useMediaQuery"
import { Menu, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';

const TRIGGER_ID = "open-sidebar"

// --- Context ---
type SidebarContextProps = {
  isCollapsed: boolean
  setCollapsed: (collapsed: boolean) => void
  isMobile: boolean
  isMobileOpen: boolean
  setMobileOpen: React.Dispatch<SetStateAction<boolean>>
}

const SidebarContext = createContext<SidebarContextProps | null>(null)

// --- Provider ---
export function SidebarProvider({ children }: { children: ReactNode }) {
  const isMobile = useMediaQuery("(max-width: 1023px)")
  
  const [isCollapsed, setCollapsedState] = useState(() => {
    if (typeof document === "undefined") return false
    try {
      const cookie = document.cookie.split('; ').find(row => row.startsWith(`sidebar_collapsed_state=`))
      return cookie ? cookie.split('=')[1] === 'true' : false
    } catch (e) {
      return false
    }
  })
  
  const [isMobileOpen, setMobileOpen] = useState(false)

  const setCollapsed = (collapsed: boolean) => {
      setCollapsedState(collapsed);
      if (typeof document !== "undefined") {
        document.cookie = `sidebar_collapsed_state=${collapsed}; path=/; max-age=31536000`
      }
  }

  useEffect(() => {
    if (!isMobile) {
      setMobileOpen(false)
    }
  }, [isMobile])

  return (
    <SidebarContext.Provider
      value={{ isCollapsed, setCollapsed, isMobile, isMobileOpen, setMobileOpen }}
    >
      {children}
    </SidebarContext.Provider>
  )
}

// --- Hook ---
export const useSidebar = () => {
  const context = useContext(SidebarContext)
  if (!context) {
    throw new Error("useSidebar must be used within a SidebarProvider")
  }
  return context
}

// --- Components ---

export const SidebarCollapseButton = () => {
    const { isCollapsed, setCollapsed, isMobile, setMobileOpen } = useSidebar();
    if (isMobile) {
        return (
            <button onClick={() => setMobileOpen(false)} aria-label="Close sidebar" className="w-10 h-10 rounded-md flex-shrink-0 flex items-center justify-center hover:bg-accent text-muted-foreground hover:text-foreground">
                <X size={16} />
            </button>
        );
    }
    return (
        <button onClick={() => setCollapsed(!isCollapsed)} aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} className="w-8 h-8 rounded-md flex-shrink-0 flex items-center justify-center hover:bg-accent text-muted-foreground hover:text-foreground">
            {isCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
        </button>
    )
}

export const Sidebar = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
    ({ className, children, ...props }, ref) => {
        const { isCollapsed, isMobile, isMobileOpen, setMobileOpen } = useSidebar();
        const MotionDiv = motion.div as any;

        if (isMobile) {
            return (
                <Sheet open={isMobileOpen} onOpenChange={setMobileOpen}>
                    <SheetContent side="left" label="Menu" hideCloseButton className="ink w-64 border-0">
                        {/* What opens from here gives the focus back to the button that opened the menu */}
                        <div ref={ref} data-opener={TRIGGER_ID} className={cn("flex h-full min-h-0 flex-col", className)} {...props}>{children}</div>
                    </SheetContent>
                </Sheet>
            )
        }

        return (
            <MotionDiv
                ref={ref}
                animate={{ width: isCollapsed ? "4.5rem" : "16rem" }}
                transition={{ duration: 0.3, ease: "easeInOut" }}
                className={cn("ink h-full flex flex-col flex-shrink-0", className)}
                {...props}
            >
                {children}
            </MotionDiv>
        )
    }
);
Sidebar.displayName = "Sidebar";

export const SidebarHeader = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
    ({ className, ...props }, ref) => <div ref={ref} className={cn("flex min-h-16 items-center flex-shrink-0", className)} {...props} />
);
SidebarHeader.displayName = "SidebarHeader";

export const SidebarContent = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
    ({ className, ...props }, ref) => <div ref={ref} className={cn("flex-1 overflow-y-auto overflow-x-hidden", className)} {...props} />
);
SidebarContent.displayName = "SidebarContent";

export const SidebarFooter = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
    ({ className, ...props }, ref) => <div ref={ref} className={cn("p-2 flex-shrink-0", className)} {...props} />
);
SidebarFooter.displayName = "SidebarFooter";

export const SidebarTrigger = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement>>(
    ({ className, ...props }, ref) => {
        const { isMobile, setMobileOpen } = useSidebar();
        if (!isMobile) return null;
        return (
            <button
                ref={ref}
                data-help="menu"
                id={TRIGGER_ID}
                onClick={() => setMobileOpen(true)}
                className={cn("-ml-2 rounded-lg p-2.5 hover:bg-accent", className)}
                {...props}
            >
                <Menu size={20} />
                <span className="sr-only">Open sidebar</span>
            </button>
        )
    }
);
SidebarTrigger.displayName = "SidebarTrigger";
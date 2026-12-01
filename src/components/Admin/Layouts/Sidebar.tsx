import { useState } from 'react';
import { Link, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  Hammer,
  Users,
  LayoutTemplate,
  Type,
  Settings,
  ArrowLeft,
  LineChart,
  Link as LinkIcon,
  ShieldAlert,
  FileText,
  Heart,
  Landmark,
  Wallet,
  ArrowLeftRight,
  HandCoins,
  ChartPie,
  ChevronDown,
  BookOpen,
  Video,
  ChevronLeft,
  ChevronRight,
  X,
  Network,
  Ticket,
} from "lucide-react";
import { cn } from "@/lib/utils";
import Logo from "@/components/Logo";
import { useQueryClient } from "@tanstack/react-query";
import { adminOverview, getAdminAnalytics, adminUsers } from "@/api/apiEndpoints";
import { useAuthStore } from "@/store/authStore";
import { useSidebarStore } from "@/store/sidebarStore";
import { ROLES } from "@/lib/constants/roles";
import { Button } from '@/components/ui/button';
import { motion, AnimatePresence } from 'framer-motion';

interface NavigationItem {
  icon: React.ReactNode;
  label: string;
  to: string;
  submenu?: { label: string; to: string }[];
}

export default function Sidebar() {
  const { pathname } = useLocation();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const { isCollapsed, toggleCollapsed, isOpen, close } = useSidebarStore();

  const [expandedMenus, setExpandedMenus] = useState<Record<string, boolean>>({});
  const defaultDays = 1;

  const toggleMenu = (menu: string) => {
    setExpandedMenus((prev: Record<string, boolean>) => ({ ...prev, [menu]: !prev[menu] }));
  };

  const handlePrefetch = (to: string) => {
    switch (to) {
      case "/admin/dashboard":
        queryClient.prefetchQuery({ queryKey: ["adminOverview", defaultDays], queryFn: () => adminOverview(defaultDays) });
        break;
      case "/admin/analytics":
        queryClient.prefetchQuery({ queryKey: ["admin_analytics", "", defaultDays], queryFn: () => getAdminAnalytics(defaultDays) });
        break;
      case "/admin/traffic-sources":
        // This was link generator, maybe we don't prefetch this one or it has its own
        break;


      case "/admin/users":
        queryClient.prefetchQuery({
          queryKey: ["adminUsers", { page: 1, page_size: 10, search: "" }],
          queryFn: () => adminUsers({ page: 1, page_size: 10, search: "" })
        });
        break;
    }
  };

  const navigationItems: NavigationItem[] = [
    {
      icon: <LayoutDashboard className="h-4 w-4" />,
      label: "Dashboard",
      to: "/admin/dashboard",
    },
    {
      icon: <LineChart className="h-4 w-4" />,
      label: "Analytics",
      to: "/admin/analytics",
    },
    {
      icon: <Network className="h-4 w-4" />,
      label: "API Network",
      to: "/admin/api-network",
    },
    {
      icon: <LinkIcon className="h-4 w-4" />,
      label: "Traffic Sources",
      to: "/admin/traffic-sources",
    },
    {
      icon: <Users className="h-4 w-4" />,
      label: "User Activity",
      to: "/admin/user-activity",
    },
    {
      icon: <ShieldAlert className="h-4 w-4" />,
      label: "Logs",
      to: "/admin/audit-logs",
    },
    {
      icon: <Hammer className="h-4 w-4" />,
      label: "Tools",
      to: "/admin/tools",
    },
    {
      icon: <LayoutTemplate className="h-4 w-4" />,
      label: "Templates",
      to: "/admin/templates",
    },
    {
      icon: <FileText className="h-4 w-4" />,
      label: "Purchased Templates",
      to: "/admin/documents",
    },
    {
      icon: <Landmark className="h-4 w-4" />,
      label: "Online Banking",
      to: "/admin/online-banking",
    },
    {
      icon: <Heart className="h-4 w-4" />,
      label: "Escort Website",
      to: "/admin/escort-profiles",
    },
    {
      icon: <Type className="h-4 w-4" />,
      label: "Fonts",
      to: "/admin/fonts",
    },
    {
      icon: <Video className="h-4 w-4" />,
      label: "Tutorials",
      to: "/admin/tutorials",
    },
    {
      icon: <BookOpen className="h-4 w-4" />,
      label: "Docs",
      to: "/admin/docs",
    },
    {
      icon: <Users className="h-4 w-4" />,
      label: "Users",
      to: "/admin/users",
    },
    {
      icon: <Wallet className="h-4 w-4" />,
      label: "Wallets",
      to: "/admin/wallet",
    },
    {
      icon: <ArrowLeftRight className="h-4 w-4" />,
      label: "Transactions",
      to: "/admin/transactions",
    },
    {
      icon: <HandCoins className="h-4 w-4" />,
      label: "Payout Requests",
      to: "/admin/payouts",
    },
    {
      icon: <Ticket className="h-4 w-4" />,
      label: "Promo Codes",
      to: "/admin/promo-codes",
    },
    {
      icon: <ChartPie className="h-4 w-4" />,
      label: "Revenue Split",
      to: "/admin/revenue-distribution",
    },
    {
      icon: <Settings className="h-4 w-4" />,
      label: "Settings",
      to: "/admin/settings",
    },
    {
      icon: <ArrowLeft className="h-4 w-4" />,
      label: "Switch to User",
      to: "/dashboard?source=admin_link",
    },
  ];

  const sidebarContent = (
    <>
      {/* Mobile Close Button - Only visible on mobile header area */}
      <div className="lg:hidden absolute right-4 top-10 z-[120]">
        <Button
          variant="ghost"
          size="icon"
          onClick={close}
          className="size-10 rounded-full bg-white/5 border border-white/10 text-white/60 hover:text-white"
        >
          <X className="size-5" />
        </Button>
      </div>

      {/* Collapse Toggle Button - Desktop Only */}
      <Button
        variant="ghost"
        size="icon"
        onClick={toggleCollapsed}
        className="hidden lg:flex absolute -right-3 top-12 size-6 rounded-full border border-white/10 bg-[#121214] text-white/60 hover:text-white hover:bg-white/10 z-[70] transition-all duration-300"
      >
        {isCollapsed ? <ChevronRight className="size-3" /> : <ChevronLeft className="size-3" />}
      </Button>

      {/* Header */}
      <div className={cn(
        "flex transition-all duration-500 px-6",
        isCollapsed ? "justify-center px-0" : "justify-start"
      )}>
        <Logo showText={!isCollapsed} />
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-0.5 mt-[20px] overflow-y-auto pr-2 custom-scrollbar overflow-x-hidden">
        {navigationItems.filter(item => {
          const role = user?.role;
          const isStaff = role === ROLES.STAFF;
          const isAdmin = role === ROLES.ADMIN;

          if (isStaff) {
            const allowedForStaff = ["Dashboard", "Tools", "Templates", "Fonts", "Tutorials", "Purchased Templates", "Online Banking", "Escort Website", "Switch to User", "Docs"];
            return allowedForStaff.includes(item.label);
          }
          if (isAdmin) return true;

          const restrictedForUser = ["Users", "Analytics", "API Network", "Traffic Sources", "Settings", "Tools", "Templates", "Fonts", "Tutorials", "Logs", "Payout Requests", "Revenue Split"];


          return !restrictedForUser.includes(item.label);

        }).map((item) => {
          let isActive = false;
          if (item.to === "/dashboard") {
            isActive = pathname === "/dashboard" || (pathname.startsWith("/dashboard/") && !pathname.startsWith("/admin/"));
          } else {
            isActive = pathname.includes(item.to);
          }

          return (
            <div key={item.to}>
              {item.submenu ? (
                <>
                  <button
                    onClick={() => toggleMenu(item.to)}
                    className={cn(
                      "w-full transition-all duration-300 py-2 flex items-center text-sm",
                      isCollapsed ? "justify-center px-0" : "justify-between px-6",
                      pathname.startsWith(item.to)
                        ? "!rounded-none bg-primary/10 text-primary hover:bg-primary/10"
                        : "text-white/60 hover:bg-white/5 hover:text-white"
                    )}
                    title={isCollapsed ? item.label : ""}
                  >
                    <div className="flex items-center">
                      <div className={cn("transition-all duration-300", isCollapsed ? "scale-110" : "")}>
                        {item.icon}
                      </div>
                      {!isCollapsed && <span className="ml-2 animate-in fade-in slide-in-from-left-2 duration-300">{item.label}</span>}
                    </div>
                    {!isCollapsed && (
                      <ChevronDown
                        className={cn(
                          "w-4 h-4 transition-transform duration-300",
                          expandedMenus[item.to] && "rotate-180"
                        )}
                      />
                    )}
                  </button>
                  {expandedMenus[item.to] && !isCollapsed && (
                    <div className="ml-4 mt-1 space-y-0.5 border-l-2 border-white/10 pl-4 animate-in fade-in slide-in-from-top-2 duration-300">
                      {item.submenu.map((subitem) => (
                        <Link key={subitem.to} to={subitem.to}>
                          <button
                            className={cn(
                              "w-full justify-start transition-colors py-1.5 px-4 flex items-center text-xs",
                              pathname === subitem.to
                                ? "rounded-r-full text-primary"
                                : "text-white/60 hover:text-white hover:rounded-r-full"
                            )}
                          >
                            {subitem.label}
                          </button>
                        </Link>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <Link
                  to={item.to}
                  onClick={() => {
                    if (window.innerWidth < 1024) close();
                  }}
                  onMouseEnter={() => handlePrefetch(item.to)}
                >
                  <button
                    className={cn(
                      "w-full transition-all duration-300 py-2 flex items-center text-sm relative group",
                      isCollapsed ? "justify-center px-0" : "justify-start px-6",
                      isActive
                        ? "rounded-r-full bg-primary/10 text-primary hover:bg-primary/10"
                        : "text-white/60 hover:bg-white/5 hover:text-white hover:rounded-r-full"
                    )}
                    title={isCollapsed ? item.label : ""}
                  >
                    {isActive && (
                      <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary shadow-[0_0_10px_rgba(var(--primary-rgb),0.5)] animate-in fade-in duration-500" />
                    )}
                    <div className={cn("transition-all duration-300", isCollapsed ? "scale-110 group-hover:scale-125" : "")}>
                      {item.icon}
                    </div>
                    {!isCollapsed && (
                      <span className="ml-2 truncate animate-in fade-in slide-in-from-left-2 duration-300">
                        {item.label}
                      </span>
                    )}
                  </button>
                </Link>
              )}
            </div>
          );
        })}
      </nav>
    </>
  );

  return (
    <>
      <AnimatePresence>
        {/* Mobile Sidebar */}
        {isOpen && (
          <>
            {/* Mobile Backdrop */}
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] lg:hidden"
              onClick={close}
            />

            {/* Mobile Sidebar Content */}
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ 
                delay: 0.1, 
                duration: 0.2, 
                ease: [0.4, 0, 0.2, 1] 
              }}
              className="fixed inset-y-0 left-0 w-64 bg-background border-r border-white/10 h-full flex flex-col py-10 z-[110] lg:hidden"
            >
              {sidebarContent}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <aside
        className={cn(
          "border-r border-white/10 h-full hidden lg:flex flex-col py-10 transition-all duration-500 ease-[cubic-bezier(0.4,0,0.2,1)] relative bg-white/5 z-[60]",
          isCollapsed ? "w-20" : "w-64"
        )}
      >
        {sidebarContent}
      </aside>
    </>
  );
}

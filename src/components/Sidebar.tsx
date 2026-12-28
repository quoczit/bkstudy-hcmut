import React from 'react';
import {
  Award,
  BookOpenCheck,
  Calendar,
  FolderKanban,
  GraduationCap,
  LayoutGrid,
  LogOut,
  Moon,
  Presentation,
  Settings,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import type { NavTab, StudentUser } from '../types';
import { BkCubeLogo } from './SlideCanvas';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  user: StudentUser;
  onLogout: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavGroup {
  heading: string;
  items: {
    id: NavTab;
    label: string;
    icon: React.FC<{ className?: string }>;
  }[];
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  user,
  onLogout,
  darkMode,
  onToggleDarkMode,
  mobileOpen,
  onCloseMobile,
}) => {
  const navGroups: NavGroup[] = [
    {
      heading: 'Học tập & Kế hoạch',
      items: [
        { id: 'dashboard', label: 'Tổng quan', icon: LayoutGrid },
        { id: 'courses', label: 'Môn học', icon: GraduationCap },
        { id: 'schedule', label: 'Thời khóa biểu', icon: Calendar },
        { id: 'grades', label: 'Bảng điểm', icon: Award },
      ],
    },
    {
      heading: 'Biên soạn & Trợ lý AI',
      items: [
        { id: 'study', label: 'Tài liệu & Ôn tập', icon: BookOpenCheck },
        { id: 'btl', label: 'Bài tập lớn', icon: FolderKanban },
        { id: 'slides', label: 'Slide thuyết trình', icon: Presentation },
        { id: 'assistant', label: 'Trợ lý AI', icon: Sparkles },
      ],
    },
  ];

  const handleNav = (id: NavTab) => {
    onSelectTab(id);
    onCloseMobile();
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/35 backdrop-blur-[2px] lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`fixed lg:sticky lg:top-0 inset-y-0 left-0 z-50 w-64 h-screen flex flex-col border-r border-[#E6E1D6] dark:border-[#23262D] bg-[#FAF8F4] dark:bg-[#141619] transition-transform duration-200 ease-out no-print shrink-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Handcrafted Brand Header */}
        <div className="px-5 pt-5 pb-4 flex items-center justify-between border-b border-[#ECE7DC] dark:border-[#1E2127]">
          <button
            onClick={() => handleNav('dashboard')}
            className="flex items-center gap-2.5 text-left cursor-pointer group"
          >
            <BkCubeLogo className="w-8 h-8 shrink-0 transition-transform duration-200 group-hover:scale-105" />
            <div>
              <div className="flex items-baseline gap-1.5">
                <span className="font-display font-bold text-[17px] tracking-tight text-[#1C1B18] dark:text-white leading-none">
                  BKStudy
                </span>
                <span className="w-1.5 h-1.5 rounded-full bg-[#C95B1E] inline-block" />
              </div>
              <div className="text-[10px] font-medium tracking-[0.08em] uppercase text-[#7A756A] dark:text-neutral-400 mt-1">
                ĐH Bách Khoa TP.HCM
              </div>
            </div>
          </button>

          <button
            onClick={onCloseMobile}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 lg:hidden"
            aria-label="Đóng menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Grouped Editorial Navigation */}
        <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
          {navGroups.map((group) => (
            <div key={group.heading} className="space-y-1">
              <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.09em] text-[#8E887B] dark:text-neutral-500">
                {group.heading}
              </div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNav(item.id)}
                    className={`relative w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13.5px] transition-all cursor-pointer ${
                      isActive
                        ? 'bg-white dark:bg-[#1E222A] text-[#0B4EA2] dark:text-sky-400 font-semibold shadow-[0_1px_3px_rgba(28,27,24,0.06)] border border-[#E6E1D6]/90 dark:border-[#2C313B]'
                        : 'text-[#524E46] dark:text-neutral-400 hover:bg-[#EFECE4]/70 dark:hover:bg-[#1C1F25] hover:text-[#1C1B18] dark:hover:text-neutral-100 font-medium border border-transparent'
                    }`}
                  >
                    {isActive && (
                      <span className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full bg-[#0B4EA2] dark:bg-sky-400" />
                    )}
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive
                          ? 'text-[#0B4EA2] dark:text-sky-400'
                          : 'text-[#8E887B] dark:text-neutral-500'
                      }`}
                    />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Handcrafted Student ID Card Footer */}
        <div className="p-3 border-t border-[#ECE7DC] dark:border-[#1E2127] space-y-2">
          <div className="rounded-xl bg-white dark:bg-[#1B1E24] border border-[#E6E1D6] dark:border-[#282C35] px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[#1C1B18] dark:text-white truncate">
                {user.fullName}
              </div>
              <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[#0B4EA2]/10 dark:bg-sky-950/60 text-[#0B4EA2] dark:text-sky-300 shrink-0">
                {user.cohort}
              </span>
            </div>
            <div className="text-[11px] font-mono text-[#7A756A] dark:text-neutral-400 truncate mt-0.5">
              MSSV: {user.studentId}
            </div>
            <div className="text-[11px] text-[#8E887B] dark:text-neutral-500 truncate mt-0.5">
              {user.major === 'Chưa phân ngành' && user.targetMajor
                ? `Định hướng: ${user.targetMajor}`
                : user.major}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1">
            <button
              onClick={() => handleNav('settings')}
              className={`flex flex-col items-center justify-center gap-1 py-2 rounded-lg text-[10.5px] font-medium transition-colors cursor-pointer ${
                activeTab === 'settings'
                  ? 'bg-white dark:bg-[#1E222A] text-[#0B4EA2] dark:text-sky-400 border border-[#E6E1D6] dark:border-[#2C313B]'
                  : 'text-[#666157] dark:text-neutral-400 hover:bg-[#EFECE4]/80 dark:hover:bg-[#1C1F25]'
              }`}
              title="Cài đặt tài khoản"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Tài khoản</span>
            </button>

            <button
              onClick={onToggleDarkMode}
              className="flex flex-col items-center justify-center gap-1 py-2 rounded-lg text-[10.5px] font-medium text-[#666157] dark:text-neutral-400 hover:bg-[#EFECE4]/80 dark:hover:bg-[#1C1F25] transition-colors cursor-pointer"
              title={darkMode ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
            >
              {darkMode ? (
                <Sun className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Moon className="w-3.5 h-3.5" />
              )}
              <span>{darkMode ? 'Sáng' : 'Tối'}</span>
            </button>

            <button
              onClick={onLogout}
              className="flex flex-col items-center justify-center gap-1 py-2 rounded-lg text-[10.5px] font-medium text-[#666157] dark:text-neutral-400 hover:text-rose-600 hover:bg-rose-50/70 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
              title="Đăng xuất"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Thoát</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};

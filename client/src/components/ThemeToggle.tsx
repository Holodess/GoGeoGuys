import { Moon, Sun } from 'lucide-react';
import { ThemeMode } from '../types';

interface ThemeToggleProps {
  theme: ThemeMode;
  onToggle: () => void;
}

export function ThemeToggle({ theme, onToggle }: ThemeToggleProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="btn-glass px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
      title={theme === 'dark' ? 'Переключить на светлую тему (Liquid Glass)' : 'Переключить на тёмную тему (Обсидиан)'}
    >
      {theme === 'dark' ? (
        <>
          <Sun className="w-3.5 h-3.5 text-amber-400" />
          <span>Светлая</span>
        </>
      ) : (
        <>
          <Moon className="w-3.5 h-3.5 text-blue-600" />
          <span>Тёмная</span>
        </>
      )}
    </button>
  );
}

import { useState } from 'react';
import { ArrowRight, Compass, Globe, HelpCircle, LogIn, Plus, Sparkles } from 'lucide-react';
import { AVATAR_GRADIENTS, ThemeMode } from '../types';
import { Avatar } from '../components/Avatar';
import { ThemeToggle } from '../components/ThemeToggle';
import { HowToPlayModal } from '../components/HowToPlayModal';

interface HomeScreenProps {
  initialRoomCode: string;
  initialName: string;
  initialColor: string;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onCreateRoom: (name: string, color: string) => void;
  onJoinRoom: (code: string, name: string, color: string) => void;
  loading: boolean;
  error: string | null;
}

export function HomeScreen({
  initialRoomCode,
  initialName,
  initialColor,
  theme,
  onToggleTheme,
  onCreateRoom,
  onJoinRoom,
  loading,
  error
}: HomeScreenProps) {
  const [name, setName] = useState(initialName);
  const [color, setColor] = useState(initialColor);
  const [roomCode, setRoomCode] = useState(initialRoomCode);
  const [tab, setTab] = useState<'create' | 'join'>(initialRoomCode ? 'join' : 'create');
  const [showGuide, setShowGuide] = useState(false);

  const isDark = theme === 'dark';
  const canProceed = name.trim().length >= 1 && !loading;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canProceed) return;
    if (tab === 'create') {
      onCreateRoom(name.trim(), color);
    } else if (roomCode.trim().length >= 4) {
      onJoinRoom(roomCode.trim(), name.trim(), color);
    }
  };

  return (
    <div className="app-bg flex flex-col justify-between px-4 py-6 sm:px-6">
      {/* Top Bar */}
      <header className="app-container mx-auto flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-10 h-10 rounded-2xl flex items-center justify-center ${
              isDark ? 'bg-amber-400/15 text-amber-400 border border-amber-400/30' : 'btn-primary'
            }`}
          >
            <Globe className="w-5 h-5" />
          </div>
          <div className="leading-tight">
            <div className="text-base font-bold tracking-tight">GoGeoGuys</div>
            <div className="text-xs text-[var(--text-muted)]">Фотоохота по всей планете</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowGuide(true)}
            className="btn-glass px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Как играть</span>
          </button>
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        </div>
      </header>

      {/* Main Content */}
      <main className="app-container mx-auto my-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left Hero Pitch */}
        <div className="lg:col-span-6 space-y-5">
          <div
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-medium ${
              isDark
                ? 'bg-amber-400/12 text-amber-300 border border-amber-400/25'
                : 'bg-blue-50 text-blue-700 border border-blue-200/70'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Бесплатно • Без регистрации • Вся планета</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-[1.15]">
            Загадывайте что угодно и находите это на улицах мира
          </h1>

          <p className="text-sm text-[var(--text-muted)] leading-relaxed max-w-lg">
            Создайте лобби, придумайте список находок (от чихуахуа до красной Toyota), гуляйте по Google Street View с
            плавающим виджетом, а в конце вместе оценивайте кадры и выбирайте MVP.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            {[
              { step: '01', title: 'Лобби', desc: 'Выбираете режим, страну и паки целей' },
              { step: '02', title: 'Улицы 360°', desc: 'Кидаете жёлтого человечка на карту и снимаете кадр' },
              { step: '03', title: 'Оценка', desc: 'Ставите Зачёт, стрелочки и выбираете MVP' }
            ].map((item) => (
              <div key={item.step} className="sub-panel p-3.5 space-y-1">
                <div className={`text-xs font-mono-num font-bold ${isDark ? 'text-amber-400' : 'text-blue-600'}`}>
                  {item.step}
                </div>
                <div className="text-xs font-bold">{item.title}</div>
                <div className="text-xs text-[var(--text-muted)] leading-snug">{item.desc}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Right Join / Create Card */}
        <div className="lg:col-span-6">
          <form onSubmit={handleSubmit} className="glass-panel p-6 sm:p-7 space-y-5">
            {/* Mode Switcher */}
            <div
              className={`grid grid-cols-2 p-1 rounded-full ${
                isDark ? 'bg-[#12151E] border border-white/[0.08]' : 'bg-slate-200/70'
              }`}
            >
              <button
                type="button"
                onClick={() => setTab('create')}
                className={`py-2 px-3 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  tab === 'create'
                    ? isDark
                      ? 'bg-amber-400 text-slate-950 font-bold'
                      : 'bg-white text-slate-900 shadow-sm font-bold'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Создать комнату</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('join')}
                className={`py-2 px-3 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  tab === 'join'
                    ? isDark
                      ? 'bg-amber-400 text-slate-950 font-bold'
                      : 'bg-white text-slate-900 shadow-sm font-bold'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Войти по коду</span>
              </button>
            </div>

            {initialRoomCode && tab === 'join' && (
              <div
                className={`px-4 py-2.5 rounded-2xl text-xs flex items-center gap-2 ${
                  isDark
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/30'
                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                }`}
              >
                <Compass className="w-4 h-4 shrink-0" />
                <span>
                  Вас пригласили в комнату <b className="font-mono-num">{initialRoomCode}</b> — введите ник, чтобы зайти
                </span>
              </div>
            )}

            {/* Player Profile Preview & Name Input */}
            <div className="space-y-3">
              <label className="text-xs font-semibold text-[var(--text-muted)] block">Ваш ник в игре</label>
              <div className="flex items-center gap-3">
                <Avatar name={name || 'Я'} color={color} size="lg" />
                <input
                  type="text"
                  maxLength={24}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Например: Макс"
                  className="app-input flex-1 px-4 py-3 rounded-2xl text-sm font-medium"
                  autoFocus
                />
              </div>

              {/* Avatar Color Swatches */}
              <div className="flex items-center gap-2 pt-1">
                <span className="text-xs text-[var(--text-muted)] mr-1">Цвет:</span>
                {AVATAR_GRADIENTS.map((grad) => (
                  <button
                    key={grad}
                    type="button"
                    onClick={() => setColor(grad)}
                    className={`w-6 h-6 rounded-full cursor-pointer transition ${
                      color === grad ? 'ring-2 ring-offset-2 ring-[var(--accent)] scale-110' : 'opacity-75 hover:opacity-100'
                    }`}
                    style={{
                      background: grad,
                      '--tw-ring-offset-color': isDark ? '#171B24' : '#ffffff'
                    } as React.CSSProperties}
                    aria-label="Выбрать цвет аватара"
                  />
                ))}
              </div>
            </div>

            {/* Room Code Input (Join mode) */}
            {tab === 'join' && (
              <div className="space-y-2">
                <label className="text-xs font-semibold text-[var(--text-muted)] block">Код комнаты</label>
                <input
                  type="text"
                  maxLength={10}
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                  placeholder="Например: GEO-42"
                  className="app-input w-full px-4 py-3 rounded-2xl text-sm font-mono-num font-bold tracking-wider uppercase"
                />
              </div>
            )}

            {error && (
              <div className="px-4 py-2.5 rounded-2xl text-xs font-medium bg-rose-500/15 text-rose-400 border border-rose-500/30">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={!canProceed || (tab === 'join' && roomCode.trim().length < 4)}
              className="btn-primary w-full py-3 px-5 text-[13px] inline-flex items-center justify-center gap-2"
            >
              <span>
                {loading
                  ? 'Подключаемся...'
                  : tab === 'create'
                    ? 'Создать лобби'
                    : 'Войти в комнату'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </main>

      <footer className="app-container mx-auto text-center text-xs text-[var(--text-muted)]">
        GoGeoGuys • Скриншоты сжимаются в WebP и удаляются автоматически после закрытия комнаты
      </footer>

      <HowToPlayModal open={showGuide} theme={theme} onClose={() => setShowGuide(false)} />
    </div>
  );
}

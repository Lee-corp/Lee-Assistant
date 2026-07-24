type Mode = 'discuss' | 'todo';

interface ModeSwitcherProps {
  mode: Mode;
  onToggle: () => void;
}

export const ModeSwitcher = ({ mode, onToggle }: ModeSwitcherProps) => {
  const other: Mode = mode === 'discuss' ? 'todo' : 'discuss';

  return (
    <div className="flex justify-center pt-2 pb-0">
      <button
        type="button"
        onClick={onToggle}
        className="text-[11px] leading-none cursor-pointer select-none"
      >
        <span className={`font-semibold ${mode === 'todo' ? 'text-orange-500' : 'text-brand-indigo'}`}>
          {mode}
        </span>
        <span className="text-slate-400 font-medium"> mode. </span>
        <span className="text-slate-400 font-medium">Click or press Tab to switch to </span>
        <span className={`font-semibold ${other === 'todo' ? 'text-orange-500' : 'text-brand-indigo'}`}>
          {other}
        </span>
        <span className="text-slate-400 font-medium"> mode.</span>
      </button>
    </div>
  );
};

import React, { useMemo } from 'react';
import type { CrActionEntry } from '../../types/crAction';
import {
  buildActivityCalendar,
  type ActivityCalendarDay,
} from '../../utils/activityCalendar';

interface ActivityCalendarProps {
  entries: CrActionEntry[];
  weeks?: number;
  selectedDate?: string | null;
  onSelectDate?: (date: string | null) => void;
  now?: Date;
}

const WEEKDAY_LABELS = ['', 'Seg', '', 'Qua', '', 'Sex', ''];
const LEVEL_CLASS: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'bg-slate-900 border-slate-800',
  1: 'bg-emerald-900/80 border-emerald-800/60',
  2: 'bg-emerald-700/80 border-emerald-600/50',
  3: 'bg-emerald-500/80 border-emerald-400/40',
  4: 'bg-emerald-300 border-emerald-200/50',
};

const MONTH_SHORT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

function formatTooltip(day: ActivityCalendarDay): string {
  const [y, m, d] = day.date.split('-');
  const label = `${d}/${m}/${y}`;
  if (!day.inRange) return label;
  if (day.count === 0) return `Sem ações em ${label}`;
  if (day.count === 1) return `1 ação em ${label}`;
  return `${day.count} ações em ${label}`;
}

export const ActivityCalendar: React.FC<ActivityCalendarProps> = ({
  entries,
  weeks = 53,
  selectedDate = null,
  onSelectDate,
  now,
}) => {
  const model = useMemo(
    () => buildActivityCalendar(entries, { weeks, now }),
    [entries, weeks, now],
  );

  const monthLabels = useMemo(() => {
    const labels: Array<{ weekIndex: number; label: string }> = [];
    let lastMonth = -1;
    model.weeks.forEach((week, weekIndex) => {
      const mid = week[3] || week[0];
      if (!mid) return;
      const month = Number(mid.date.slice(5, 7)) - 1;
      if (month !== lastMonth) {
        labels.push({ weekIndex, label: MONTH_SHORT[month] });
        lastMonth = month;
      }
    });
    return labels;
  }, [model.weeks]);

  return (
    <section
      className="rounded-xl border border-slate-800 bg-slate-950/70 p-4"
      data-testid="activity-calendar"
    >
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-200">Calendário de atividades</h3>
          <p className="text-xs text-slate-500">
            {model.total} ações em {model.activeDays} dias · {model.from} → {model.to}
          </p>
        </div>
        {selectedDate ? (
          <button
            type="button"
            className="text-xs font-medium text-blue-300 hover:text-blue-200"
            onClick={() => onSelectDate?.(null)}
            data-testid="calendar-clear-day"
          >
            Limpar dia {selectedDate}
          </button>
        ) : null}
      </div>

      <div className="overflow-x-auto pb-1">
        <div className="inline-flex min-w-max flex-col gap-1">
          <div className="relative ml-8 h-4">
            {monthLabels.map((item) => (
              <span
                key={`${item.label}-${item.weekIndex}`}
                className="absolute top-0 text-[10px] text-slate-500"
                style={{ left: `${item.weekIndex * 14}px` }}
              >
                {item.label}
              </span>
            ))}
          </div>

          <div className="flex gap-1">
            <div className="flex w-7 flex-col gap-1 pt-0">
              {WEEKDAY_LABELS.map((label, index) => (
                <div
                  key={`wd-${index}`}
                  className="flex h-2.5 items-center text-[9px] leading-none text-slate-500"
                >
                  {label}
                </div>
              ))}
            </div>

            <div className="flex gap-1" role="grid" aria-label="Calendário de ações do CR Web">
              {model.weeks.map((week, weekIndex) => (
                <div key={`week-${weekIndex}`} className="flex flex-col gap-1">
                  {week.map((day) => {
                    const selected = selectedDate === day.date;
                    const clickable = day.inRange && Boolean(onSelectDate);
                    return (
                      <button
                        key={day.date}
                        type="button"
                        title={formatTooltip(day)}
                        disabled={!clickable}
                        onClick={() => {
                          if (!onSelectDate || !day.inRange) return;
                          onSelectDate(selected ? null : day.date);
                        }}
                        data-testid={`calendar-day-${day.date}`}
                        data-level={day.level}
                        className={`h-2.5 w-2.5 rounded-[3px] border transition-transform ${
                          LEVEL_CLASS[day.level]
                        } ${
                          !day.inRange
                            ? 'opacity-20'
                            : clickable
                              ? 'hover:scale-125 hover:ring-1 hover:ring-emerald-300/50'
                              : ''
                        } ${selected ? 'ring-2 ring-blue-400 ring-offset-1 ring-offset-slate-950' : ''}`}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          <div className="mt-2 flex items-center justify-end gap-1.5 text-[10px] text-slate-500">
            <span>Menos</span>
            {([0, 1, 2, 3, 4] as const).map((level) => (
              <span
                key={level}
                className={`inline-block h-2.5 w-2.5 rounded-[3px] border ${LEVEL_CLASS[level]}`}
              />
            ))}
            <span>Mais</span>
          </div>
        </div>
      </div>
    </section>
  );
};

import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';
import type { InputState } from '../game/types';

interface TouchControlsProps {
  onPress: (key: keyof InputState, down: boolean) => void;
}

export function TouchControls({ onPress }: TouchControlsProps) {
  const bind = (key: keyof InputState) => ({
    onPointerDown: (e: ReactPointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      onPress(key, true);
    },
    onPointerUp: () => onPress(key, false),
    onPointerCancel: () => onPress(key, false),
    onPointerLeave: () => onPress(key, false),
    onContextMenu: (e: ReactMouseEvent<HTMLButtonElement>) => e.preventDefault(),
  });

  return (
    <div className="touch-controls" aria-label="Touch controls">
      <div className="pad">
        <button type="button" className="tc-btn tc-dir" aria-label="Move left" {...bind('left')}>
          ◀
        </button>
        <button type="button" className="tc-btn tc-dir" aria-label="Move right" {...bind('right')}>
          ▶
        </button>
      </div>
      <div className="actions">
        <button type="button" className="tc-btn tc-jump" aria-label="Jump" {...bind('jump')}>
          Jump
        </button>
        <button type="button" className="tc-btn tc-block" aria-label="Guard" {...bind('block')}>
          Guard
        </button>
        <button type="button" className="tc-btn tc-punch" aria-label="Jab, 1 point" {...bind('punch')}>
          Jab
          <small>1 PT</small>
        </button>
        <button type="button" className="tc-btn tc-kick" aria-label="Front kick, 2 points" {...bind('kick')}>
          Front Kick
          <small>2 PTS</small>
        </button>
        <button type="button" className="tc-btn tc-high" aria-label="Roundhouse kick, 3 points" {...bind('highKick')}>
          Roundhouse
          <small>3 PTS</small>
        </button>
        <button type="button" className="tc-btn tc-spin" aria-label="Spinning hook kick, 5 points" {...bind('spinKick')}>
          Spinning Hook
          <small>5 PTS</small>
        </button>
      </div>
    </div>
  );
}

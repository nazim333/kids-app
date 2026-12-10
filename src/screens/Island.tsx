import { useEffect, useRef, useState } from 'preact/hooks';
import { go } from '../app';
import { registry } from '../activities/types';
import { say } from '../audio/clips';
import { speak } from '../audio/speech';
import { AREAS } from '../content/areas';
import { pieceById } from '../content/pieces';
import { STICKERS } from '../content/stickers';
import { get, put } from '../data/db';
import { AREA_IDS, type DayPlan, type IslandState } from '../data/types';
import { today } from '../logic/dates';
import { emptyIsland } from '../logic/session';
import { LoadError } from '../ui/LoadError';
import { PieceIcon } from '../ui/PieceIcon';

/** One drag at a time, by the finger (pointer) that started it; other fingers are ignored. */
type Drag = { pointerId: number } & (
  | { kind: 'move'; index: number; startX: number; startY: number; moved: boolean }
  | { kind: 'new'; inventoryIndex: number; pieceId: string; clientX: number; clientY: number }
);

interface Loaded {
  island: IslandState;
  areasEnabled: Record<string, boolean>;
  rate: number;
  plan: DayPlan | undefined;
}

const TAP_SLOP_PX = 8;
const round1 = (v: number) => Math.round(v * 10) / 10;
const clamp = (v: number) => Math.max(0, Math.min(100, v));

const big = { fontSize: '40px', width: '76px', height: '76px', borderRadius: '50%', border: '4px solid #fff', background: '#ffb703', cursor: 'pointer' };

function Sea() {
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
      <rect width="100" height="100" fill="#48cae4" />
      {[12, 30, 62, 84].map((y) => (
        <path key={y} d={`M0 ${y} q5 -2 10 0 t10 0 t10 0 t10 0 t10 0 t10 0 t10 0 t10 0 t10 0 t10 0`} fill="none" stroke="#90e0ef" stroke-width="0.6" />
      ))}
    </svg>
  );
}

export function Island({ profileId }: { profileId: string }) {
  const [data, setData] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [book, setBook] = useState(false);
  const [drag, setDragState] = useState<Drag | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const dataRef = useRef<Loaded | null>(null);
  const dragRef = useRef<Drag | null>(null);

  const setDrag = (d: Drag | null) => {
    dragRef.current = d;
    setDragState(d);
  };
  const setIsland = (island: IslandState) => {
    if (!dataRef.current) return;
    dataRef.current = { ...dataRef.current, island };
    setData(dataRef.current);
  };
  const save = (island: IslandState) => {
    setIsland(island);
    put('island', island).catch((err) => console.error('Could not save the island', err));
  };
  const talk = (text: string) => void speak(text, 'en', { rate: dataRef.current?.rate ?? 0.9 });

  useEffect(() => {
    let alive = true;
    setFailed(false);
    Promise.all([get('island', profileId), get('settings', profileId), get('plans', [profileId, today()])])
      .then(([island, settings, plan]) => {
        if (!alive) return;
        dataRef.current = {
          island: island ?? emptyIsland(profileId),
          areasEnabled: settings?.areasEnabled ?? Object.fromEntries(AREA_IDS.map((a) => [a, true])),
          rate: settings?.voiceRate ?? 0.9,
          plan,
        };
        setData(dataRef.current);
      })
      .catch((err) => {
        console.error('Could not load the island', err);
        if (alive) setFailed(true);
      });
    return () => { alive = false; };
  }, [profileId, attempt]);

  // Drags follow the finger anywhere on screen, so listen on window.
  useEffect(() => {
    const percentAt = (clientX: number, clientY: number, mustBeInside: boolean) => {
      const rect = boxRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return null;
      const inside = clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom;
      if (mustBeInside && !inside) return null;
      return {
        x: round1(clamp(((clientX - rect.left) / rect.width) * 100)),
        y: round1(clamp(((clientY - rect.top) / rect.height) * 100)),
      };
    };
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      const current = dataRef.current;
      if (!d || !current || e.pointerId !== d.pointerId) return;
      if (d.kind === 'new') {
        setDrag({ ...d, clientX: e.clientX, clientY: e.clientY });
        return;
      }
      const moved = d.moved || Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > TAP_SLOP_PX;
      if (!moved) return;
      if (!d.moved) setDrag({ ...d, moved: true });
      const pos = percentAt(e.clientX, e.clientY, false);
      if (!pos) return;
      const placed = current.island.placed.map((p, i) => (i === d.index ? { ...p, ...pos } : p));
      setIsland({ ...current.island, placed });
    };
    const onUp = (e: PointerEvent) => {
      const d = dragRef.current;
      const current = dataRef.current;
      if (d && e.pointerId !== d.pointerId) return;
      setDrag(null);
      if (!d || !current) return;
      const island = current.island;
      if (d.kind === 'move') {
        if (d.moved) {
          const pos = percentAt(e.clientX, e.clientY, false);
          save({ ...island, placed: island.placed.map((p, i) => (i === d.index && pos ? { ...p, ...pos } : p)) });
        } else {
          const label = pieceById(island.placed[d.index]?.pieceId ?? '')?.label.en;
          if (label) talk(label);
        }
        return;
      }
      const pos = percentAt(e.clientX, e.clientY, true);
      if (!pos) return;
      const inventory = island.inventory.filter((_, i) => i !== d.inventoryIndex);
      save({ ...island, inventory, placed: [...island.placed, { pieceId: d.pieceId, ...pos }] });
    };
    const onCancel = (e: PointerEvent) => {
      if (dragRef.current && e.pointerId !== dragRef.current.pointerId) return;
      if (dragRef.current?.kind === 'move' && dragRef.current.moved && dataRef.current) save(dataRef.current.island);
      setDrag(null);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }, []);

  if (failed) return <LoadError screen="island" onRetry={() => setAttempt((n) => n + 1)} />;
  if (!data) return <div data-screen="island" />;

  const { island, areasEnabled, plan } = data;
  const earned = new Set(island.stickers);

  return (
    <div data-screen="island" style={{ position: 'fixed', inset: 0, overflow: 'hidden' }}>
      <Sea />

      <div data-island-box ref={boxRef} style={{ position: 'absolute', left: '6%', right: '6%', top: '120px', bottom: '150px' }}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
          <ellipse cx="50" cy="52" rx="50" ry="48" fill="#f6d58e" />
          <ellipse cx="50" cy="50" rx="43" ry="40" fill="#8bc34a" />
          <ellipse cx="42" cy="44" rx="22" ry="16" fill="#9ccc65" />
        </svg>

        {AREA_IDS.filter((a) => areasEnabled[a]).map((a) => (
          <button
            key={a}
            data-area-sign={a}
            aria-label={AREAS[a].name}
            onClick={() => {
              talk(AREAS[a].name);
              go({ name: 'area', profileId, areaId: a });
            }}
            style={{
              position: 'absolute', left: `${AREAS[a].sign.x}%`, top: `${AREAS[a].sign.y}%`, transform: 'translate(-50%, -50%)',
              width: '76px', height: '76px', fontSize: '38px', fontWeight: 700, borderRadius: '14px',
              border: '5px solid #7f5539', background: '#ddb892', color: '#3d2b1f', cursor: 'pointer',
            }}
          >
            {AREAS[a].emoji}
          </button>
        ))}

        {island.placed.map((p, i) => (
          <div
            key={i}
            data-placed={p.pieceId}
            onPointerDown={(e) => {
              e.preventDefault();
              if (dragRef.current) return; // another finger is already dragging
              setDrag({ pointerId: e.pointerId, kind: 'move', index: i, startX: e.clientX, startY: e.clientY, moved: false });
            }}
            style={{
              position: 'absolute', left: `${p.x}%`, top: `${p.y}%`, transform: 'translate(-50%, -50%)',
              touchAction: 'none', cursor: 'grab', zIndex: drag?.kind === 'move' && drag.index === i ? 5 : 1,
            }}
          >
            <PieceIcon pieceId={p.pieceId} size={64} />
          </div>
        ))}
      </div>

      <div style={{ position: 'absolute', top: '16px', left: '16px', right: '16px', display: 'flex', gap: '16px', alignItems: 'center' }}>
        <button data-home aria-label="Who is playing" onClick={() => go({ name: 'who' })} style={big}>
          {'\u{1F44B}'}
        </button>
        <div style={{ flex: 1, display: 'flex', justifyContent: 'center' }}>
          {plan ? (
            <div data-plan-bar style={{ display: 'flex', gap: '12px', background: 'rgba(255,255,255,0.8)', borderRadius: '40px', padding: '6px 16px' }}>
              {plan.activityIds.map((id) => {
                const def = registry[id];
                const done = plan.doneIds.includes(id);
                return (
                  <button
                    key={id}
                    data-plan-item={id}
                    data-done={done ? '' : undefined}
                    aria-label={def?.titleClip.text ?? id}
                    onClick={() => {
                      if (!def) return;
                      void say(def.titleClip);
                      if (!done) go({ name: 'activity', profileId, activityId: id });
                    }}
                    style={{ ...big, position: 'relative', background: done ? '#b7e4c7' : '#fff', border: '4px solid #ffb703' }}
                  >
                    {def?.icon ?? '❓'}
                    {done && <span style={{ position: 'absolute', right: '-6px', bottom: '-6px', fontSize: '28px' }}>{'✅'}</span>}
                  </button>
                );
              })}
            </div>
          ) : (
            <button data-plan-button aria-label="Today's plan" onClick={() => { talk("Today's plan"); go({ name: 'plan', profileId }); }} style={big}>
              {'\u{1F4CB}'}
            </button>
          )}
        </div>
        <button data-sticker-book-button aria-label="Sticker book" onClick={() => { talk('Sticker book'); setBook(true); }} style={big}>
          {'\u{1F4D2}'}
        </button>
      </div>

      <div data-tray style={{
        position: 'absolute', left: 0, right: 0, bottom: 0, height: '130px', display: 'flex', gap: '12px', alignItems: 'center',
        padding: '0 20px', overflowX: 'auto', background: 'rgba(255,255,255,0.75)', borderTop: '6px solid #ffb703',
      }}>
        {island.inventory.map((id, i) => (
          <div
            key={`${id}-${i}`}
            data-inventory={id}
            onPointerDown={(e) => {
              e.preventDefault();
              if (dragRef.current) return; // another finger is already dragging
              setDrag({ pointerId: e.pointerId, kind: 'new', inventoryIndex: i, pieceId: id, clientX: e.clientX, clientY: e.clientY });
            }}
            style={{
              flex: '0 0 auto', width: '96px', height: '96px', display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: '#fff', borderRadius: '20px', border: '4px dashed #ffb703', touchAction: 'pan-x', cursor: 'grab',
              opacity: drag?.kind === 'new' && drag.inventoryIndex === i ? 0.3 : 1,
            }}
          >
            <PieceIcon pieceId={id} size={64} />
          </div>
        ))}
      </div>

      {drag?.kind === 'new' && (
        <div style={{ position: 'fixed', left: `${drag.clientX}px`, top: `${drag.clientY}px`, transform: 'translate(-50%, -50%)', pointerEvents: 'none', zIndex: 10 }}>
          <PieceIcon pieceId={drag.pieceId} size={72} />
        </div>
      )}

      {book && (
        <div data-sticker-book style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 20, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ background: '#fff7e6', borderRadius: '32px', padding: '24px', maxWidth: '90vw', maxHeight: '85vh', overflowY: 'auto', position: 'relative' }}>
            <button data-close aria-label="Close" onClick={() => setBook(false)} style={{ ...big, position: 'absolute', top: '12px', right: '12px' }}>
              {'✖️'}
            </button>
            <div style={{ fontSize: '64px', textAlign: 'center', marginBottom: '12px' }}>{'\u{1F4D2}'}</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 96px)', gap: '14px' }}>
              {STICKERS.map((s) => {
                const has = earned.has(s.id);
                return (
                  <button
                    key={s.id}
                    data-sticker={s.id}
                    data-earned={has ? '' : undefined}
                    aria-label={has ? s.label : 'Not yet'}
                    onClick={() => has && talk(s.label)}
                    style={{
                      width: '96px', height: '96px', borderRadius: '50%', fontSize: '52px', cursor: 'pointer',
                      border: has ? '4px solid #ffb703' : '4px dashed #bbb', background: has ? '#fff' : 'transparent',
                    }}
                  >
                    <span style={has ? undefined : { filter: 'grayscale(1)', opacity: 0.2 }}>{s.emoji}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

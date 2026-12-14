import React, { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FONT } from '../../../../styles/darkTokens';

// The picker and its emoji dataset load only the first time the panel opens.
const EmojiPicker = lazy(() => import('emoji-picker-react'));
const loadSpanishEmojis = () => import('emoji-picker-react/data/emojis-es');

const PANEL_BG = '#161b27';
const PANEL_HEIGHT = 380;
const PANEL_GAP = 8;

// Maps the picker's theme variables onto the site's dark palette.
const PICKER_STYLE = {
    '--epr-dark-bg-color': PANEL_BG,
    '--epr-dark-picker-border-color': 'transparent',
    '--epr-dark-category-label-bg-color': 'rgba(22,27,39,0.95)',
    '--epr-dark-text-color': '#8ca0b6',
    '--epr-dark-search-input-bg-color': 'rgba(255,255,255,0.05)',
    '--epr-dark-search-input-bg-color-active': 'rgba(255,255,255,0.08)',
    '--epr-dark-hover-bg-color': 'rgba(255,255,255,0.08)',
    '--epr-dark-focus-bg-color': 'rgba(255,255,255,0.12)',
    '--epr-dark-highlight-color': '#eaf0f7',
    '--epr-dark-category-icon-active-color': '#eaf0f7',
    '--epr-dark-skin-tone-picker-menu-color': PANEL_BG,
    '--epr-search-border-color': 'rgba(255,255,255,0.10)',
    '--epr-search-input-border-radius': '10px',
    '--epr-picker-border-radius': '16px',
    '--epr-category-label-height': '32px',
    '--epr-emoji-size': '26px',
    '--epr-font-family': FONT,
};

function SmileIcon() {
    return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M8.5 14.5s1.3 1.8 3.5 1.8 3.5-1.8 3.5-1.8" />
            <path d="M9 9.5h.01M15 9.5h.01" />
        </svg>
    );
}

export default function EmojiPickerButton({ onSelect, locale, t }) {
    const [open, setOpen] = useState(false);
    const [pos, setPos] = useState(null);
    const rootRef = useRef(null);
    const panelRef = useRef(null);
    const isSpanish = String(locale || '').startsWith('es');

    useEffect(() => {
        if (!open) return undefined;
        const close = (e) => {
            if (rootRef.current?.contains(e.target) || panelRef.current?.contains(e.target)) return;
            setOpen(false);
        };
        const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
        document.addEventListener('mousedown', close);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', close);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    // The panel lives in a portal so card overflow can't clip it. It opens
    // above the button when there is room, otherwise below, right-aligned.
    useLayoutEffect(() => {
        if (!open) return undefined;
        const place = () => {
            const rect = rootRef.current?.getBoundingClientRect();
            if (!rect) return;
            const width = Math.min(340, window.innerWidth - 32);
            const left = Math.max(16, Math.min(rect.right - width, window.innerWidth - width - 16));
            const above = rect.top - PANEL_GAP - PANEL_HEIGHT >= 8;
            const top = above ? rect.top - PANEL_GAP - PANEL_HEIGHT : rect.bottom + PANEL_GAP;
            setPos({ top, left, width });
        };
        place();
        window.addEventListener('resize', place);
        window.addEventListener('scroll', place, true);
        return () => {
            window.removeEventListener('resize', place);
            window.removeEventListener('scroll', place, true);
        };
    }, [open]);

    return (
        <div ref={rootRef} className="relative">
            <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                aria-label={t('activity.emojiPicker')}
                aria-expanded={open}
                aria-haspopup="dialog"
                className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-white/[0.06] hover:text-white ${open ? 'bg-white/[0.06] text-white' : 'text-[#8ca0b6]'}`}
            >
                <SmileIcon />
            </button>
            {open && pos && createPortal(
                <div
                    ref={panelRef}
                    role="dialog"
                    aria-label={t('activity.emojiPicker')}
                    className="fixed z-[1000] overflow-hidden rounded-2xl border border-white/10 shadow-2xl"
                    style={{ top: pos.top, left: pos.left, width: pos.width, background: PANEL_BG }}
                >
                    <Suspense fallback={<div className="flex items-center justify-center text-[12px] text-[#6b7f95]" style={{ height: PANEL_HEIGHT }}>{t('activity.emojiLoading')}</div>}>
                        <EmojiPicker
                            theme="dark"
                            emojiStyle="native"
                            width="100%"
                            height={PANEL_HEIGHT}
                            lazyLoadEmojis
                            autoFocusSearch={false}
                            skinTonesDisabled
                            previewConfig={{ showPreview: false }}
                            emojiData={isSpanish ? loadSpanishEmojis : undefined}
                            labels={{
                                searchPlaceholder: t('activity.emojiSearch'),
                                searchLabel: t('activity.emojiSearch'),
                                searchResultsNone: t('activity.emojiNoResults'),
                                loading: t('activity.emojiLoading'),
                            }}
                            style={PICKER_STYLE}
                            onEmojiClick={(data) => onSelect(data.emoji)}
                        />
                    </Suspense>
                </div>,
                document.body,
            )}
        </div>
    );
}

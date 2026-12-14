import React, { useState, useEffect } from 'react';

// Base styles for all tabs
const tabBaseStyle = "px-4 py-2 text-sm font-medium text-center cursor-pointer";
// Styles for the non-selected tabs
const tabInactiveStyle = "text-white bg-custom-gray-light border-transparent";
// Styles for the selected tab
const tabActiveStyle = "text-white bg-primary-pink";

// A tab is identified by its `key` when given (stable across languages), otherwise by its label.
const tabId = (tab) => tab.key ?? tab.label;

const SiteTabs = ({ tabs, onTabChange, defaultTab, activeTab, variant }) => {
    const [internalActiveTab, setInternalActiveTab] = useState(defaultTab || tabId(tabs[0]));

    // Use activeTab prop if provided, otherwise fall back to internal state
    const currentTab = activeTab ?? internalActiveTab;

    useEffect(() => {
        if (defaultTab && defaultTab !== internalActiveTab) {
            setInternalActiveTab(defaultTab);
        }
    }, [defaultTab]);

    const handleTabClick = (tabLabel) => {
        if (onTabChange) {
            // External control - call the callback
            onTabChange(tabLabel);
        } else {
            // Internal control - update internal state
            setInternalActiveTab(tabLabel);
        }

        // Call individual tab's onSelect callback if it exists
        const tab = tabs.find(t => tabId(t) === tabLabel);
        if (tab && tab.onSelect) {
            tab.onSelect();
        }
    };

    // ── dark variant (glassmorphism / new UI) ──────────────────────────────────
    if (variant === 'dark') {
        const activeIdx = tabs.findIndex(t => tabId(t) === currentTab);
        const tabCount = tabs.length;
        const pct = 100 / tabCount;

        return (
            <div style={{ fontFamily: 'Roboto,system-ui,sans-serif' }}>
                <div style={{ position: 'relative', display: 'flex', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                    {tabs.map(tab => {
                        const isActive = currentTab === tabId(tab);
                        return (
                            <button
                                key={tabId(tab)}
                                onClick={() => handleTabClick(tabId(tab))}
                                onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.color = 'rgba(255,255,255,0.85)'; }}
                                onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.color = '#5d7189'; }}
                                style={{
                                    flex: 1,
                                    minWidth: 0,
                                    padding: '13px 2px',
                                    border: 'none',
                                    cursor: 'pointer',
                                    background: 'transparent',
                                    fontFamily: 'Roboto,system-ui,sans-serif',
                                    fontSize: 'clamp(11px, 3.1vw, 13px)',
                                    fontWeight: 700,
                                    color: isActive ? 'rgba(255,255,255,0.85)' : '#5d7189',
                                    transition: 'color .15s',
                                    whiteSpace: 'nowrap',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '6px',
                                }}
                            >
                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{tab.label}</span>
                                {tab.badge ? (
                                    <span style={{
                                        flexShrink: 0,
                                        borderRadius: '999px',
                                        background: 'rgba(255,255,255,0.14)',
                                        padding: '1px 7px',
                                        fontSize: '10px',
                                        fontWeight: 700,
                                        color: '#eaf0f7',
                                        lineHeight: '1.4',
                                    }}>
                                        {tab.badge}
                                    </span>
                                ) : null}
                            </button>
                        );
                    })}
                    {/* Sliding underline */}
                    <div style={{
                        position: 'absolute',
                        bottom: '-1px',
                        left: `${activeIdx * pct}%`,
                        width: `${pct}%`,
                        height: '2px',
                        background: 'rgba(255,255,255,0.85)',
                        borderRadius: '2px',
                        transition: 'left .25s cubic-bezier(.4,0,.2,1)',
                    }} />
                </div>
                <div style={{ padding: '16px' }}>
                    {tabs.map(tab => (
                        currentTab === tabId(tab) && <div key={tabId(tab)}>{tab.content}</div>
                    ))}
                </div>
            </div>
        );
    }

    // ── default (original pink) variant ────────────────────────────────────────
    return (
        <div>
            {/* Mobile-responsive tab container with overflow handling */}
            <div className="flex border-b-2 overflow-x-auto">
                {tabs.map(tab => (
                    <div
                        key={tabId(tab)}
                        className={`${tabBaseStyle} ${currentTab === tabId(tab) ? tabActiveStyle : tabInactiveStyle} flex-1 min-w-0`}
                        onClick={() => handleTabClick(tabId(tab))}
                    >
                        {/* Mobile-responsive text with truncation */}
                        <span className="flex min-w-0 items-center justify-center gap-2 text-xs sm:text-sm">
                            <span className="truncate">{tab.label}</span>
                            {tab.badge ? (
                                <span className="shrink-0 rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold leading-none text-white">
                                    {tab.badge}
                                </span>
                            ) : null}
                        </span>
                    </div>
                ))}
            </div>
            <div className="p-4">
                {tabs.map(tab => (
                    currentTab === tabId(tab) && <div key={tabId(tab)}>{tab.content}</div>
                ))}
            </div>
        </div>
    );
};

export default SiteTabs;

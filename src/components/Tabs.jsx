import React, { useLayoutEffect, useRef, useState } from "react";
import "./Tabs.css";

export default function Tabs({ tabs, activeTab, onTabChange }) {
  const listRef = useRef(null);
  const [mark, setMark] = useState({ x: 0, w: 0 });

  useLayoutEffect(() => {
    const list = listRef.current;
    const update = () => {
      const el = list.querySelector(".tab-button.active");
      if (el) setMark({ x: el.offsetLeft, w: el.offsetWidth });
    };
    update();
    const el = list.querySelector(".tab-button.active");
    // Rola só a faixa de abas, sem mexer na página.
    if (el) list.scrollTo({ left: el.offsetLeft - (list.clientWidth - el.offsetWidth) / 2, behavior: "smooth" });
    const observer = new ResizeObserver(update);
    observer.observe(list);
    return () => observer.disconnect();
  }, [activeTab]);

  return (
    <div className="tabs-container">
      <div className="tabs-list" ref={listRef} role="tablist">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            data-tour={`tab-${tab.id}`}
            aria-selected={activeTab === tab.id}
            className={`tab-button ${activeTab === tab.id ? "active" : ""}`}
            onClick={() => onTabChange(tab.id)}
            title={tab.title || undefined}
          >
            {tab.icon && <span className="tab-icon" aria-hidden="true">{tab.icon}</span>}
            <span className="tab-label">{tab.label}</span>
          </button>
        ))}
        <i className="tabs-indicator" style={{ transform: `translateX(${mark.x}px) scaleX(${mark.w / 100})` }} />
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { VStack } from '@astryxdesign/core/Layout';
import { Button } from '@astryxdesign/core/Button';

const NAV = [
  { id: 'setup-ca', label: 'CA Certificate', group: 'CUPS' },
  { id: 'setup-endpoints', label: 'Endpoints', group: 'CUPS' },
  { id: 'setup-chirpstack', label: 'ChirpStack' },
];

export default function SetupNav() {
  const items = NAV;
  const [active, setActive] = useState(items[0].id);
  const locked = useRef(false);
  const timer = useRef(null);
  const visible = useRef(new Set());

  const settle = () => {
    locked.current = false;
    const first = items.find((i) => visible.current.has(i.id));
    if (first) setActive(first.id);
  };
  // Hold the clicked highlight until smooth scrolling has stopped.
  const hold = (ms) => {
    locked.current = true;
    clearTimeout(timer.current);
    timer.current = setTimeout(settle, ms);
  };

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined;
    const vis = visible.current;
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((e) => (e.isIntersecting ? vis.add(e.target.id) : vis.delete(e.target.id)));
      if (locked.current) return;
      const first = items.find((i) => vis.has(i.id));
      if (first) setActive(first.id);
    }, { rootMargin: '0px 0px -60% 0px' });
    const observeSections = () => {
      const els = items.map((i) => document.getElementById(i.id)).filter(Boolean);
      els.forEach((el) => obs.observe(el));
      return els.length === items.length;
    };
    const mutations = new MutationObserver(() => {
      if (observeSections()) mutations.disconnect();
    });
    if (!observeSections()) mutations.observe(document.body, { childList: true, subtree: true });
    const onScroll = () => { if (locked.current) hold(150); };
    document.addEventListener('scroll', onScroll, true);
    return () => {
      mutations.disconnect();
      obs.disconnect();
      document.removeEventListener('scroll', onScroll, true);
      clearTimeout(timer.current);
    };
  }, [items]);

  const go = (id) => {
    setActive(id);
    hold(600);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <nav aria-label="Setup sections" style={{ paddingLeft: 16 }}>
      <VStack gap={1}>
        <div role="group" aria-label="CUPS">
          <div style={{ padding: '6px 12px', fontWeight: 600 }}>CUPS</div>
          <div style={{ paddingLeft: 16 }}>
            <VStack gap={1}>
              {items.filter((i) => i.group === 'CUPS').map((i) => (
                <Button key={i.id} label={i.label} size="sm" width="100%" variant={active === i.id ? 'primary' : 'ghost'} onClick={() => go(i.id)} />
              ))}
            </VStack>
          </div>
        </div>
        {items.filter((i) => !i.group).map((i) => (
          <div key={i.id}>
            <button type="button" onClick={() => go(i.id)} aria-current={active === i.id ? 'location' : undefined}
              style={{ display: 'block', width: '100%', padding: '6px 12px', border: 0, borderRadius: 8, textAlign: 'left', font: 'inherit', fontWeight: 600, cursor: 'pointer', background: active === i.id ? '#ededed' : 'transparent', color: active === i.id ? '#171717' : 'inherit' }}>
              {i.label}
            </button>
          </div>
        ))}
      </VStack>
    </nav>
  );
}


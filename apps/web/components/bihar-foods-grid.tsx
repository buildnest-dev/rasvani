'use client';

import { BiharDishImage } from '@/components/bihar-dish-image';
import { biharFoodShots } from '@/components/bihar-food-motion';
import { watchFoodStudio } from '@/components/bihar-food-studio';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';

export type BiharFoodCard = { id: string; name: string; category: string; image: string; imageAlt: string; place: string; href: string; group: 'sweets' | 'snacks' | 'other' };
const filters = [['all', 'All'], ['sweets', 'Sweets'], ['snacks', 'Snacks'], ['other', 'Other traditions']] as const;

// Keep the existing gallery URLs in sync with the shared food images.
const galleryImageNames = new Set([
  'snack-batisa.webp',
  'snack-besan-sev.webp',
  'snack-chana-bhunja.webp',
  'snack-gur-chikki.webp',
  'snack-masala-makhana.webp',
  'snack-murmura-ladoo.webp',
  'snack-murmura.webp',
  'snack-nimki.webp',
  'snack-sattu-ladoo.webp',
  'snack-sattu-mathri.webp',
  'snack-thekua.webp',
  'snack-til-gur-ladoo.webp',
]);

function galleryImage(source: string) {
  const filename = source.slice('/images/'.length);
  return source.startsWith('/images/') && galleryImageNames.has(filename)
    ? '/images/bihar-gallery/' + filename
    : source;
}

export function BiharFoodsGrid({ items }: { items: BiharFoodCard[] }) {
  const [filter, setFilter] = useState<(typeof filters)[number][0]>('all');
  const [term, setTerm] = useState('');
  const grid = useRef<HTMLDivElement>(null);
  const shown = useMemo(() => {
    const needle = term.trim().toLowerCase();
    return items.filter((item) => (filter === 'all' || item.group === filter) && (!needle || `${item.name} ${item.place}`.toLowerCase().includes(needle)));
  }, [items, filter, term]);

  useEffect(() => {
    const scenes = grid.current?.querySelectorAll<HTMLElement>('.bh-card-img[data-food-motion]');
    if (scenes?.length) return watchFoodStudio(scenes);
  }, [shown]);

  return <>
    <div className="bh-tools">
      <div className="bh-chips" role="group" aria-label="Filter foods">{filters.map(([value, label]) => <button key={value} type="button" aria-pressed={filter === value} className={`chip ${filter === value ? 'is-on' : ''}`} onClick={() => setFilter(value)}>{label}</button>)}</div>
      <label className="bh-search"><span className="sr-only">Search Bihar foods</span><input type="search" value={term} onChange={(event) => setTerm(event.target.value)} placeholder="Search a food or place" maxLength={60} /></label>
    </div>
    {shown.length === 0 ? <p className="notice">No foods match. Try another name.</p> : <div className="bh-grid" ref={grid}>{shown.map((item, index) => {
      const shot = biharFoodShots[item.id];
      return <Link key={item.id} href={item.href} className="bh-card">
        <span className="bh-card-img" data-food-motion={shot ? item.id : undefined} data-food-delay={shot ? (index % 5) * 96 : undefined} data-food-texture={shot ? galleryImage(item.image) : undefined}>
          <BiharDishImage
            src={galleryImage(item.image)}
            alt={item.imageAlt}
            fill
            quality={90}
            sizes="(max-width: 640px) 46vw, (max-width: 1000px) 31vw, (max-width: 1319px) 19vw, 236px"
          />
          {shot && <span className="bh-photo-effects" aria-hidden="true">
            <canvas className="bh-food-render" />
          </span>}
        </span>
        <strong>{item.name}</strong><small>{item.category}</small><em>{item.place}</em>
      </Link>;
    })}</div>}
  </>;
}

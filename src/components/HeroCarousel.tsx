import React, { useEffect, useRef, useState } from 'react';
import { Link } from '../lib/router';

interface CarouselItem {
  content: React.ReactNode;
  href?: string;
}

function SlideSkeleton() {
  return (
    <div className="h-full border rounded-lg p-4 space-y-4 animate-pulse bg-muted">
      <div className="h-full bg-muted-foreground/30 rounded" />
    </div>
  );
}

export function HeroCarousel({ items }: { items: CarouselItem[] }) {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [failedSlides, setFailedSlides] = useState<Set<number>>(new Set());
  const [hovered, setHovered] = useState(false);
  const [dragOffset, setDragOffset] = useState(0);
  const dragStartX = useRef<number | null>(null);

  useEffect(() => {
    if (items.length <= 1 || hovered) return;
    const timer = window.setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % items.length);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [items.length, hovered]);

  if (!items.length) return null;

  const handleTouchStart = (e: React.TouchEvent) => {
    dragStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (dragStartX.current === null) return;
    const dx = (e.touches[0]?.clientX ?? dragStartX.current) - dragStartX.current;
    setDragOffset(dx);
  };

  const handleTouchEnd = () => {
    if (dragStartX.current === null) return;
    if (dragOffset < -50) {
      setCurrentSlide((prev) => (prev + 1) % items.length);
    } else if (dragOffset > 50) {
      setCurrentSlide((prev) => (prev - 1 + items.length) % items.length);
    }
    dragStartX.current = null;
    setDragOffset(0);
  };

  const renderSlideContent = (item: CarouselItem, idx: number) => {
    if (failedSlides.has(idx)) {
      return <SlideSkeleton />;
    }
    const content =
      React.isValidElement(item.content) &&
      typeof item.content.type === 'string' &&
      item.content.type.toLowerCase() === 'img'
        ? React.cloneElement(
            item.content as React.ReactElement<React.ImgHTMLAttributes<HTMLImageElement>>,
            {
              onError: () => {
                setFailedSlides((prev) => {
                  const next = new Set(prev);
                  next.add(idx);
                  return next;
                });
              },
            },
          )
        : item.content;

    if (item.href) {
      return (
        <Link href={item.href}>
          <div className="cursor-pointer">{content}</div>
        </Link>
      );
    }
    return content;
  };

  return (
    <div
      className="relative border my-5 rounded-lg"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      <div className="rounded-lg overflow-hidden">
        <div
          className="flex transition-transform duration-500 ease-out"
          style={{
            transform: `translate3d(calc(-${currentSlide * 100}% + ${dragOffset}px), 0, 0)`,
          }}
        >
          {items.map((item, idx) => (
            <div key={idx} className="w-full min-w-full shrink-0">
              {renderSlideContent(item, idx)}
            </div>
          ))}
        </div>
      </div>

      {items.length > 1 && (
        <div className="absolute bottom-3 left-1/2 transform -translate-x-1/2 flex space-x-2 bg-muted-foreground/50 p-1 rounded-lg">
          {items.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setCurrentSlide(idx)}
              aria-label={`Slide ${idx + 1}`}
              className={`h-2 w-2 rounded-full transition-all ${
                currentSlide === idx ? 'bg-background' : 'bg-muted-foreground'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

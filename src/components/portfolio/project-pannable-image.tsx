import { useCallback, useEffect, useRef, useState, type CSSProperties, type ImgHTMLAttributes, type KeyboardEvent, type PointerEvent } from 'react';
import { RotateCcw } from 'lucide-react';

type ProjectPannableImageProps = ImgHTMLAttributes<HTMLImageElement> & {
  instructions: string;
  resetLabel: string;
  viewportClassName?: string;
};

export function ProjectPannableImage({
  alt = '',
  className,
  instructions,
  resetLabel,
  viewportClassName = '',
  onLoad,
  ...imageProps
}: ProjectPannableImageProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const dragStart = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const initialScroll = useRef({ left: 0, top: 0 });
  const didDrag = useRef(false);
  const userPanned = useRef(false);
  const [pannable, setPannable] = useState(false);
  const [hasMoved, setHasMoved] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [coverSize, setCoverSize] = useState<{ width: number; height: number } | null>(null);

  const measureOverflow = useCallback(() => {
    const viewport = viewportRef.current;
    const image = imageRef.current;
    if (!viewport || !image?.naturalWidth || !image.naturalHeight || !viewport.clientWidth || !viewport.clientHeight) return;

    const scale = Math.max(viewport.clientWidth / image.naturalWidth, viewport.clientHeight / image.naturalHeight);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    const overflowX = Math.max(0, width - viewport.clientWidth);
    const overflowY = Math.max(0, height - viewport.clientHeight);
    const positions = window.getComputedStyle(image).objectPosition.split(/\s+/);
    const positionFraction = (position: string | undefined) => {
      if (!position || position === 'center') return 0.5;
      if (position === 'left' || position === 'top') return 0;
      if (position === 'right' || position === 'bottom') return 1;
      const percent = Number.parseFloat(position);
      return position.endsWith('%') && Number.isFinite(percent) ? percent / 100 : 0.5;
    };
    const left = overflowX * positionFraction(positions[0]);
    const top = overflowY * positionFraction(positions[1] ?? positions[0]);

    setCoverSize(current => current && Math.abs(current.width - width) < 0.5 && Math.abs(current.height - height) < 0.5
      ? current
      : { width, height });
    setPannable(overflowX > 1 || overflowY > 1);
    if (!userPanned.current) {
      initialScroll.current = { left, top };
      if (Math.abs(viewport.scrollLeft - left) > 1) viewport.scrollLeft = left;
      if (Math.abs(viewport.scrollTop - top) > 1) viewport.scrollTop = top;
    }
  }, []);

  useEffect(() => {
    const viewport = viewportRef.current;
    const image = imageRef.current;
    if (!viewport || !image) return;

    initialScroll.current = { left: 0, top: 0 };
    userPanned.current = false;
    setCoverSize(null);
    setPannable(false);
    setHasMoved(false);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measureOverflow);
    observer?.observe(viewport);
    observer?.observe(image);
    window.addEventListener('resize', measureOverflow);
    measureOverflow();

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measureOverflow);
    };
  }, [measureOverflow, imageProps.src]);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!pannable || (event.pointerType === 'mouse' && event.button !== 0)) return;
    didDrag.current = false;
    dragStart.current = {
      x: event.clientX,
      y: event.clientY,
      left: event.currentTarget.scrollLeft,
      top: event.currentTarget.scrollTop,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const start = dragStart.current;
    if (!start) return;
    if (Math.abs(event.clientX - start.x) > 3 || Math.abs(event.clientY - start.y) > 3) {
      didDrag.current = true;
      userPanned.current = true;
    }
    event.currentTarget.scrollLeft = start.left - (event.clientX - start.x);
    event.currentTarget.scrollTop = start.top - (event.clientY - start.y);
  };

  const endDrag = () => {
    dragStart.current = null;
    setDragging(false);
    window.setTimeout(() => {
      didDrag.current = false;
    }, 0);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!pannable) return;
    const step = 72;
    const scrollByKey: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const scroll = scrollByKey[event.key];

    if (scroll) {
      userPanned.current = true;
      event.preventDefault();
      event.currentTarget.scrollBy({ left: scroll[0], top: scroll[1], behavior: 'smooth' });
    } else if (event.key === 'Home') {
      event.preventDefault();
      userPanned.current = false;
      event.currentTarget.scrollTo({ ...initialScroll.current, behavior: 'smooth' });
    } else if (event.key === 'End') {
      event.preventDefault();
      userPanned.current = true;
      event.currentTarget.scrollTo({ left: event.currentTarget.scrollWidth, top: event.currentTarget.scrollHeight, behavior: 'smooth' });
    }
  };

  const coverStyle: CSSProperties = coverSize
    ? { width: coverSize.width, height: coverSize.height, maxWidth: 'none', maxHeight: 'none', objectFit: 'cover' }
    : {};

  return (
    <div
      ref={viewportRef}
      className={`project-pan-image-viewport ${viewportClassName}`.trim()}
      role={pannable ? 'region' : undefined}
      aria-label={pannable ? [alt, instructions].filter(Boolean).join('. ') : undefined}
      aria-keyshortcuts={pannable ? 'ArrowLeft ArrowRight ArrowUp ArrowDown Home End' : undefined}
      tabIndex={pannable ? 0 : undefined}
      data-pannable={pannable || undefined}
      data-dragging={dragging || undefined}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onClickCapture={event => {
        if (!didDrag.current) return;
        event.preventDefault();
        event.stopPropagation();
        didDrag.current = false;
      }}
      onScroll={event => {
        const viewport = event.currentTarget;
        setHasMoved(Math.abs(viewport.scrollLeft - initialScroll.current.left) > 1 || Math.abs(viewport.scrollTop - initialScroll.current.top) > 1);
      }}
      onKeyDown={handleKeyDown}
    >
      <img
        {...imageProps}
        ref={imageRef}
        alt={alt}
        className={className}
        style={{ ...imageProps.style, ...coverStyle }}
        draggable={false}
        onLoad={event => {
          measureOverflow();
          onLoad?.(event);
        }}
      />
      {pannable && hasMoved && (
        <button
          className="project-pan-image-reset"
          type="button"
          aria-label={resetLabel}
          title={resetLabel}
          onPointerDown={event => event.stopPropagation()}
          onClick={() => {
            userPanned.current = false;
            viewportRef.current?.scrollTo({ ...initialScroll.current, behavior: 'smooth' });
          }}
        >
          <RotateCcw aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

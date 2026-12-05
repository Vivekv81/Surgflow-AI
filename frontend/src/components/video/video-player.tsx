"use client";

import { forwardRef, useImperativeHandle, useRef } from "react";

export interface VideoPlayerHandle {
  seek: (seconds: number) => void;
}

export const VideoPlayer = forwardRef<
  VideoPlayerHandle,
  {
    src: string;
    poster?: string;
    onTimeUpdate?: (seconds: number) => void;
    className?: string;
  }
>(function VideoPlayer({ src, poster, onTimeUpdate, className }, ref) {
  const elementRef = useRef<HTMLVideoElement>(null);

  useImperativeHandle(ref, () => ({
    seek(seconds: number) {
      const element = elementRef.current;
      if (!element) return;
      element.currentTime = Math.max(0, seconds);
      void element.play().catch(() => undefined);
    },
  }));

  return (
    <video
      ref={elementRef}
      src={src}
      poster={poster}
      controls
      playsInline
      preload="metadata"
      onTimeUpdate={(event) => onTimeUpdate?.(event.currentTarget.currentTime)}
      className={className}
    />
  );
});

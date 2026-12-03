import React, { useEffect, useRef, useState } from 'react';
import { IOSSpinner } from '../common/IOSActivityIndicator';
import { loadYouTubeEmbedAPI, type YTEmbedController } from '../../utils/naadVideoCatalog';

interface VerifiedKirtanStageProps {
  videoId: string;
  title: string;
  subtitle?: string;
  autoPlay?: boolean;
  onTimeUpdate?: (sec: number, dur: number, playing: boolean) => void;
}

export const VerifiedKirtanStage: React.FC<VerifiedKirtanStageProps> = ({
  videoId,
  title,
  subtitle,
  autoPlay = true,
  onTimeUpdate,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTEmbedController | null>(null);
  const onTimeRef = useRef(onTimeUpdate);
  onTimeRef.current = onTimeUpdate;

  const [isLoading, setIsLoading] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [embedErr, setEmbedErr] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setEmbedErr(null);

    const mount = async () => {
      try {
        const YT = await loadYouTubeEmbedAPI();
        if (cancelled || !hostRef.current) return;

        if (playerRef.current) {
          playerRef.current.loadVideoById(videoId);
          setIsLoading(false);
          return;
        }

        hostRef.current.innerHTML = '';
        const target = document.createElement('div');
        hostRef.current.appendChild(target);

        playerRef.current = new YT.Player(target, {
          videoId,
          host: 'https://www.youtube-nocookie.com',
          playerVars: {
            autoplay: autoPlay ? 1 : 0,
            playsinline: 1,
            rel: 0,
            modestbranding: 1,
            iv_load_policy: 3,
          },
          events: {
            onReady: (e) => {
              if (cancelled) return;
              setIsLoading(false);
              if (autoPlay) {
                try {
                  e.target.playVideo();
                } catch {}
              }
            },
            onStateChange: (e) => {
              if (cancelled) return;
              const playingNow = e.data === YT.PlayerState.PLAYING;
              setIsPlaying(playingNow);
              if (e.data === YT.PlayerState.PLAYING) {
                setEmbedErr(null);
              }
            },
            onError: () => {
              if (cancelled) return;
              setIsLoading(false);
              setIsPlaying(false);
              setEmbedErr('वीडियो लोड करने में समस्या आई — कृपया इंटरनेट या दूसरा कीर्तन जांचें।');
            },
          },
        });
      } catch {
        if (!cancelled) {
          setIsLoading(false);
          setEmbedErr('कीर्तन प्लेयर आरंभ नहीं हो सका।');
        }
      }
    };

    void mount();

    return () => {
      cancelled = true;
    };
  }, [videoId, autoPlay]);

  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      const p = playerRef.current;
      if (!p) return;
      try {
        const t = p.getCurrentTime();
        const d = p.getDuration();
        if (Number.isFinite(t)) {
          onTimeRef.current?.(t, Number.isFinite(d) && d > 0 ? d : 0, true);
        }
      } catch {}
    }, 500);
    return () => window.clearInterval(id);
  }, [isPlaying]);

  useEffect(() => {
    return () => {
      try {
        playerRef.current?.destroy();
      } catch {}
      playerRef.current = null;
    };
  }, []);

  return (
    <div className="rounded-[16px] overflow-hidden bg-[#141413] border border-amber-900/15">
      <div className="relative w-full aspect-video bg-[#141413]">
        <div ref={hostRef} className="w-full h-full [&>iframe]:w-full [&>iframe]:h-full [&>iframe]:border-0" />
        {isLoading && (
          <div className="absolute inset-0 bg-[#141413] flex flex-col items-center justify-center gap-2 text-[#FAF8F4]">
            <IOSSpinner size="md" theme="current" />
            <span className="text-xs font-serif text-[#FEF08A]">कीर्तन धारा जुड़ रही है...</span>
          </div>
        )}
        {embedErr && (
          <div className="absolute inset-0 bg-[#141413] flex items-center justify-center p-4 text-center">
            <p className="text-xs font-serif text-[#FAF8F4]">{embedErr}</p>
          </div>
        )}
      </div>
      <div className="px-3 py-2 bg-[#1C140D] text-[#FAF8F4] flex items-center justify-between gap-2">
        <span className="font-serif font-semibold text-xs truncate text-[#FEF08A]">{title}</span>
        {subtitle && (
          <span className="text-[10px] font-mono text-amber-200/80 whitespace-nowrap shrink-0">
            {subtitle}
          </span>
        )}
      </div>
    </div>
  );
};

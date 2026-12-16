import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  GraduationCap,
  RefreshCw,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { toast } from '../components/Toaster';
import type { ServerInfo } from '../lib/api';
import { useRouter } from '../lib/router';
import { BRAND_NAME } from '../lib/storage';

interface Ripple {
  x: number;
  y: number;
  radius: number;
  opacity: number;
  born: number;
}

const LIGHT_BASE = { r: 148, g: 163, b: 184, a: 0.16 };
const DARK_BASE = { r: 255, g: 255, b: 255, a: 0.13 };

function mixRgba(
  c1: { r: number; g: number; b: number; a: number },
  c2: { r: number; g: number; b: number; a: number },
  t: number,
) {
  const r = Math.round(c1.r + (c2.r - c1.r) * t);
  const g = Math.round(c1.g + (c2.g - c1.g) * t);
  const b = Math.round(c1.b + (c2.b - c1.b) * t);
  const a = c1.a + (c2.a - c1.a) * t;
  return `rgba(${r},${g},${b},${a.toFixed(3)})`;
}

function InteractiveGridBg({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const smoothMouse = useRef({ x: -9999, y: -9999 });
  const rawMouse = useRef({ x: -9999, y: -9999 });
  const ripplesRef = useRef<Ripple[]>([]);
  const rafRef = useRef<number>(0);
  const sizeRef = useRef({ w: 0, h: 0 });

  const displace = useCallback(
    (
      gx: number,
      gy: number,
      ix: number,
      iy: number,
      cursor: { x: number; y: number },
      ripples: Ripple[],
      cols: number,
      rows: number,
    ) => {
      const edgeX = Math.min(ix / 1.5, (cols - 1 - ix) / 1.5, 1);
      const edgeY = Math.min(iy / 1.5, (rows - 1 - iy) / 1.5, 1);
      const damping = edgeX * edgeX * edgeY * edgeY;
      const dx = gx - cursor.x;
      const dy = gy - cursor.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const proximity = Math.max(0, 1 - dist / 260) * damping;
      let rxOff = 0;
      let ryOff = 0;

      for (const rp of ripples) {
        const rx = gx - rp.x;
        const ry = gy - rp.y;
        const ringDist = Math.sqrt(rx * rx + ry * ry) - rp.radius;
        if (Math.abs(ringDist) < 55) {
          const force = (1 - Math.abs(ringDist) / 55) * rp.opacity * 18 * damping;
          const angle = Math.atan2(ry, rx);
          const dir = ringDist < 0 ? -1 : 1;
          rxOff += -(Math.cos(angle) * force * dir);
          ryOff += -(Math.sin(angle) * force * dir);
        }
      }

      if (dist < 260 && dist > 0 && damping > 0) {
        const norm = dist / 260;
        const pull =
          (norm < 0.01 ? 0 : (1 - norm) * (1 - norm) * Math.min(1, dist / 60)) *
          24 *
          damping;
        const angle = Math.atan2(dy, dx);
        return {
          pt: {
            x: gx - Math.cos(angle) * pull + rxOff,
            y: gy - Math.sin(angle) * pull + ryOff,
          },
          proximity,
        };
      }

      return {
        pt: { x: gx + rxOff, y: gy + ryOff },
        proximity,
      };
    },
    [],
  );

  const drawFrame = useCallback(
    (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const { w, h } = sizeRef.current;
      const cursor = smoothMouse.current;
      const ripples = ripplesRef.current;
      const isDark =
        typeof document !== 'undefined' &&
        document.documentElement.classList.contains('dark');

      const palette = isDark
        ? {
            bg: '#0f172a',
            lineBase: DARK_BASE,
            lineActive: { r: 99, g: 102, b: 241, a: 0.9 },
            nodeActive: { r: 99, g: 102, b: 241, a: 1 },
            glow: '99,102,241',
            ripple: '129,140,248',
            dotColor: 'rgba(255,255,255,0.05)',
          }
        : {
            bg: '#f8fafc',
            lineBase: LIGHT_BASE,
            lineActive: { r: 79, g: 70, b: 229, a: 0.85 },
            nodeActive: { r: 79, g: 70, b: 229, a: 1 },
            glow: '79,70,229',
            ripple: '99,102,241',
            dotColor: 'rgba(100,116,139,0.08)',
          };

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = palette.bg;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = palette.dotColor;
      for (let x = 14; x < w; x += 28) {
        for (let y = 14; y < h; y += 28) {
          ctx.beginPath();
          ctx.arc(x, y, 0.7, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        const ageSec = (now - rp.born) / 1000;
        rp.radius = Math.max(0, 400 * ageSec);
        rp.opacity = Math.max(0, 1 - 1.2 * ageSec);
        if (rp.opacity <= 0) ripples.splice(i, 1);
      }

      const cols = Math.max(2, Math.ceil(w / 55)) + 1;
      const rows = Math.max(2, Math.ceil(h / 55)) + 1;
      const cellW = w / (cols - 1);
      const cellH = h / (rows - 1);

      const pts: Array<Array<{ x: number; y: number }>> = [];
      const prox: number[][] = [];
      for (let r = 0; r < rows; r++) {
        pts[r] = [];
        prox[r] = [];
        for (let c = 0; c < cols; c++) {
          const { pt, proximity } = displace(
            c * cellW,
            r * cellH,
            c,
            r,
            cursor,
            ripples,
            cols,
            rows,
          );
          pts[r][c] = pt;
          prox[r][c] = proximity;
        }
      }

      const drawSeg = (
        p1: { x: number; y: number },
        p2: { x: number; y: number },
        m1: number,
        m2: number,
      ) => {
        const avg = (m1 + m2) / 2;
        const smooth = avg * avg * (3 - 2 * avg);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.strokeStyle = mixRgba(palette.lineBase, palette.lineActive, smooth);
        ctx.lineWidth = 0.8 + 0.7 * smooth;
        ctx.stroke();
      };

      ctx.lineCap = 'butt';
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols - 1; c++) {
          drawSeg(pts[r][c], pts[r][c + 1], prox[r][c], prox[r][c + 1]);
        }
      }
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows - 1; r++) {
          drawSeg(pts[r][c], pts[r + 1][c], prox[r][c], prox[r + 1][c]);
        }
      }

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const pt = pts[r][c];
          const pVal = prox[r][c];
          const sVal = pVal * pVal * (3 - 2 * pVal);
          const nodeR = 1.8 + 1.4 * sVal;
          if (sVal > 0.3) {
            const glowR = nodeR + ((sVal - 0.3) / 0.7) * 6;
            const grad = ctx.createRadialGradient(
              pt.x,
              pt.y,
              0.5 * nodeR,
              pt.x,
              pt.y,
              glowR,
            );
            grad.addColorStop(
              0,
              `rgba(${palette.glow},${(0.3 * sVal).toFixed(3)})`,
            );
            grad.addColorStop(1, `rgba(${palette.glow},0)`);
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, glowR, 0, Math.PI * 2);
            ctx.fillStyle = grad;
            ctx.fill();
          }
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, nodeR, 0, Math.PI * 2);
          ctx.fillStyle = mixRgba(
            { r: 255, g: 255, b: 255, a: 0.2 },
            palette.nodeActive,
            sVal,
          );
          ctx.fill();
        }
      }

      for (const rp of ripples) {
        const rad = Math.max(0, rp.radius);
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rad, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${palette.ripple},${(0.28 * rp.opacity).toFixed(3)})`;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    },
    [displace],
  );

  const tick = useCallback(
    (now: number) => {
      smoothMouse.current.x +=
        (rawMouse.current.x - smoothMouse.current.x) * 0.08;
      smoothMouse.current.y +=
        (rawMouse.current.y - smoothMouse.current.y) * 0.08;
      drawFrame(now);
      rafRef.current = requestAnimationFrame(tick);
    },
    [drawFrame],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = w;
      canvas.height = h;
      sizeRef.current = { w, h };
    };
    onResize();
    window.addEventListener('resize', onResize);
    const onMove = (e: MouseEvent) => {
      rawMouse.current = { x: e.clientX, y: e.clientY };
    };
    const onClick = (e: MouseEvent) => {
      ripplesRef.current.push({
        x: e.clientX,
        y: e.clientY,
        radius: 0,
        opacity: 1,
        born: performance.now(),
      });
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('click', onClick);
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('click', onClick);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [tick]);

  return (
    <div
      className={`relative w-full min-h-screen overflow-x-hidden bg-[#f8fafc] dark:bg-[#0f172a] text-slate-900 dark:text-slate-100 ${className}`}
    >
      <canvas
        ref={canvasRef}
        className="fixed inset-0 w-full h-full z-0 pointer-events-none"
      />
      <div className="relative z-10">{children}</div>
    </div>
  );
}

function WhatsAppIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M12.031 2C6.515 2 2.031 6.484 2.031 12c0 1.766.469 3.484 1.344 5l-1.391 5.078 5.203-1.359c1.484.812 3.141 1.25 4.844 1.25 5.516 0 10-4.484 10-10S17.547 2 12.031 2zm5.828 14.125c-.25.703-1.438 1.344-2 1.422-.516.078-1.188.109-1.922-.125-.453-.141-1.031-.328-1.766-.641-3.094-1.328-5.109-4.469-5.266-4.672-.156-.203-1.266-1.688-1.266-3.219 0-1.531.797-2.281 1.078-2.594.281-.312.609-.391.812-.391.203 0 .406 0 .578.016.188.016.438-.078.688.516.25.609.859 2.094.938 2.25.078.156.125.328.031.531-.094.203-.156.328-.312.5-.156.172-.312.391-.453.516-.141.141-.297.297-.125.594.172.297.766 1.266 1.641 2.047 1.125 1 2.078 1.312 2.375 1.453.297.141.469.125.641-.078.172-.203.75-.875.953-1.172.203-.297.406-.25.672-.141.266.109 1.703.797 1.984.938.281.141.469.219.531.344.078.125.078.734-.172 1.437z" />
    </svg>
  );
}

function LearningIllustration() {
  return (
    <div className="relative w-full max-w-[280px] sm:max-w-[320px] mx-auto aspect-square flex items-center justify-center">
      <svg
        viewBox="0 0 400 400"
        className="w-full h-full drop-shadow-md"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <circle cx="200" cy="200" r="160" fill="#EEF4FF" />
        <circle cx="200" cy="200" r="125" fill="#E0EDFF" opacity="0.6" />
        <g filter="url(#dropShadow1)">
          <circle cx="95" cy="120" r="32" fill="#FFFFFF" />
          <circle cx="95" cy="120" r="28" fill="#FEE2E2" />
          <circle cx="95" cy="116" r="14" fill="#E08B7B" />
          <path d="M83 140C83 130 88 126 95 126C102 126 107 130 107 140" fill="#1E293B" />
          <path
            d="M85 110C85 102 105 102 105 110C105 112 103 118 103 118C99 116 91 116 87 118C87 118 85 112 85 110Z"
            fill="#1E293B"
          />
        </g>
        <g filter="url(#dropShadow1)">
          <circle cx="85" cy="265" r="28" fill="#FFFFFF" />
          <circle cx="85" cy="265" r="24" fill="#FEF3C7" />
          <circle cx="85" cy="262" r="12" fill="#F59E0B" />
          <path d="M75 284C75 275 79 272 85 272C91 272 95 275 95 284" fill="#EF4444" />
          <path
            d="M76 256C76 250 94 250 94 256C94 258 92 262 92 262C88 261 82 261 78 262C78 262 76 258 76 256Z"
            fill="#1E293B"
          />
        </g>
        <g filter="url(#dropShadow1)">
          <circle cx="315" cy="265" r="30" fill="#FFFFFF" />
          <circle cx="315" cy="265" r="26" fill="#CCFBF1" />
          <circle cx="315" cy="260" r="13" fill="#D97706" />
          <path d="M304 286C304 277 308 273 315 273C322 273 326 277 326 286" fill="#0284C7" />
          <path
            d="M305 253C305 247 325 247 325 253C325 255 323 259 323 259C319 258 311 258 307 259C307 259 305 255 305 253Z"
            fill="#1E293B"
          />
        </g>
        <g filter="url(#dropShadow1)">
          <circle cx="310" cy="115" r="18" fill="#FFFFFF" />
          <path
            d="M305 116L313 111L305 106V110H302C299.8 110 298 111.8 298 114V117H300V114C300 112.9 300.9 112 302 112H305V116Z"
            fill="#EF4444"
          />
        </g>
        <rect x="140" y="85" width="130" height="235" rx="24" fill="#0F172A" />
        <rect x="146" y="93" width="118" height="219" rx="18" fill="#F8FAFC" />
        <rect x="180" y="98" width="40" height="5" rx="2.5" fill="#CBD5E1" />
        <g>
          <path d="M165 312C165 270 175 252 200 252C225 252 235 270 235 312" fill="#F97316" />
          <rect x="194" y="235" width="12" height="20" fill="#C27863" />
          <circle cx="200" cy="225" r="19" fill="#C27863" />
          <path
            d="M185 220C185 208 215 206 218 217C218 221 216 226 216 226C210 224 195 224 188 227C188 227 185 223 185 220Z"
            fill="#0F172A"
          />
          <circle cx="204" cy="222" r="2.5" fill="#0F172A" />
          <path
            d="M207 228C207 232 201 233 199 229"
            stroke="#0F172A"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M210 260L230 235"
            stroke="#C27863"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <path d="M228 238L252 220V248L228 238Z" fill="#EF4444" />
          <ellipse cx="252" cy="234" rx="4" ry="14" fill="#DC2626" />
          <rect x="220" y="232" width="10" height="12" rx="3" fill="#0F172A" />
          <path
            d="M226 242L222 254"
            stroke="#0F172A"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path
            d="M260 225C264 228 266 232 266 235C266 238 264 242 260 245"
            stroke="#F59E0B"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M266 219C272 224 275 229 275 235C275 241 272 246 266 251"
            stroke="#F59E0B"
            strokeWidth="3"
            strokeLinecap="round"
            opacity="0.6"
          />
        </g>
        <defs>
          <filter
            id="dropShadow1"
            x="50"
            y="80"
            width="300"
            height="230"
            filterUnits="userSpaceOnUse"
            colorInterpolationFilters="sRGB"
          >
            <feDropShadow
              dx="0"
              dy="8"
              stdDeviation="8"
              floodColor="#0F172A"
              floodOpacity="0.08"
            />
          </filter>
        </defs>
      </svg>
    </div>
  );
}

export function AuthPage({ serverInfo }: { serverInfo?: ServerInfo | null }) {
  const router = useRouter();
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState<string[]>(['', '', '', '', '', '']);
  const [focusedIdx, setFocusedIdx] = useState(0);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [smsType, setSmsType] = useState<'1' | '0'>('1');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [method, setMethod] = useState<'whatsapp' | 'sms' | null>(null);
  const [resending, setResending] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [confirmed, setConfirmed] = useState(false);

  const isDirectLoginOpen = serverInfo?.isDirectLoginOpen ?? true;
  const tgBot = serverInfo?.tg_bot || '';
  const brandName = (serverInfo?.webName || '').trim() || BRAND_NAME;

  useEffect(() => {
    if (countdown <= 0) return;
    const id = window.setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [countdown]);

  useEffect(() => {
    if (step === 'otp') {
      setFocusedIdx(0);
      const id = window.setTimeout(() => otpRefs.current[0]?.focus(), 100);
      return () => window.clearTimeout(id);
    }
  }, [step]);

  const sendOtp = async (selectedType: '1' | '0') => {
    const cleanPhone = phone.trim().replace(/\D/g, '');
    if (!cleanPhone || !/^[6-9][0-9]{9}$/.test(cleanPhone)) {
      const msg = 'Please enter a valid 10-digit mobile number.';
      setError(msg);
      toast.error(msg);
      return;
    }

    setError('');
    setLoading(true);
    setMethod(selectedType === '1' ? 'whatsapp' : 'sms');
    setSmsType(selectedType);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phoneNumber: cleanPhone,
          smsType: selectedType,
          fallback: 'false',
        }),
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        const msg =
          data?.message || 'Failed to send OTP. Please try again.';
        setError(msg);
        toast.error(msg);
        return;
      }
      toast.success(
        data?.message ||
          `OTP sent via ${selectedType === '1' ? 'WhatsApp' : 'SMS'}!`,
      );
      setStep('otp');
      setOtp(['', '', '', '', '', '']);
      setCountdown(0);
    } catch {
      const msg =
        'Failed to connect to server. Please check your network and try again.';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
      setMethod(null);
    }
  };

  const handleResendOtp = async (selectedType: '1' | '0') => {
    if (countdown > 0 || resending) return;
    const cleanPhone = phone.trim().replace(/\D/g, '');
    if (!cleanPhone) return;

    setResending(true);
    setError('');
    try {
      const res = await fetch('/api/auth/resend-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phoneNumber: cleanPhone,
          smsType: selectedType,
          fallback: 'false',
        }),
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        const msg = data?.message || 'Failed to resend OTP.';
        setError(msg);
        toast.error(msg);
        return;
      }
      toast.success(
        data?.message ||
          `OTP resent via ${selectedType === '1' ? 'WhatsApp' : 'SMS'}!`,
      );
      setSmsType(selectedType);
      setCountdown(0);
      setOtp(['', '', '', '', '', '']);
      otpRefs.current[0]?.focus();
      setFocusedIdx(0);
    } catch {
      toast.error('Error resending OTP. Please try again.');
    } finally {
      setResending(false);
    }
  };

  const handleOtpChange = (idx: number, raw: string) => {
    const clean = raw.replace(/\D/g, '');
    if (!clean) {
      const next = [...otp];
      next[idx] = '';
      setOtp(next);
      return;
    }
    const ch = clean.slice(-1);
    const next = [...otp];
    next[idx] = ch;
    setOtp(next);
    if (error) setError('');
    if (idx < 5) {
      otpRefs.current[idx + 1]?.focus();
      setFocusedIdx(idx + 1);
    }
  };

  const handleOtpKeyDown = (
    idx: number,
    e: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (e.key === 'Backspace') {
      if (!otp[idx] && idx > 0) {
        const next = [...otp];
        next[idx - 1] = '';
        setOtp(next);
        otpRefs.current[idx - 1]?.focus();
        setFocusedIdx(idx - 1);
      }
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      otpRefs.current[idx - 1]?.focus();
      setFocusedIdx(idx - 1);
    } else if (e.key === 'ArrowRight' && idx < 5) {
      otpRefs.current[idx + 1]?.focus();
      setFocusedIdx(idx + 1);
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData
      .getData('text')
      .replace(/\D/g, '')
      .slice(0, 6);
    if (!pasted) return;
    const next = [...otp];
    for (let i = 0; i < 6; i++) {
      next[i] = pasted[i] || '';
    }
    setOtp(next);
    if (error) setError('');
    const target = Math.min(pasted.length, 5);
    otpRefs.current[target]?.focus();
    setFocusedIdx(target);
  };

  const verifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || confirmed) return;
    const cleanPhone = phone.trim().replace(/\D/g, '');
    const code = otp.join('');
    if (!code || code.length < 6) {
      const msg = 'Please enter the complete 6-digit verification code.';
      setError(msg);
      toast.error(msg);
      return;
    }

    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phoneNumber: cleanPhone, otp: code }),
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        const msg = data?.message || 'OTP verification failed';
        setError(msg);
        toast.error(msg);
        return;
      }
      toast.success(data?.message || 'OTP Verified Successfully!');
      if (data?.user) {
        try {
          localStorage.setItem('USER_DATA', JSON.stringify(data.user));
        } catch {
          // ignore
        }
      }
      setConfirmed(true);
      window.setTimeout(() => {
        window.location.replace('/study/batches');
      }, 700);
    } catch {
      const msg = 'An error occurred during OTP verification.';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <InteractiveGridBg className="min-h-screen font-sans">
      <div className="min-h-screen flex flex-col justify-between relative z-10 selection:bg-indigo-500/30">
        <header className="w-full bg-white/85 backdrop-blur-md border-b border-slate-200/60 shadow-sm py-3 px-4 sm:px-8 flex items-center justify-between z-20">
          <div className="flex items-center gap-6">
            <div
              onClick={() => router.push('/study/batches')}
              className="flex items-center gap-2 cursor-pointer group"
            >
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-700 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-blue-500/20 group-hover:scale-105 transition-transform">
                <GraduationCap className="w-5 h-5" />
              </div>
              <span className="text-xl font-bold tracking-tight text-slate-900 group-hover:text-blue-700 transition-colors">
                {brandName}
              </span>
            </div>

            <nav className="hidden md:flex items-center gap-5 text-xs font-semibold text-slate-600">
              <span
                onClick={() => router.push('/study/batches')}
                className="cursor-pointer hover:text-blue-700 transition-colors"
              >
                All Batches
              </span>
              <span
                onClick={() => router.push('/study/batches')}
                className="cursor-pointer hover:text-blue-700 transition-colors"
              >
                Lectures
              </span>
              <span
                onClick={() => router.push('/contact')}
                className="cursor-pointer hover:text-blue-700 transition-colors"
              >
                Contact Support
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-3 sm:gap-4 text-xs font-medium text-slate-600">
            {tgBot && (
              <a
                href={`https://telegram.me/${tgBot.replace('@', '')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden sm:flex items-center gap-1.5 text-blue-700 bg-blue-50 hover:bg-blue-100 transition-colors px-3 py-1.5 rounded-full font-semibold"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Telegram Bot</span>
              </a>
            )}
            <a
              href="https://www.pw.live/"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 text-slate-500 hover:text-slate-800 transition-colors"
            >
              <span>PW Live</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
          {step === 'phone' ? (
            <div className="w-full max-w-4xl bg-white rounded-3xl shadow-[0_20px_60px_-15px_rgba(15,23,42,0.08)] border border-slate-100 overflow-hidden flex flex-col md:flex-row transition-all duration-300">
              <div className="md:w-1/2 bg-gradient-to-br from-[#FAFBFD] via-[#F4F7FC] to-[#EEF3FA] p-8 sm:p-12 flex flex-col items-center justify-center text-center border-b md:border-b-0 md:border-r border-slate-100">
                <LearningIllustration />
                <div className="mt-6 max-w-xs">
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                    Get Best Experience For Learning
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 mt-2 leading-relaxed">
                    Log in to access your genuine enrolled batches, daily video
                    lectures, and live study materials.
                  </p>
                </div>
              </div>

              <div className="md:w-1/2 p-8 sm:p-12 flex flex-col justify-center">
                <div className="w-full max-w-md mx-auto">
                  <div className="text-center mb-7">
                    <h1 className="text-2xl sm:text-[26px] font-bold text-slate-900 tracking-tight">
                      Login or Signup to {brandName}
                    </h1>
                    <p className="text-xs text-slate-400 mt-1 font-medium">
                      Enter your mobile number to get an instant OTP.
                    </p>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void sendOtp('0');
                    }}
                    className="space-y-4"
                  >
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Enter Mobile Number
                      </label>
                      <div className="flex items-center rounded-xl border border-slate-200 bg-white focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-100 transition-all overflow-hidden shadow-sm">
                        <div className="flex items-center gap-1 px-3.5 py-3 border-r border-slate-200 bg-slate-50/70 text-slate-700 text-sm font-semibold select-none">
                          <span className="text-base mr-0.5">🇮🇳</span>
                          <span>+91</span>
                          <ChevronDown className="w-3.5 h-3.5 text-slate-400 ml-0.5" />
                        </div>
                        <input
                          type="tel"
                          maxLength={10}
                          value={phone}
                          onChange={(e) => {
                            setPhone(e.target.value.replace(/\D/g, ''));
                            if (error) setError('');
                          }}
                          className="flex-1 px-3.5 py-3 bg-transparent text-slate-900 placeholder:text-slate-400 text-sm font-medium outline-none"
                          placeholder="Mobile Number"
                          autoFocus
                        />
                      </div>
                    </div>

                    {error && (
                      <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-600 rounded-xl p-3 text-xs font-medium">
                        <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                        <span>{error}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full bg-[#0C4A9E] hover:bg-[#0A3D82] text-white font-semibold py-3.5 px-4 rounded-xl shadow-md shadow-blue-900/10 hover:shadow-lg transition-all flex items-center justify-center gap-2 text-sm disabled:opacity-75 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {loading && method === 'sms' ? (
                        <>
                          <div className="animate-spin rounded-full h-4 w-4 border-2 border-white/30 border-t-white" />
                          <span>Sending OTP...</span>
                        </>
                      ) : (
                        <span>Continue</span>
                      )}
                    </button>

                    <div className="relative flex items-center justify-center my-5">
                      <div className="w-full border-t border-slate-200" />
                      <span className="bg-white px-3 text-[11px] font-bold text-slate-400 tracking-wider uppercase absolute">
                        OR
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void sendOtp('1')}
                      className="w-full bg-[#25D366] hover:bg-[#20BE5B] text-white font-semibold py-3 px-4 rounded-xl shadow-sm hover:shadow-md transition-all flex items-center justify-center gap-2.5 text-sm disabled:opacity-75 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {loading && method === 'whatsapp' ? (
                        <>
                          <div className="animate-spin rounded-full h-4 w-4 border-2 border-white/30 border-t-white" />
                          <span>Sending WhatsApp OTP...</span>
                        </>
                      ) : (
                        <>
                          <WhatsAppIcon className="w-5 h-5 text-white" />
                          <span>Send OTP on WhatsApp</span>
                        </>
                      )}
                    </button>
                  </form>

                  {!isDirectLoginOpen && tgBot && (
                    <div className="mt-5 bg-blue-50/70 border border-blue-200/60 rounded-xl p-3.5 text-xs text-blue-900">
                      <div className="flex items-start gap-2.5">
                        <ShieldCheck className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
                        <div>
                          <p className="font-semibold text-blue-900">
                            Telegram Bot Verification
                          </p>
                          <p className="text-[11px] text-blue-700/90 mt-0.5 leading-relaxed">
                            Access allowed for registered bot members. Please
                            start our bot once:
                          </p>
                          <a
                            href={`https://telegram.me/${tgBot.replace('@', '')}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-xs text-blue-700 hover:text-blue-800 underline mt-1"
                          >
                            <span>Open {tgBot}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    </div>
                  )}

                  <p className="text-[11px] text-slate-400 text-center mt-5 leading-relaxed">
                    By continuing, you agree to our Terms of Service & Privacy
                    Policy.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="w-full max-w-xl mx-auto bg-white rounded-3xl p-8 sm:p-14 shadow-[0_20px_60px_-15px_rgba(15,23,42,0.08)] border border-slate-100 text-center transition-all duration-300">
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                Check your phone
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-2 max-w-sm mx-auto leading-relaxed">
                Please enter the six-digit verification code we sent to
                <br />
                <strong className="text-slate-900 font-semibold text-sm sm:text-base">
                  +91 {phone}
                </strong>
                <span className="ml-2 inline-block text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-medium">
                  via {smsType === '1' ? 'WhatsApp' : 'SMS'}
                </span>
              </p>

              <form onSubmit={verifyOtp} className="mt-8 sm:mt-10 space-y-7">
                <div className="flex items-center justify-center gap-2.5 sm:gap-3.5">
                  {otp.map((digit, i) => {
                    const isFocused = focusedIdx === i;
                    const hasVal = Boolean(digit);
                    return (
                      <input
                        key={i}
                        ref={(el) => {
                          otpRefs.current[i] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        maxLength={1}
                        value={digit}
                        onFocus={() => setFocusedIdx(i)}
                        onChange={(e) => handleOtpChange(i, e.target.value)}
                        onKeyDown={(e) => handleOtpKeyDown(i, e)}
                        onPaste={handleOtpPaste}
                        className={`w-11 h-11 sm:w-14 sm:h-14 rounded-full text-center text-lg sm:text-xl font-bold outline-none transition-all duration-200 select-none ${
                          isFocused
                            ? 'border-2 border-[#434FEA] bg-white text-slate-900 shadow-md shadow-indigo-500/10 scale-105'
                            : hasVal
                              ? 'border-2 border-slate-300 bg-white text-slate-900 font-extrabold'
                              : 'border-2 border-transparent bg-[#EDF1F7] text-slate-400 hover:bg-[#E4E9F2]'
                        }`}
                      />
                    );
                  })}
                </div>

                {error && (
                  <div className="flex items-center justify-center gap-2 bg-red-50 border border-red-200 text-red-600 rounded-2xl p-3 text-xs font-medium max-w-sm mx-auto">
                    <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="max-w-sm mx-auto">
                  <button
                    type="submit"
                    disabled={loading || confirmed}
                    className="w-full py-3.5 sm:py-4 px-8 rounded-full bg-[#434FEA] hover:bg-[#3843D0] active:scale-[0.99] text-white font-semibold text-sm sm:text-base shadow-lg shadow-indigo-600/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-75 disabled:cursor-not-allowed"
                  >
                    {loading ? (
                      <>
                        <div className="animate-spin rounded-full h-4 w-4 border-2 border-white/30 border-t-white" />
                        <span>Verifying...</span>
                      </>
                    ) : confirmed ? (
                      <>
                        <CheckCircle2 className="w-5 h-5 text-emerald-300" />
                        <span>Confirmed! Redirecting...</span>
                      </>
                    ) : (
                      <span>Confirm</span>
                    )}
                  </button>
                </div>

                <div className="pt-2">
                  {countdown > 0 ? (
                    <p className="text-xs text-slate-500 font-medium">
                      Didn&apos;t get the code? Resend in{' '}
                      <span className="text-slate-700 font-semibold">
                        00:{countdown.toString().padStart(2, '0')}
                      </span>
                    </p>
                  ) : (
                    <div className="flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-3 text-xs">
                      <span className="text-slate-500">
                        Didn&apos;t get the code?
                      </span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          disabled={resending}
                          onClick={() => void handleResendOtp('1')}
                          className="text-emerald-600 hover:text-emerald-700 font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`}
                          />
                          <span>Resend on WhatsApp</span>
                        </button>
                        <span className="text-slate-300">|</span>
                        <button
                          type="button"
                          disabled={resending}
                          onClick={() => void handleResendOtp('0')}
                          className="text-[#434FEA] hover:text-indigo-800 font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`}
                          />
                          <span>Resend via SMS</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setStep('phone');
                      setOtp(['', '', '', '', '', '']);
                      setError('');
                    }}
                    className="text-xs text-slate-500 hover:text-slate-800 transition-colors inline-flex items-center gap-1 font-medium cursor-pointer"
                  >
                    <span>← back</span>
                  </button>
                </div>
              </form>
            </div>
          )}
        </main>

        <footer className="w-full text-center py-4 text-xs text-slate-400 border-t border-slate-200/50 bg-white/75 backdrop-blur-md">
          <p>
            © {new Date().getFullYear()} {brandName}. All rights reserved.
          </p>
        </footer>
      </div>
    </InteractiveGridBg>
  );
}

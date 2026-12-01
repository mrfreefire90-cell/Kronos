import { AbsoluteFill, interpolate, Sequence, spring, useCurrentFrame, useVideoConfig } from "remotion";

export type AdVideoProps = {
  productName: string;
  hooks: string[];
  price: string;
  cta: string;
  accent: string;
};

const Hook = ({ text, accent }: { text: string; accent: string }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame, fps, config: { damping: 14 } });
  const opacity = interpolate(frame, [0, 8, 100, 110], [0, 1, 1, 0], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", padding: 90, opacity }}>
      <div style={{ transform: `scale(${0.8 + s * 0.2})`, fontSize: 96, fontWeight: 800, lineHeight: 1.1, color: "white", textAlign: "center", textShadow: `0 0 40px ${accent}66` }}>{text}</div>
    </AbsoluteFill>
  );
};

export const AdVideo = ({ productName, hooks, price, cta, accent }: AdVideoProps) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const hookFrames = 110;
  const shown = hooks.slice(0, 3);
  const outroStart = Math.min(shown.length * hookFrames, durationInFrames - 120);
  const glow = interpolate(Math.sin(frame / 10), [-1, 1], [0.3, 0.8]);
  return (
    <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 30%, #12201a, #05070a)", fontFamily: "Inter, Helvetica, Arial, sans-serif" }}>
      <AbsoluteFill style={{ border: `12px solid ${accent}`, opacity: glow }} />
      {shown.map((h, i) => (
        <Sequence key={i} from={i * hookFrames} durationInFrames={hookFrames}>
          <Hook text={h} accent={accent} />
        </Sequence>
      ))}
      <Sequence from={outroStart}>
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", gap: 40, flexDirection: "column", padding: 80 }}>
          <div style={{ fontSize: 84, fontWeight: 800, color: "white", textAlign: "center" }}>{productName}</div>
          <div style={{ fontSize: 120, fontWeight: 900, color: accent }}>{price}</div>
          <div style={{ fontSize: 64, fontWeight: 700, background: accent, color: "#000", padding: "24px 64px", borderRadius: 999 }}>{cta}</div>
        </AbsoluteFill>
      </Sequence>
    </AbsoluteFill>
  );
};

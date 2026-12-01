import { Composition } from "remotion";
import { AdVideo, type AdVideoProps } from "./AdVideo";

// Props are supplied by the Video Generator agent (VideoSpec.props) via --props.
const defaultProps: AdVideoProps = {
  productName: "Demo Product",
  hooks: ["Stop scrolling — this changes everything", "Built for everyday life", "Limited launch offer"],
  price: "$39.99",
  cta: "Shop now",
  accent: "#39ff88",
};

export const RemotionRoot = () => (
  <Composition id="AdVideo" component={AdVideo} durationInFrames={450} fps={30} width={1080} height={1920} defaultProps={defaultProps} />
);

"use client";
import { Canvas, useFrame } from "@react-three/fiber";
import { ContactShadows, OrbitControls } from "@react-three/drei";
import { useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { AgentId } from "@/lib/types";
import type { AgentView } from "../useFactoryState";
import { RobotStation } from "./Robot";

// Station layout: CEO at the head of the floor, specialists along both sides of the conveyor.
const LAYOUT: Record<AgentId, { pos: [number, number, number]; rot: number; scale?: number }> = {
  ceo: { pos: [-1.5, 0.9, -7.4], rot: 0, scale: 1.3 },
  product_hunter: { pos: [-6, 0, -2.6], rot: 0 },
  store_analyzer: { pos: [-3, 0, -2.6], rot: 0 },
  profit_calculator: { pos: [0, 0, -2.6], rot: 0 },
  shopify_builder: { pos: [3, 0, -2.6], rot: 0 },
  creative_director: { pos: [6, 0, -2.6], rot: 0 },
  video_generator: { pos: [-6, 0, 3.2], rot: Math.PI },
  campaign_manager: { pos: [-3, 0, 3.2], rot: Math.PI },
  ads_optimizer: { pos: [0, 0, 3.2], rot: Math.PI },
  order_manager: { pos: [3, 0, 3.2], rot: Math.PI },
};

function Conveyor({ active }: { active: boolean }) {
  const boxes = useRef<THREE.Group>(null);
  const rollers = useMemo(() => Array.from({ length: 34 }, (_, i) => -8.25 + i * 0.5), []);
  useFrame((_, dt) => {
    if (!boxes.current) return;
    const speed = active ? 1.4 : 0.25;
    boxes.current.children.forEach((b) => {
      b.position.x += dt * speed;
      if (b.position.x > 8.2) b.position.x = -8.2;
    });
  });
  return (
    <group position={[0, 0, 0.3]}>
      <mesh position={[0, 0.42, 0]} receiveShadow castShadow>
        <boxGeometry args={[17, 0.08, 1.1]} />
        <meshStandardMaterial color="#15191e" roughness={0.9} />
      </mesh>
      {rollers.map((x) => (
        <mesh key={x} position={[x, 0.36, 0]} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.05, 0.05, 1.12, 8]} />
          <meshStandardMaterial color="#4b5560" metalness={0.8} />
        </mesh>
      ))}
      {[-0.6, 0.6].map((z) => (
        <mesh key={z} position={[0, 0.5, z]}>
          <boxGeometry args={[17, 0.06, 0.05]} />
          <meshStandardMaterial color="#39ff88" emissive="#39ff88" emissiveIntensity={active ? 1.2 : 0.35} />
        </mesh>
      ))}
      <group ref={boxes}>
        {Array.from({ length: 7 }, (_, i) => (
          <mesh key={i} position={[-8 + i * 2.4, 0.62, 0]} castShadow>
            <boxGeometry args={[0.45, 0.32, 0.45]} />
            <meshStandardMaterial color="#b0844f" roughness={0.9} />
          </mesh>
        ))}
      </group>
      {[-8.5, 8.5].map((x) => (
        <mesh key={x} position={[x, 0.25, 0]}>
          <boxGeometry args={[0.3, 0.5, 1.2]} />
          <meshStandardMaterial color="#222a31" />
        </mesh>
      ))}
    </group>
  );
}

export default function FactoryScene({
  agents,
  selected,
  onSelect,
  busy,
}: {
  agents: AgentView[];
  selected: AgentId | null;
  onSelect: (id: AgentId | null) => void;
  busy: boolean;
}) {
  // drei <Html> labels mounted before the canvas is attached to the DOM can be dropped,
  // so labels are only rendered once the Canvas has been created.
  const [ready, setReady] = useState(false);
  return (
    <Canvas shadows dpr={[1, 2]} camera={{ position: [-1.5, 10.5, 13.5], fov: 46 }} onPointerMissed={() => onSelect(null)} onCreated={() => setReady(true)}>
      <color attach="background" args={["#07090c"]} />
      <fog attach="fog" args={["#07090c", 18, 34]} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[6, 12, 6]} intensity={0.9} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-12} shadow-camera-right={12} shadow-camera-top={12} shadow-camera-bottom={-12} />
      <pointLight position={[-8, 4, 0]} color="#39ff88" intensity={8} distance={14} />
      <pointLight position={[8, 4, 0]} color="#39ff88" intensity={8} distance={14} />

      {/* Floor */}
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[40, 40]} />
        <meshStandardMaterial color="#0c1014" roughness={0.95} />
      </mesh>
      <gridHelper args={[40, 40, "#163322", "#10181f"]} position={[0, 0.005, 0]} />

      <Conveyor active={busy} />

      {/* CEO command platform */}
      <mesh position={[-1.5, 0.45, -7.6]} receiveShadow castShadow>
        <boxGeometry args={[3.4, 0.9, 2.6]} />
        <meshStandardMaterial color="#141a20" metalness={0.3} roughness={0.7} />
      </mesh>
      <mesh position={[-1.5, 0.91, -6.29]}>
        <boxGeometry args={[3.4, 0.03, 0.04]} />
        <meshStandardMaterial color="#ffd166" emissive="#ffd166" emissiveIntensity={0.9} />
      </mesh>

      {agents.map((a) => {
        const l = LAYOUT[a.id];
        return (
          <RobotStation
            key={a.id}
            position={l.pos}
            rotationY={l.rot}
            scale={l.scale}
            name={a.name}
            color={a.color}
            state={a.state}
            selected={selected === a.id}
            showLabel={ready}
            onSelect={() => onSelect(a.id)}
          />
        );
      })}

      <ContactShadows position={[0, 0.01, 0]} opacity={0.5} scale={30} blur={2.5} far={4} />
      <OrbitControls enablePan={false} minDistance={7} maxDistance={24} maxPolarAngle={Math.PI / 2.3} target={[-2.4, 0.5, -1.4]} />
    </Canvas>
  );
}

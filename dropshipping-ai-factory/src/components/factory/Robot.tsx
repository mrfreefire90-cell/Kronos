"use client";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { AgentState } from "@/lib/types";
import { STATE_COLORS, STATE_LABEL } from "../agentStates";
export { STATE_COLORS, STATE_LABEL };

interface Props {
  position: [number, number, number];
  rotationY?: number;
  name: string;
  color: string;
  state: AgentState;
  selected: boolean;
  scale?: number;
  showLabel?: boolean;
  onSelect: () => void;
}

/** A desk workstation with a small robot whose animation reflects the agent's real state. */
export function RobotStation({ position, rotationY = 0, name, color, state, selected, scale = 1, showLabel = true, onSelect }: Props) {
  const robot = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Mesh>(null);
  const armR = useRef<THREE.Mesh>(null);
  const beacon = useRef<THREE.Mesh>(null);
  const screen = useRef<THREE.MeshStandardMaterial>(null);
  const eye = useRef<THREE.MeshStandardMaterial>(null);
  const [hover, setHover] = useState(false);
  const stateColor = useMemo(() => new THREE.Color(STATE_COLORS[state]), [state]);
  const phase = useMemo(() => Math.random() * Math.PI * 2, []);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime() + phase;
    const g = robot.current, h = head.current, l = armL.current, r = armR.current;
    if (!g || !h || !l || !r) return;
    // Reset pose
    g.position.set(0, 0, 0.55);
    g.rotation.set(0, 0, 0);
    h.rotation.set(0, 0, 0);
    l.rotation.set(0, 0, 0);
    r.rotation.set(0, 0, 0);
    let screenI = 0.6, eyeI = 1.2, beaconI = 0.4;

    switch (state) {
      case "idle":
        g.position.y = Math.sin(t * 1.2) * 0.02;
        h.rotation.y = Math.sin(t * 0.4) * 0.3;
        screenI = 0.25;
        eyeI = 0.6;
        break;
      case "researching":
        h.rotation.y = Math.sin(t * 2.2) * 0.8; // scanning
        h.rotation.x = -0.15;
        l.rotation.x = -0.9 + Math.sin(t * 3) * 0.1;
        screenI = 0.7 + Math.sin(t * 9) * 0.3;
        beaconI = 0.5 + 0.5 * Math.abs(Math.sin(t * 4));
        break;
      case "processing":
        g.position.y = Math.abs(Math.sin(t * 10)) * 0.015;
        h.rotation.x = 0.25; // looking at keyboard
        l.rotation.x = -1.1 + Math.sin(t * 18) * 0.25; // typing
        r.rotation.x = -1.1 + Math.cos(t * 18) * 0.25;
        screenI = 0.9 + Math.sin(t * 20) * 0.1;
        beaconI = 1;
        break;
      case "waiting_approval":
        g.rotation.y = Math.PI; // turn to face the user
        r.rotation.x = -2.6 + Math.sin(t * 4) * 0.25; // waving
        h.rotation.z = Math.sin(t * 2) * 0.1;
        beaconI = 0.3 + 1.7 * (0.5 + 0.5 * Math.sin(t * 6));
        screenI = 0.4;
        break;
      case "completed":
        g.position.y = Math.max(0, Math.sin(t * 5)) * 0.18; // happy hops
        g.rotation.y = Math.sin(t * 2.5) * 0.4;
        l.rotation.z = 2.4;
        r.rotation.z = -2.4;
        beaconI = 1.2;
        screenI = 0.8;
        break;
      case "error":
        g.position.x = Math.sin(t * 40) * 0.02; // shaking
        g.rotation.z = 0.12;
        h.rotation.x = 0.5;
        beaconI = Math.sin(t * 12) > 0 ? 2 : 0.1;
        screenI = Math.sin(t * 7) > 0.6 ? 1 : 0.15;
        eyeI = 0.3;
        break;
    }
    if (screen.current) screen.current.emissiveIntensity = screenI;
    if (eye.current) eye.current.emissiveIntensity = eyeI;
    if (beacon.current) (beacon.current.material as THREE.MeshStandardMaterial).emissiveIntensity = beaconI;
  });

  return (
    <group
      position={position}
      rotation={[0, rotationY, 0]}
      scale={scale}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHover(true);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        setHover(false);
        document.body.style.cursor = "auto";
      }}
    >
      {/* Selection ring */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.01, 0.2]}>
        <ringGeometry args={[1.05, 1.15, 48]} />
        <meshBasicMaterial color={selected ? "#39ff88" : hover ? "#5a7a6a" : "#1b2a22"} transparent opacity={selected ? 0.9 : 0.6} />
      </mesh>

      {/* Wooden desk */}
      <mesh position={[0, 0.72, -0.25]} castShadow receiveShadow>
        <boxGeometry args={[1.6, 0.08, 0.8]} />
        <meshStandardMaterial color="#6b4a2b" roughness={0.75} />
      </mesh>
      {[[-0.72, -0.58], [0.72, -0.58], [-0.72, 0.08], [0.72, 0.08]].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.36, z]} castShadow>
          <boxGeometry args={[0.07, 0.72, 0.07]} />
          <meshStandardMaterial color="#4a321d" />
        </mesh>
      ))}

      {/* Monitor */}
      <group position={[0, 1.12, -0.5]}>
        <mesh castShadow>
          <boxGeometry args={[0.9, 0.55, 0.05]} />
          <meshStandardMaterial color="#0b0f14" metalness={0.5} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0, 0.028]}>
          <planeGeometry args={[0.82, 0.47]} />
          <meshStandardMaterial ref={screen} color="#03140a" emissive={stateColor} emissiveIntensity={0.6} />
        </mesh>
        <mesh position={[0, -0.36, 0]}>
          <boxGeometry args={[0.08, 0.2, 0.05]} />
          <meshStandardMaterial color="#222" />
        </mesh>
      </group>
      {/* Keyboard */}
      <mesh position={[0, 0.77, -0.05]}>
        <boxGeometry args={[0.5, 0.02, 0.16]} />
        <meshStandardMaterial color="#1a1f25" />
      </mesh>

      {/* Robot */}
      <group ref={robot}>
        <mesh position={[0, 0.45, 0]} castShadow>
          <cylinderGeometry args={[0.2, 0.25, 0.5, 16]} />
          <meshStandardMaterial color="#c9d3db" metalness={0.6} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.48, -0.21]}>
          <boxGeometry args={[0.18, 0.18, 0.02]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.6} />
        </mesh>
        <mesh position={[0, 0.15, 0]} castShadow>
          <cylinderGeometry args={[0.28, 0.3, 0.1, 20]} />
          <meshStandardMaterial color="#39434d" />
        </mesh>
        <mesh ref={armL} position={[-0.27, 0.6, 0]} castShadow>
          <capsuleGeometry args={[0.05, 0.28, 4, 8]} />
          <meshStandardMaterial color="#9aa6b1" metalness={0.5} />
        </mesh>
        <mesh ref={armR} position={[0.27, 0.6, 0]} castShadow>
          <capsuleGeometry args={[0.05, 0.28, 4, 8]} />
          <meshStandardMaterial color="#9aa6b1" metalness={0.5} />
        </mesh>
        <group ref={head} position={[0, 0.88, 0]}>
          <mesh castShadow>
            <sphereGeometry args={[0.2, 24, 24]} />
            <meshStandardMaterial color="#e1e8ee" metalness={0.4} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.02, -0.17]}>
            <boxGeometry args={[0.26, 0.07, 0.06]} />
            <meshStandardMaterial ref={eye} color="#000" emissive={stateColor} emissiveIntensity={1.2} />
          </mesh>
          <mesh position={[0, 0.25, 0]}>
            <cylinderGeometry args={[0.012, 0.012, 0.14]} />
            <meshStandardMaterial color="#777" />
          </mesh>
          <mesh ref={beacon} position={[0, 0.34, 0]}>
            <sphereGeometry args={[0.045, 12, 12]} />
            <meshStandardMaterial color={stateColor} emissive={stateColor} emissiveIntensity={0.5} />
          </mesh>
        </group>
      </group>
      <pointLight position={[0, 1.6, -0.2]} color={stateColor} intensity={state === "idle" ? 0.4 : 1.4} distance={3} />

      {showLabel && <Html position={[0, 2.05, -0.3]} center distanceFactor={12} zIndexRange={[10, 0]}>
        <div className="pointer-events-none select-none whitespace-nowrap text-center">
          <div className="rounded-md border border-white/10 bg-black/70 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-100">{name}</div>
          <div className="mt-0.5 font-mono text-[10px] uppercase tracking-wider" style={{ color: STATE_COLORS[state] }}>
            ● {STATE_LABEL[state]}
          </div>
        </div>
      </Html>}
    </group>
  );
}

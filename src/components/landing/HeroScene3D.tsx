"use client";

import { useEffect, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { ContactShadows, Float, RoundedBox } from "@react-three/drei";
import type * as THREE from "three";
import { QrCode, Smartphone, Utensils } from "lucide-react";

const QR_BLOCKS: Array<[number, number]> = [
  [-0.12, 0.12],
  [0, 0.12],
  [0.12, 0.12],
  [-0.12, 0],
  [0.12, 0],
  [-0.12, -0.12],
  [0, -0.12],
  [0.06, 0.04],
  [-0.04, -0.04],
];

function TableSceneMesh() {
  const groupRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (!groupRef.current) return;
    const targetX = state.pointer.y * 0.12;
    const targetY = state.pointer.x * 0.22;
    groupRef.current.rotation.x += (targetX - groupRef.current.rotation.x) * 0.06;
    groupRef.current.rotation.y += (targetY - groupRef.current.rotation.y) * 0.06;
  });

  return (
    <group ref={groupRef} position={[0, -0.35, 0]}>
      {/* Dark Walnut Restaurant Table */}
      <RoundedBox args={[4.4, 0.18, 2.8]} radius={0.06} smoothness={4} position={[0, -0.1, 0]}>
        <meshStandardMaterial color="#1c1613" roughness={0.45} metalness={0.15} />
      </RoundedBox>
      {/* Brushed Brass Table Trim */}
      <RoundedBox args={[4.46, 0.04, 2.86]} radius={0.02} smoothness={2} position={[0, -0.18, 0]}>
        <meshStandardMaterial color="#d99b26" roughness={0.3} metalness={0.85} />
      </RoundedBox>

      {/* Porcelain Plate */}
      <mesh position={[-1.15, 0.03, 0.25]}>
        <cylinderGeometry args={[0.62, 0.48, 0.06, 40]} />
        <meshStandardMaterial color="#faf6f0" roughness={0.2} metalness={0.05} />
      </mesh>
      <mesh position={[-1.15, 0.065, 0.25]}>
        <cylinderGeometry args={[0.42, 0.42, 0.01, 36]} />
        <meshStandardMaterial color="#efe7da" roughness={0.3} />
      </mesh>

      {/* Brushed Brass QR Tent Stand */}
      <group position={[0.1, 0.42, -0.25]} rotation={[0, -0.2, 0]}>
        <RoundedBox args={[0.72, 0.07, 0.34]} radius={0.02} position={[0, -0.4, 0]}>
          <meshStandardMaterial color="#d99b26" roughness={0.25} metalness={0.9} />
        </RoundedBox>
        <RoundedBox args={[0.66, 0.84, 0.05]} radius={0.03} rotation={[-0.18, 0, 0]}>
          <meshStandardMaterial color="#111115" roughness={0.35} metalness={0.4} />
        </RoundedBox>
        {/* Cream QR Backing */}
        <RoundedBox args={[0.44, 0.44, 0.02]} radius={0.015} position={[0, 0.08, 0.03]} rotation={[-0.18, 0, 0]}>
          <meshStandardMaterial color="#faf6f0" roughness={0.25} />
        </RoundedBox>
        {/* Procedural 3D QR Blocks */}
        <group position={[0, 0.08, 0.045]} rotation={[-0.18, 0, 0]}>
          {QR_BLOCKS.map(([x, y], i) => (
            <mesh key={i} position={[x, y, 0]}>
              <boxGeometry args={[0.07, 0.07, 0.015]} />
              <meshStandardMaterial color="#111115" roughness={0.4} />
            </mesh>
          ))}
        </group>
        {/* Gold Accent Bar */}
        <RoundedBox args={[0.38, 0.06, 0.02]} radius={0.01} position={[0, -0.23, 0.07]} rotation={[-0.18, 0, 0]}>
          <meshStandardMaterial color="#d99b26" emissive="#d99b26" emissiveIntensity={0.25} />
        </RoundedBox>
      </group>

      {/* Floating Sleek Smartphone */}
      <Float speed={2} rotationIntensity={0.18} floatIntensity={0.2}>
        <group position={[1.05, 0.72, 0.32]} rotation={[-0.35, -0.4, 0.08]}>
          <RoundedBox args={[0.64, 1.24, 0.06]} radius={0.05} smoothness={4}>
            <meshStandardMaterial color="#18181b" roughness={0.25} metalness={0.8} />
          </RoundedBox>
          <RoundedBox args={[0.56, 1.12, 0.02]} radius={0.03} position={[0, 0, 0.025]}>
            <meshStandardMaterial
              color="#0e0e10"
              emissive="#d99b26"
              emissiveIntensity={0.22}
              roughness={0.15}
            />
          </RoundedBox>
          <RoundedBox args={[0.44, 0.14, 0.01]} radius={0.02} position={[0, 0.34, 0.04]}>
            <meshStandardMaterial color="#faf6f0" roughness={0.3} />
          </RoundedBox>
          <RoundedBox args={[0.44, 0.18, 0.01]} radius={0.02} position={[0, 0.1, 0.04]}>
            <meshStandardMaterial color="#27272a" />
          </RoundedBox>
          <RoundedBox args={[0.44, 0.18, 0.01]} radius={0.02} position={[0, -0.14, 0.04]}>
            <meshStandardMaterial color="#27272a" />
          </RoundedBox>
          <RoundedBox args={[0.42, 0.12, 0.01]} radius={0.02} position={[0, -0.38, 0.04]}>
            <meshStandardMaterial color="#d99b26" emissive="#d99b26" emissiveIntensity={0.4} />
          </RoundedBox>
        </group>
      </Float>
    </group>
  );
}

function StaticHeroFallback() {
  return (
    <div className="relative h-[420px] sm:h-[480px] w-full rounded-3xl border border-amber-500/20 bg-gradient-to-br from-[#181512] via-[#121215] to-[#0E0E10] p-8 flex flex-col justify-between overflow-hidden shadow-2xl">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-2 rounded-full bg-amber-500/15 border border-amber-500/30 px-3 py-1 text-xs font-semibold text-amber-300">
          <QrCode className="h-3.5 w-3.5" /> Table 4 • Brass QR Stand
        </span>
        <span className="text-xs text-zinc-400">Instant Browser Menu</span>
      </div>
      <div className="my-auto grid grid-cols-2 gap-4 items-center">
        <div className="rounded-2xl bg-zinc-900/90 border border-amber-500/25 p-5 text-center">
          <QrCode className="h-16 w-16 text-amber-400 mx-auto" />
          <p className="mt-3 text-xs font-semibold tracking-widest text-amber-300">SCAN TO ORDER</p>
        </div>
        <div className="rounded-2xl bg-zinc-950 border border-zinc-800 p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs text-amber-300 font-semibold">
            <Smartphone className="h-4 w-4" /> Mobile Menu
          </div>
          <div className="rounded-lg bg-zinc-900 p-2 text-xs text-zinc-200 flex items-center gap-2">
            <Utensils className="h-3.5 w-3.5 text-amber-400" /> Truffle Paneer Tikka
          </div>
          <div className="rounded-lg bg-amber-500 text-zinc-950 text-center py-1.5 text-xs font-bold">
            Order Sent to Kitchen
          </div>
        </div>
      </div>
      <p className="text-xs text-zinc-400">Optimized lightweight preview</p>
    </div>
  );
}

export function HeroScene3D() {
  const [useFallback, setUseFallback] = useState(false);

  useEffect(() => {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    const lowCores = typeof navigator.hardwareConcurrency === "number" && navigator.hardwareConcurrency <= 2;
    const saveData = Boolean((navigator as unknown as { connection?: { saveData?: boolean } }).connection?.saveData);
    if (reduced || lowCores || saveData) {
      setUseFallback(true);
    }
  }, []);

  if (useFallback) {
    return <StaticHeroFallback />;
  }

  return (
    <div className="relative h-[420px] sm:h-[480px] w-full rounded-3xl border border-amber-500/20 bg-gradient-to-b from-[#181410] to-[#0E0E10] overflow-hidden shadow-[0_25px_70px_-15px_rgba(217,155,38,0.2)]">
      <Canvas camera={{ position: [0, 1.35, 3.65], fov: 40 }} dpr={[1, 1.75]}>
        <ambientLight intensity={0.75} />
        <directionalLight position={[3, 4, 3]} intensity={1.5} color="#fff5e4" />
        <pointLight position={[-2.5, 2, 1.5]} intensity={1.2} color="#d99b26" />
        <TableSceneMesh />
        <ContactShadows position={[0, -0.54, 0]} opacity={0.55} scale={8} blur={2.4} />
      </Canvas>
      <div className="pointer-events-none absolute bottom-3 right-4 rounded-full bg-black/50 backdrop-blur-md border border-amber-500/20 px-3 py-1 text-[11px] text-amber-200/80">
        Move cursor to tilt 3D table
      </div>
    </div>
  );
}

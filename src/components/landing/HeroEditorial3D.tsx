"use client";

import { useEffect, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { ContactShadows, RoundedBox } from "@react-three/drei";
import type * as THREE from "three";
import { QrCode } from "lucide-react";

const QR_CELLS: Array<[number, number]> = [
  [-0.13, 0.13],
  [-0.04, 0.13],
  [0.13, 0.13],
  [-0.13, 0.04],
  [0.04, 0.04],
  [0.13, -0.04],
  [-0.13, -0.13],
  [0.04, -0.13],
  [0.13, -0.13],
];

function EditorialTableMesh() {
  const groupRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (!groupRef.current) return;
    const targetX = state.pointer.y * 0.08;
    const targetY = state.pointer.x * 0.18;
    groupRef.current.rotation.x += (targetX - groupRef.current.rotation.x) * 0.06;
    groupRef.current.rotation.y += (targetY - groupRef.current.rotation.y) * 0.06;
  });

  return (
    <group ref={groupRef} position={[0, -0.28, 0]}>
      {/* Warm Dark Sheesham Dining Table */}
      <RoundedBox args={[4.2, 0.16, 2.7]} radius={0.04} smoothness={4} position={[0, -0.08, 0]}>
        <meshStandardMaterial color="#2b211b" roughness={0.62} metalness={0.08} />
      </RoundedBox>
      {/* Subtle Brass Inlay Edge */}
      <RoundedBox args={[4.24, 0.03, 2.74]} radius={0.015} smoothness={2} position={[0, -0.15, 0]}>
        <meshStandardMaterial color="#b08d57" roughness={0.35} metalness={0.8} />
      </RoundedBox>

      {/* Ivory Porcelain Plate */}
      <mesh position={[-1.05, 0.03, 0.25]}>
        <cylinderGeometry args={[0.58, 0.44, 0.05, 40]} />
        <meshStandardMaterial color="#f6f1e7" roughness={0.28} metalness={0.04} />
      </mesh>
      <mesh position={[-1.05, 0.058, 0.25]}>
        <cylinderGeometry args={[0.38, 0.38, 0.01, 36]} />
        <meshStandardMaterial color="#ebe3d3" roughness={0.38} />
      </mesh>

      {/* Brass & Ink Table QR Stand */}
      <group position={[0.05, 0.42, -0.28]} rotation={[0, -0.15, 0]}>
        {/* Solid Brass Base */}
        <RoundedBox args={[0.72, 0.08, 0.34]} radius={0.02} position={[0, -0.38, 0]}>
          <meshStandardMaterial color="#b08d57" roughness={0.32} metalness={0.85} />
        </RoundedBox>
        {/* Ink Menu Card */}
        <RoundedBox args={[0.64, 0.82, 0.045]} radius={0.02} rotation={[-0.14, 0, 0]}>
          <meshStandardMaterial color="#171412" roughness={0.45} metalness={0.15} />
        </RoundedBox>
        {/* Ivory QR Plaque */}
        <RoundedBox args={[0.46, 0.46, 0.02]} radius={0.01} position={[0, 0.08, 0.028]} rotation={[-0.14, 0, 0]}>
          <meshStandardMaterial color="#f6f1e7" roughness={0.35} />
        </RoundedBox>
        {/* QR Code Modules */}
        <group position={[0, 0.08, 0.042]} rotation={[-0.14, 0, 0]}>
          {QR_CELLS.map(([x, y], idx) => (
            <mesh key={idx} position={[x, y, 0]}>
              <boxGeometry args={[0.075, 0.075, 0.012]} />
              <meshStandardMaterial color="#171412" roughness={0.5} />
            </mesh>
          ))}
        </group>
        {/* Chilli Red Table Tag */}
        <RoundedBox args={[0.36, 0.06, 0.018]} radius={0.01} position={[0, -0.22, 0.065]} rotation={[-0.14, 0, 0]}>
          <meshStandardMaterial color="#c8432b" roughness={0.4} />
        </RoundedBox>
      </group>

      {/* Smartphone Resting on Table (angled slightly toward viewer) */}
      <group position={[0.95, 0.24, 0.35]} rotation={[-1.12, -0.22, -0.18]}>
        <RoundedBox args={[0.66, 1.28, 0.055]} radius={0.04} smoothness={4}>
          <meshStandardMaterial color="#171412" roughness={0.3} metalness={0.6} />
        </RoundedBox>
        {/* Ivory Menu Screen */}
        <RoundedBox args={[0.58, 1.16, 0.015]} radius={0.025} position={[0, 0, 0.026]}>
          <meshStandardMaterial color="#f6f1e7" roughness={0.25} />
        </RoundedBox>
        {/* Menu Header Bar */}
        <RoundedBox args={[0.48, 0.12, 0.008]} radius={0.01} position={[0, 0.42, 0.036]}>
          <meshStandardMaterial color="#171412" />
        </RoundedBox>
        {/* Menu Item Rows */}
        <RoundedBox args={[0.48, 0.14, 0.008]} radius={0.01} position={[0, 0.2, 0.036]}>
          <meshStandardMaterial color="#e5dccb" />
        </RoundedBox>
        <RoundedBox args={[0.48, 0.14, 0.008]} radius={0.01} position={[0, 0.0, 0.036]}>
          <meshStandardMaterial color="#e5dccb" />
        </RoundedBox>
        {/* Chilli Red Order Button */}
        <RoundedBox args={[0.46, 0.13, 0.008]} radius={0.01} position={[0, -0.36, 0.036]}>
          <meshStandardMaterial color="#c8432b" />
        </RoundedBox>
      </group>
    </group>
  );
}

function StaticHeroFallback() {
  return (
    <div className="relative h-[400px] sm:h-[460px] w-full rounded-2xl border border-[#171412]/15 bg-[#EFE8DA] p-7 flex flex-col justify-between">
      <div className="flex items-center justify-between border-b border-[#171412]/15 pb-3 text-xs uppercase tracking-widest text-[#171412]/70">
        <span>Table 04 • Brass Stand</span>
        <span>Static Preview</span>
      </div>
      <div className="my-auto grid grid-cols-2 gap-4 items-center">
        <div className="rounded-xl border border-[#171412]/20 bg-[#F6F1E7] p-5 text-center">
          <QrCode className="h-16 w-16 text-[#171412] mx-auto" />
          <p className="mt-3 text-[11px] font-semibold tracking-widest uppercase text-[#B08D57]">
            Scan to Order
          </p>
        </div>
        <div className="rounded-xl border border-[#171412] bg-[#171412] text-[#F6F1E7] p-4 space-y-2">
          <p className="text-[11px] uppercase tracking-wider text-[#B08D57]">Kitchen Ticket #104</p>
          <p className="text-sm font-medium">2x Paneer Tikka</p>
          <p className="text-xs text-[#F6F1E7]/70">Less spicy • Table 04</p>
          <div className="pt-2">
            <span className="inline-block rounded bg-[#C8432B] px-2.5 py-1 text-[11px] font-semibold">
              Received
            </span>
          </div>
        </div>
      </div>
      <p className="text-xs text-[#171412]/60">Lightweight mode enabled for this device.</p>
    </div>
  );
}

export function HeroEditorial3D() {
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
    <div className="relative h-[400px] sm:h-[460px] w-full rounded-2xl border border-[#171412]/15 bg-[#EDE5D5] overflow-hidden">
      <Canvas camera={{ position: [0, 1.5, 3.85], fov: 38 }} dpr={[1, 1.75]}>
        <ambientLight intensity={0.85} color="#fff8ee" />
        <directionalLight position={[3, 4.5, 3]} intensity={1.45} color="#fff4e0" />
        <directionalLight position={[-3, 2, -2]} intensity={0.45} color="#f5e6cc" />
        <EditorialTableMesh />
        <ContactShadows position={[0, -0.45, 0]} opacity={0.42} scale={7.5} blur={2.2} color="#171412" />
      </Canvas>
      <div className="pointer-events-none absolute bottom-3 right-3 rounded border border-[#171412]/15 bg-[#F6F1E7]/90 px-2.5 py-1 text-[11px] font-medium text-[#171412]/75">
        Move cursor to tilt table
      </div>
    </div>
  );
}

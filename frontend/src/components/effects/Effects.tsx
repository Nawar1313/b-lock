/**
 * The one decorative effect that earns its place: concentric pulsing
 * rings around a status dot, used for "live" indicators. Pure CSS.
 * (The aurora/particle/scanline effects of earlier designs are gone —
 * paper & ink keeps decoration out of the data's way.)
 */
export function PulseRings({ color = '#0e7a4f', size = 9 }: { color?: string; size?: number }) {
  return (
    <span style={{ position: 'relative', width: size, height: size, display: 'inline-block', flexShrink: 0 }}>
      {[0, 1].map((i) => (
        <span
          key={i}
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: '50%',
            border: `1px solid ${color}`,
            animation: `pulseRing 2s ${i * 0.8}s ease-out infinite`,
          }}
        />
      ))}
      <span
        style={{
          position: 'absolute',
          inset: '22%',
          borderRadius: '50%',
          background: color,
        }}
      />
    </span>
  );
}
